import Stripe from 'stripe'
import { getAuth, clerkClient } from '@clerk/nextjs/server'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)

const PRICE_IDS = {
  querying: process.env.NEXT_PUBLIC_STRIPE_QUERYING_PRICE_ID,
  pro: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID,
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
    const currentPlan = user.publicMetadata?.plan
    if (currentPlan === plan || currentPlan === 'pro') {
      return res.status(409).json({ error: `You're already on the ${currentPlan === 'pro' ? 'Pro' : 'Querying'} plan.` })
    }

    const origin = req.headers.origin || `https://${req.headers.host}`
    const email = user.emailAddresses?.find(e => e.id === user.primaryEmailAddressId)?.emailAddress

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      ...(email && { customer_email: email }),
      client_reference_id: userId,
      success_url: `${origin}/pricing?success=true`,
      cancel_url: `${origin}/pricing?canceled=true`,
      metadata: { userId },
    })

    res.status(200).json({ url: session.url })
  } catch (e) {
    console.error('Checkout error:', e)
    res.status(500).json({ error: 'Could not create checkout session. Please try again.' })
  }
}
