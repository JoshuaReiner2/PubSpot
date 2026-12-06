import Stripe from 'stripe'
import { getAuth, clerkClient } from '@clerk/nextjs/server'
import { PRICE_IDS, ACTIVE_STATUSES, getOrigin } from '../../lib/stripePlans'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

// Existing subscriber changing plan: send them to the Customer Portal to swap
// the price on their current subscription instead of buying a second one.
async function planChangeUrl(sub, plan, priceId, origin) {
  const return_url = `${origin}/pricing`
  try {
    const portal = await stripe.billingPortal.sessions.create({
      customer: sub.customer,
      return_url,
      flow_data: {
        type: 'subscription_update_confirm',
        subscription_update_confirm: {
          subscription: sub.id,
          items: [{ id: sub.items.data[0].id, price: priceId, quantity: 1 }],
        },
        after_completion: { type: 'redirect', redirect: { return_url: `${origin}/pricing?success=${plan}` } },
      },
    })
    return portal.url
  } catch (e) {
    // e.g. plan switching not enabled in the portal settings: open the portal home instead
    console.warn('Plan-change portal flow failed, opening portal home:', e.message)
    const portal = await stripe.billingPortal.sessions.create({ customer: sub.customer, return_url })
    return portal.url
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Please sign in to upgrade.' })

  const { plan } = req.body || {}
  if (!Object.prototype.hasOwnProperty.call(PRICE_IDS, plan)) {
    return res.status(400).json({ error: 'Unknown plan.' })
  }

  const priceId = PRICE_IDS[plan]
  if (!priceId) {
    console.error(`Stripe price ID env var is not set for plan "${plan}"`)
    return res.status(500).json({ error: 'Checkout is not set up for this plan yet. Please contact support.' })
  }

  try {
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const meta = user.publicMetadata || {}
    const currentPlan = meta.plan
    if (currentPlan === plan || currentPlan === 'pro') {
      return res.status(409).json({ error: `You're already on the ${currentPlan === 'pro' ? 'Pro' : 'Querying'} plan.` })
    }

    const origin = getOrigin(req)

    if (meta.subscriptionId) {
      const sub = await stripe.subscriptions.retrieve(meta.subscriptionId)
      if (ACTIVE_STATUSES.includes(sub.status)) {
        return res.status(200).json({ url: await planChangeUrl(sub, plan, priceId, origin) })
      }
    }

    const email = user.emailAddresses?.find(e => e.id === user.primaryEmailAddressId)?.emailAddress

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      // Reuse the Stripe customer if they've subscribed before, so invoices stay together
      ...(meta.stripeCustomerId ? { customer: meta.stripeCustomerId } : email ? { customer_email: email } : {}),
      client_reference_id: userId,
      success_url: `${origin}/pricing?success=${plan}`,
      cancel_url: `${origin}/pricing?canceled=true`,
      metadata: { userId },
      subscription_data: { metadata: { userId } },
    })

    res.status(200).json({ url: session.url })
  } catch (e) {
    console.error('Checkout error:', e)
    res.status(500).json({ error: 'Could not create checkout session. Please try again.' })
  }
}
