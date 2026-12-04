import { ClerkProvider } from '@clerk/nextjs'
import '../styles/globals.css'

export default function App({ Component, pageProps }) {
  return (
    <ClerkProvider {...pageProps} afterSignOutUrl="/">
      <Component {...pageProps} />
    </ClerkProvider>
  )
}