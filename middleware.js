import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

// Routes anyone can reach without signing in.
// /api/webhook must stay public: Stripe calls it with no Clerk session.
const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/pricing',
  '/terms',
  '/privacy',
  '/api/webhook',
])

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect()
  }
}, {
  // Send signed-out users to our own pages, not Clerk's hosted Account Portal
  signInUrl: '/sign-in',
  signUpUrl: '/sign-up',
})

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
