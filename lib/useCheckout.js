import { useState } from 'react'
import { useUser } from '@clerk/nextjs'

export const PAID_PLANS = ['querying', 'pro']

// Starts a Stripe Checkout for a paid plan.
// Signed-out users are sent to sign-up first, then back to /pricing?plan=...,
// which resumes checkout for the plan they picked.
export function useCheckout() {
  const { isLoaded, isSignedIn } = useUser()
  const [pendingPlan, setPendingPlan] = useState(null)
  const [error, setError] = useState('')

  const startCheckout = async (plan) => {
    if (!isLoaded || pendingPlan) return
    setError('')

    if (!isSignedIn) {
      const returnTo = `${window.location.origin}/pricing?plan=${plan}`
      window.location.href = `/sign-up?redirect_url=${encodeURIComponent(returnTo)}`
      return
    }

    setPendingPlan(plan)
    try {
      const res = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.url) {
        window.location.href = data.url
        return
      }
      console.error('Checkout failed:', res.status, data)
      setError(data.error || 'Could not start checkout. Please try again.')
    } catch (err) {
      console.error('Checkout error:', err)
      setError('Could not start checkout. Please check your connection and try again.')
    }
    setPendingPlan(null)
  }

  // Opens Stripe's Customer Portal (change plan, update card, invoices, cancel)
  const openPortal = async () => {
    if (pendingPlan) return
    setError('')
    setPendingPlan('portal')
    try {
      const res = await fetch('/api/billing-portal', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.url) {
        window.location.href = data.url
        return
      }
      console.error('Billing portal failed:', res.status, data)
      setError(data.error || 'Could not open billing settings. Please try again.')
    } catch (err) {
      console.error('Billing portal error:', err)
      setError('Could not open billing settings. Please check your connection and try again.')
    }
    setPendingPlan(null)
  }

  return { startCheckout, openPortal, pendingPlan, error }
}
