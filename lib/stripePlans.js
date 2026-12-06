// Server-side mapping between our plan names and Stripe price IDs.
export const PRICE_IDS = {
  querying: process.env.NEXT_PUBLIC_STRIPE_QUERYING_PRICE_ID,
  pro: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID,
}

// Subscription statuses that still grant access.
// past_due keeps access while Stripe retries the card.
export const ACTIVE_STATUSES = ['active', 'trialing', 'past_due']

export function planForPrice(priceId) {
  if (priceId && priceId === PRICE_IDS.pro) return 'pro'
  if (priceId && priceId === PRICE_IDS.querying) return 'querying'
  console.warn(`Unknown Stripe price ${priceId}; treating as "querying"`)
  return 'querying'
}

export function getOrigin(req) {
  return req.headers.origin || `https://${req.headers.host}`
}
