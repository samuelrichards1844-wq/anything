// Celeray signs you out when the app is closed: the sign-in marks this tab
// as open in sessionStorage, which the browser clears when the tab closes.
// A screen that finds a session but no mark signs out and asks to log in.
const KEY = "celeray_open";

export function markSessionOpen() {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ }
}

export function isSessionOpen(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return true; }
}
