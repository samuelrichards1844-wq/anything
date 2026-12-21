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
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.paystack.co https://fcm.googleapis.com https://unpkg.com https://cdn.jsdelivr.net https://nominatim.openstreetmap.org",
      "media-src 'self' blob: https://*.supabase.co",
      "frame-src https://js.paystack.co https://checkout.paystack.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  turbopack: {},
  experimental: {
    scrollRestoration: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  // Stopgap while Celeray 2.0 is rebuilt: a 2.0 link whose screen is not
  // remade yet opens the working legacy page. Delete each line as its
  // 2.0 screen ships.
  async redirects() {
    const legacy: [string, string][] = [
      ["/profile", "/dashboard/profile"],
      ["/profile/invite", "/dashboard/profile"],
      ["/profile/verification", "/dashboard/settings"],
      ["/profile/saved-birthdays", "/dashboard/birthdays"],
      ["/settings", "/dashboard/settings"],
      ["/settings/:path*", "/dashboard/settings"],
      ["/notifications", "/dashboard/notifications"],
      ["/chats", "/dashboard/chat"],
      ["/chats/:userId", "/dashboard/chat/:userId"],
      ["/search", "/dashboard/search"],
      ["/scan", "/dashboard/profile"],
      ["/more", "/dashboard"],
      ["/community/room/:id", "/dashboard/community/channel/:id"],
      ["/community/announcements", "/dashboard/community"],
      ["/community/celebrations", "/dashboard/birthdays"],
      ["/community/celebrations/:id", "/dashboard/birthdays"],
      ["/community/games", "/dashboard/community/games"],
      ["/community/games/:id", "/dashboard/community/games/:id"],
      ["/community/tickets", "/dashboard/community/tickets"],
      ["/community/contributions", "/dashboard/contribute"],
      ["/community/settings", "/community/mod"],
      ["/community/join", "/dashboard/community"],
      ["/wallet/add", "/dashboard/wallet"],
      ["/wallet/withdraw", "/dashboard/wallet"],
      ["/wallet/send", "/dashboard/wallet"],
      ["/wallet/activity", "/dashboard/transactions"],
      ["/wallet/statement", "/dashboard/transactions"],
    ];
    return legacy.map(([source, destination]) => ({ source, destination, permanent: false }));
  },
};

export default nextConfig;
