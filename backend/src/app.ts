import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import { config } from "./lib/config";
import { ApiError } from "./lib/errors";
import { auth } from "./routes/auth";
import { communities } from "./routes/communities";
import { db } from "./routes/db";
import { storage } from "./routes/storage";
import { presence } from "./routes/presence";
import { me } from "./routes/me";

export const app = express();

app.disable("x-powered-by");
// Behind Vercel / Render proxies: trust X-Forwarded-For for req.ip.
app.set("trust proxy", true);
app.use(express.json({ limit: "512kb" }));
app.use(cookieParser());

// CORS only for allow-listed origins (the frontend normally proxies /backend/* so requests are same-origin).
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && config.frontendOrigins.includes(origin)) {
    res.set({
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Content-Type, X-Service-Key",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      Vary: "Origin",
    });
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "celeray-backend" });
});

app.use("/auth", auth);
app.use("/me", me);
app.use("/communities", communities);
app.use("/db", db);
app.use("/storage", storage);
app.use("/presence", presence);

app.use((_req, _res, next) => next(new ApiError(404, "not_found", "Not found")));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.details } });
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: { code: "invalid_json", message: "Invalid request body." } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: "server_error", message: "Something went wrong. Try again." } });
});

export default app;
