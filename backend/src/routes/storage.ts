import express, { Router } from "express";
import { resolveCaller } from "../lib/caller";
import { query } from "../lib/db";
import { ApiError } from "../lib/errors";

// File storage for avatars, chat media and voice notes (replaces Supabase Storage).
// Files live in Postgres; reads are public like the old public buckets.
export const storage = Router();

const BUCKETS = new Set(["avatars", "chat-media", "voice-notes", "community-media"]);
const MAX_BYTES = 4 * 1024 * 1024; // under Vercel's 4.5 MB request limit
const SAFE_PATH = /^[a-zA-Z0-9][a-zA-Z0-9._\-/]{0,250}$/;

function checkTarget(bucket: string, path: string) {
  if (!BUCKETS.has(bucket)) throw new ApiError(404, "bucket_not_found", "Bucket not found");
  if (!SAFE_PATH.test(path) || path.includes("..")) throw new ApiError(400, "invalid_path", "Invalid file path");
}

storage.post("/:bucket/upload", express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res) => {
  const caller = await resolveCaller(req);
  if (caller.kind === "anon") throw new ApiError(401, "unauthenticated", "Log in to upload files.");
  const bucket = String(req.params.bucket);
  const path = String(req.query.path ?? "");
  checkTarget(bucket, path);
  const body = req.body as Buffer;
  if (!Buffer.isBuffer(body) || body.length === 0) throw new ApiError(400, "empty_file", "The file is empty.");
  const contentType = (req.get("content-type") ?? "application/octet-stream").slice(0, 100);
  const owner = caller.kind === "user" ? caller.userId : null;
  const upsert = req.query.upsert === "true";

  const { rows } = await query<{ owner_id: string | null }>(
    `SELECT owner_id FROM storage_objects WHERE bucket = $1 AND path = $2`, [bucket, path]);
  if (rows[0]) {
    if (!upsert) throw new ApiError(409, "duplicate", "The resource already exists");
    if (owner && rows[0].owner_id !== owner) throw new ApiError(403, "forbidden", "You cannot replace this file.");
  }
  await query(
    `INSERT INTO storage_objects (bucket, path, owner_id, content_type, size, data)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (bucket, path) DO UPDATE SET content_type = EXCLUDED.content_type, size = EXCLUDED.size,
       data = EXCLUDED.data, updated_at = now()`,
    [bucket, path, owner, contentType, body.length, body],
  );
  res.json({ data: { path, fullPath: `${bucket}/${path}`, id: `${bucket}/${path}` }, error: null });
});

storage.post("/:bucket/remove", async (req, res) => {
  const caller = await resolveCaller(req);
  if (caller.kind === "anon") throw new ApiError(401, "unauthenticated", "Log in to continue.");
  const bucket = String(req.params.bucket);
  const paths = (Array.isArray(req.body?.paths) ? req.body.paths : []).map(String).slice(0, 100);
  for (const p of paths) checkTarget(bucket, p);
  const { rows } = caller.kind === "service"
    ? await query(`DELETE FROM storage_objects WHERE bucket = $1 AND path = ANY($2) RETURNING path`, [bucket, paths])
    : await query(`DELETE FROM storage_objects WHERE bucket = $1 AND path = ANY($2) AND owner_id = $3 RETURNING path`, [bucket, paths, caller.userId]);
  res.json({ data: rows.map((r) => ({ name: r.path })), error: null });
});

storage.post("/:bucket/list", async (req, res) => {
  const caller = await resolveCaller(req);
  if (caller.kind === "anon") throw new ApiError(401, "unauthenticated", "Log in to continue.");
  const bucket = String(req.params.bucket);
  if (!BUCKETS.has(bucket)) throw new ApiError(404, "bucket_not_found", "Bucket not found");
  const prefix = String(req.body?.prefix ?? "").replace(/\/?$/, (s) => (req.body?.prefix ? "/" : s));
  const limit = Math.min(Number(req.body?.limit ?? 100) || 100, 1000);
  const { rows } = await query<{ path: string; size: number; content_type: string; created_at: string; updated_at: string }>(
    `SELECT path, size, content_type, created_at, updated_at FROM storage_objects
      WHERE bucket = $1 AND path LIKE $2 || '%' ORDER BY path LIMIT $3`,
    [bucket, prefix, limit],
  );
  res.json({
    data: rows.map((r) => ({
      name: r.path.slice(prefix.length), id: `${bucket}/${r.path}`, created_at: r.created_at, updated_at: r.updated_at,
      metadata: { size: r.size, mimetype: r.content_type },
    })),
    error: null,
  });
});

storage.get("/:bucket/*path", async (req, res) => {
  const bucket = String(req.params.bucket);
  const raw = (req.params as unknown as { path: string[] | string }).path;
  const path = Array.isArray(raw) ? raw.join("/") : String(raw);
  checkTarget(bucket, path);
  const { rows } = await query<{ content_type: string; data: Buffer; updated_at: Date }>(
    `SELECT content_type, data, updated_at FROM storage_objects WHERE bucket = $1 AND path = $2`, [bucket, path]);
  if (!rows[0]) throw new ApiError(404, "not_found", "File not found");
  res.set({
    "Content-Type": rows[0].content_type,
    "Cache-Control": "public, max-age=300",
    "Last-Modified": rows[0].updated_at.toUTCString(),
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  res.send(rows[0].data);
});
