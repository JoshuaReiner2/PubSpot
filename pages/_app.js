import { ClerkProvider } from '@clerk/nextjs'
import '../styles/globals.css'

export default function App({ Component, pageProps }) {
  return (
    <ClerkProvider
      {...pageProps}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
    >
      <Component {...pageProps} />
    </ClerkProvider>
  )
}