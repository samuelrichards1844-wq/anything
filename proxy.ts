import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: { name: string; value: string; options?: object }[]) => {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options as any)
          )
        },
      },
    }
  )

  // getClaims checks the session token locally when the project uses signing
  // keys (no round trip to Supabase Auth), and refreshes it when it is close to expiry.
  const { data: claimsData } = await supabase.auth.getClaims()
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null

  const { pathname } = request.nextUrl

  const isAuthRoute = pathname.startsWith('/login')
    || pathname.startsWith('/signup')
    || pathname.startsWith('/splash')
    || pathname === '/'

  const APP_PREFIXES = [
    '/dashboard', '/admin', '/home', '/market', '/community', '/wallet',
    '/profile', '/settings', '/notifications', '/chats', '/search', '/scan', '/more', '/u',
  ]
  const isAppRoute = APP_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'))

  if (!user && isAppRoute) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && isAuthRoute) {
    return NextResponse.redirect(new URL('/home', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|offline.html).*)',
  ],
}
