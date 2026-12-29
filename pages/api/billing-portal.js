import Stripe from 'stripe'
import { getAuth, clerkClient } from '@clerk/nextjs/server'
import { getOrigin } from '../../lib/stripePlans'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

// Opens Stripe's Customer Portal, where users change plan, update their card,
// see invoices or cancel.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { userId } = getAuth(req)
  if (!userId) return res.status(401).json({ error: 'Please sign in.' })

  try {
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const meta = user.publicMetadata || {}

    let customerId = meta.stripeCustomerId
    if (!customerId && meta.subscriptionId) {
      // Users who subscribed before we stored the customer ID
      const sub = await stripe.subscriptions.retrieve(meta.subscriptionId)
      customerId = sub.customer
    }
    if (!customerId) return res.status(400).json({ error: "We couldn't find a subscription for your account." })

    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${getOrigin(req)}/pricing`,
    })
    res.status(200).json({ url: portal.url })
  } catch (e) {
    console.error('Billing portal error:', e)
    res.status(500).json({ error: 'Could not open billing settings. Please try again.' })
  }
}
