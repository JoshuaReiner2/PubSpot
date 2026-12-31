// Links that open a pre-filled draft in the author's own email account.
// PubSpot never sends queries itself: the author reviews the draft and presses send.
export function draftLinks({ to, subject, body }) {
  const enc = encodeURIComponent
  const text = body.replace(/\r\n/g, '\n')

  return {
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(subject)}&body=${enc(text)}`,
    outlook: `https://outlook.live.com/mail/0/deeplink/compose?to=${enc(to)}&subject=${enc(subject)}&body=${enc(text)}`,
    // The mailto: standard (RFC 6068) requires CRLF line breaks
    mailto: `mailto:${enc(to)}?subject=${enc(subject)}&body=${enc(text.replace(/\n/g, '\r\n'))}`,
  }
}
