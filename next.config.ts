import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options",           value: "DENY" },
  { key: "X-Content-Type-Options",    value: "nosniff" },
  { key: "Referrer-Policy",           value: "strict-origin-when-cross-origin" },
  { key: "X-XSS-Protection",          value: "1; mode=block" },
  { key: "Permissions-Policy",        value: "camera=(), geolocation=(self)" },
  {
    key:   "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.paystack.co",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.paystack.co https://fcm.googleapis.com https://unpkg.com https://cdn.jsdelivr.net https://nominatim.openstreetmap.org",
      "media-src 'self' blob:",
      "frame-src https://js.paystack.co https://checkout.paystack.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
    ].join("; "),
  },
];

// Browser calls to /backend/* are proxied to the API, so the session cookie stays first-party.
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  turbopack: {},
  experimental: {
    scrollRestoration: true,
  },
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  // Every legacy address opens its Celeray 2.0 screen, so old links,
  // bookmarks and notification URLs land in the new app.
  async redirects() {
    const moved: [string, string][] = [
      ["/dashboard", "/home"],
      ["/dashboard/profile", "/profile"],
      ["/dashboard/settings", "/settings"],
      ["/dashboard/notifications", "/notifications"],
      ["/dashboard/search", "/search"],
      ["/dashboard/users/:id", "/u/:id"],
      ["/dashboard/chat", "/chats"],
      ["/dashboard/chat/:userId", "/chats/:userId"],
      ["/dashboard/wallet", "/wallet"],
      ["/dashboard/wallet/:path*", "/wallet"],
      ["/dashboard/transactions", "/wallet/activity"],
      ["/dashboard/community", "/community"],
      ["/dashboard/community/channel/:channelId", "/community/room/:channelId"],
      ["/dashboard/community/games", "/community/games"],
      ["/dashboard/community/games/:id", "/community/games/:id"],
      ["/dashboard/community/tickets", "/community/tickets"],
      ["/dashboard/community/:id/breakdown", "/community/celebrations/contributions"],
      ["/dashboard/community/:id", "/community"],
      ["/dashboard/birthdays", "/community/celebrations"],
      ["/dashboard/birthdays/:path*", "/community/celebrations"],
      ["/dashboard/gift-ideas", "/community/celebrations"],
      ["/dashboard/guide", "/help"],
      ["/dashboard/tasks", "/profile/points"],
      ["/wishlist/:userId", "/community/celebrations/:userId"],
      ["/contribute/:userId", "/community/celebrations/:userId"],
      ["/community/mod", "/community/settings"],
      ["/community/birthdays", "/community/celebrations"],
      ["/community/join", "/search?tab=communities"],
    ];
    return [
      // Contribution links carry the birthday person as a query parameter.
      ...["recipient", "recipient_id"].map(key => ({
        source: "/dashboard/contribute",
        has: [{ type: "query" as const, key, value: "(?<rid>[^&]+)" }],
        destination: "/community/celebrations/:rid",
        permanent: false,
      })),
      { source: "/dashboard/contribute", destination: "/community/celebrations/contributions", permanent: false },
      ...moved.map(([source, destination]) => ({ source, destination, permanent: false })),
    ];
  },
};

export default nextConfig;
