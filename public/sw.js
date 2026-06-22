const CACHE_NAME = "celeray-v2";
const STATIC_ASSETS = [
  "/",
  "/splash",
  "/dashboard",
  "/login",
  "/signup",
  "/offline.html",
];

// Install
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

// Activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

function shouldCache(url) {
  // Never cache API calls, Supabase endpoints, or dynamic data
  if (url.includes("/api/")) return false;
  if (url.includes("supabase.co")) return false;
  if (url.includes("/rest/v1/")) return false;
  if (url.includes("/auth/v1/")) return false;
  if (url.includes("/realtime/v1/")) return false;
  return true;
}

// Fetch — network first, cache fallback (static assets only)
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = event.request.url;
  if (!url.startsWith(self.location.origin) && !shouldCache(url)) return;
  if (!shouldCache(url)) {
    // Pass API/Supabase requests straight through without caching
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone);
        });
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          return cached || caches.match("/offline.html");
        });
      })
  );
});

// Push notifications
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Celeray", {
      body:    data.message || data.body || "",
      icon:    "/icons/icon-192.png",
      badge:   "/icons/icon-72.png",
      data:    { url: data.actionUrl || data.url || "/" },
      vibrate: [200, 100, 200],
      tag:     data.type || "default",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === url && "focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
