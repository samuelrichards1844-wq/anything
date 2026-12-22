// Celeray runs on its own backend (backend/): this keeps the old import path working.
// In the browser it acts as the signed-in user (session cookie); see lib/db/client.ts.
export { createClient } from "@/lib/db/client";
