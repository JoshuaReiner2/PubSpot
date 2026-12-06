import Stripe from 'stripe'
import { clerkClient } from '@clerk/nextjs/server'
import { ACTIVE_STATUSES, planForPrice } from '../../lib/stripePlans'

export const config = { api: { bodyParser: false } }

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

async function getRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

// Copy a subscription's current state from Stripe onto the Clerk user.
// `fromCheckout` = this subscription was just bought, so it replaces any older one.
async function syncSubscription(subscriptionId, { userId: knownUserId, fromCheckout = false } = {}) {
  // Always re-read from Stripe so out-of-order events can't apply stale state
  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  const userId = sub.metadata?.userId || knownUserId
  if (!userId) {
    console.error(`Subscription ${sub.id} has no userId; cannot update a user`)
    return
  }

  const client = await clerkClient()
  const user = await client.users.getUser(userId)
  const current = user.publicMetadata || {}

  // Ignore events for an older subscription the user has since replaced
  if (!fromCheckout && current.subscriptionId && current.subscriptionId !== sub.id) {
    console.log(`Ignoring ${sub.id}: user ${userId} is on ${current.subscriptionId}`)
    return
  }

  if (ACTIVE_STATUSES.includes(sub.status)) {
    const cancelAt = sub.cancel_at || (sub.cancel_at_period_end ? sub.current_period_end : null)
    await client.users.updateUserMetadata(userId, {
      publicMetadata: {
        plan: planForPrice(sub.items.data[0]?.price?.id),
        subscriptionId: sub.id,
        stripeCustomerId: sub.customer,
        cancelAt,
      },
    })
  } else {
    // canceled, unpaid, incomplete_expired, paused...: remove paid access.
    // Keep the customer ID so they can still see invoices in the portal.
    await client.users.updateUserMetadata(userId, {
      publicMetadata: { plan: null, subscriptionId: null, cancelAt: null, stripeCustomerId: sub.customer },
    })
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  const buf = await getRawBody(req)
  const sig = req.headers['stripe-signature']

  let event
  try {
    event = stripe.webhooks.constructEvent(buf, sig, process.env.STRIPE_WEBHOOK_SECRET)
  } catch (e) {
    console.error('Webhook error:', e.message)
    return res.status(400).send(`Webhook Error: ${e.message}`)
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        if (session.mode !== 'subscription' || !session.subscription) break
        const userId = session.metadata?.userId
        // Tag the subscription with the user so later updates/cancellations can find them
        if (userId) await stripe.subscriptions.update(session.subscription, { metadata: { userId } })
        await syncSubscription(session.subscription, { userId, fromCheckout: true })
        break
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription(event.data.object.id)
        break
    }
  } catch (e) {
    // 500 makes Stripe retry the event later
    console.error(`Failed to handle ${event.type}:`, e)
    return res.status(500).json({ error: 'Webhook handler failed' })
  }

  res.status(200).json({ received: true })
}
