import { useEffect, useRef, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import Nav from '../components/Nav'
import Contact from '../components/Contact'
import { useUser } from '@clerk/nextjs'
import { useCheckout, PAID_PLANS } from '../lib/useCheckout'
import styles from '../styles/Pricing.module.css'

export default function Pricing() {
  const router = useRouter()
  const { isLoaded, isSignedIn, user } = useUser()
  const { startCheckout, openPortal, pendingPlan, error } = useCheckout()
  const [activating, setActivating] = useState(false)
  const resumed = useRef(false)

  const plan = user?.publicMetadata?.plan
  const cancelAt = user?.publicMetadata?.cancelAt
  const planName = plan === 'pro' ? 'Pro' : 'Querying'
  // ?success=<plan> after Stripe; 'true' from older links means "any plan"
  const successPlan = router.query.success
  const success = !!successPlan
  const canceled = router.query.canceled === 'true'

  // Coming back from sign-up with ?plan=...: continue straight to checkout
  useEffect(() => {
    if (!router.isReady || !isLoaded || !isSignedIn || resumed.current) return
    const wanted = router.query.plan
    if (!PAID_PLANS.includes(wanted)) return
    resumed.current = true
    router.replace('/pricing', undefined, { shallow: true })
    if (plan === wanted || plan === 'pro') return
    startCheckout(wanted)
  }, [router.isReady, router.query.plan, isLoaded, isSignedIn, plan])

  // Back from Stripe: the webhook updates the plan a moment later, so refresh the user a few times
  const polled = useRef(false)
  useEffect(() => {
    if (!success || !isLoaded || !user || polled.current) return
    polled.current = true
    const done = () => {
      const now = user.publicMetadata?.plan
      return successPlan === 'true' ? !!now : now === successPlan
    }
    if (done()) return
    setActivating(true)
    let tries = 0
    const timer = setInterval(async () => {
      tries += 1
      await user.reload().catch(() => {})
      if (done() || tries >= 8) {
        clearInterval(timer)
        setActivating(false)
      }
    }, 2000)
    return () => clearInterval(timer)
  }, [success, successPlan, isLoaded, user])

  const paidButton = (planKey, label) => {
    if (plan === planKey || (planKey === 'querying' && plan === 'pro')) {
      return <div className={styles.currentBtn}>{plan === planKey ? 'Current plan' : 'Included in Pro'}</div>
    }
    return (
      <button
        className={styles.upgradeBtn}
        disabled={!isLoaded || !!pendingPlan}
        onClick={() => startCheckout(planKey)}
      >
        {pendingPlan === planKey ? 'Redirecting to checkout…' : label}
      </button>
    )
  }

  return (
    <>
      <Head>
        <title>Pricing — PubSpot</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Nav />
      <main className={styles.main}>
        <div className={styles.header}>
          <div className={styles.eyebrow}>Pricing</div>
          <h1>Simple pricing for every stage of your journey.</h1>
          <p>Start free. Upgrade when you're ready to query.</p>
        </div>

        {success && (
          <div className={styles.notice}>
            {activating
              ? 'Payment received. Updating your plan…'
              : plan
                ? `Payment received. You're on the ${planName} plan.`
                : 'Payment received. Your plan will be active shortly. Refresh this page in a minute if it isn’t showing yet.'}
          </div>
        )}
        {canceled && <div className={styles.notice}>Checkout canceled. You haven't been charged.</div>}
        {error && <div className={`${styles.notice} ${styles.noticeError}`}>{error}</div>}

        <div className={styles.grid}>
          <div className={styles.plan}>
            <div className={styles.planName}>Free</div>
            <div className={styles.planPrice}>$0<span>/mo</span></div>
            <p className={styles.planDesc}>Generate and preview your proposal.</p>
            <ul className={styles.features}>
              <li>1 proposal generation</li>
              <li>Full editing and preview</li>
              <li>Download your proposal</li>
              <li>No agent querying</li>
            </ul>
            {!isSignedIn ? (
              <Link href="/sign-up" className={styles.upgradeBtn}>Get started</Link>
            ) : !plan ? (
              <div className={styles.currentBtn}>Your current plan</div>
            ) : null}
          </div>

          <div className={`${styles.plan} ${styles.featured}`}>
            <div className={styles.badge}>Most popular</div>
            <div className={styles.planName}>Querying</div>
            <div className={styles.planPrice}>$29<span>/mo</span></div>
            <p className={styles.planDesc}>For authors actively querying agents.</p>
            <ul className={styles.features}>
              <li>Unlimited proposals</li>
              <li>50 queries / month</li>
              <li>Full agent database</li>
              <li>Query tracking dashboard</li>
              <li>Response notifications</li>
            </ul>
            {paidButton('querying', 'Upgrade to Querying')}
          </div>

          <div className={styles.plan}>
            <div className={styles.planName}>Pro</div>
            <div className={styles.planPrice}>$69<span>/mo</span></div>
            <p className={styles.planDesc}>For authors at high query volume.</p>
            <ul className={styles.features}>
              <li>Everything in Querying</li>
              <li>200 queries / month</li>
              <li>Multiple projects</li>
              <li>Priority agent matching</li>
              <li>Analytics dashboard</li>
            </ul>
            {paidButton('pro', 'Upgrade to Pro')}
          </div>
        </div>

        {plan && (
          <div className={styles.manage} style={{ marginTop: '48px' }}>
            {cancelAt ? (
              <p>
                Your {planName} plan is cancelled and ends on{' '}
                <strong>{new Date(cancelAt * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</strong>.
                You can resume it any time before then.
              </p>
            ) : (
              <p>You're on the <strong>{planName}</strong> plan.</p>
            )}
            <button className={styles.manageBtn} onClick={openPortal} disabled={!!pendingPlan}>
              {pendingPlan === 'portal' ? 'Opening billing…' : 'Manage subscription'}
            </button>
            <p className={styles.manageHint}>Change plan, update your card, view invoices or cancel.</p>
          </div>
        )}

        <Contact />
      </main>
    </>
  )
}
