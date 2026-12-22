import { Router } from "express";
import { query } from "../lib/db";
import { requireSession } from "../lib/session";

export const communities = Router();
communities.use(requireSession);

communities.get("/suggested", async (_req, res) => {
  const { rows } = await query(
    `SELECT id, name, type, join_mode, member_count
       FROM sub_communities
      WHERE is_suggested AND is_active
      ORDER BY member_count DESC
      LIMIT 10`,
  );
  // Ordered as in the design: open first.
  rows.sort((a, b) => Number(b.join_mode === "open") - Number(a.join_mode === "open"));
  res.json({ communities: rows });
});
