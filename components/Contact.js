import { useState } from 'react'
import styles from './Contact.module.css'

const EMAIL = 'info@pubspot.ink'
const MAILTO = `mailto:${EMAIL}?subject=${encodeURIComponent('Question about PubSpot')}`

export default function Contact() {
  const [copied, setCopied] = useState(false)

  // mailto: does nothing on devices with no email app set up, so offer a copy too
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(EMAIL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the address is still visible to select by hand
    }
  }

  return (
    <section id="contact" className={styles.contact}>
      <h2>Any questions?</h2>
      <p>Shoot us an email at <a href={MAILTO}>{EMAIL}</a></p>
      <div className={styles.actions}>
        <a href={MAILTO} className={styles.emailBtn}>Email us</a>
        <button type="button" className={styles.copyBtn} onClick={copyEmail} aria-live="polite">
          {copied ? 'Copied!' : 'Copy address'}
        </button>
      </div>
    </section>
  )
}
