"use client";

import { useEffect, useState } from "react";
import { UserPlus, UserCheck, Loader } from "lucide-react";

type Props = {
  targetUserId: string;
  currentUserId: string;
  initialFollowing?: boolean;
  onFollowChange?: (following: boolean, newCount: number) => void;
  size?: "sm" | "md";
};

export default function FollowButton({
  targetUserId, currentUserId,
  initialFollowing = false,
  onFollowChange, size = "md",
}: Props) {
  const [following, setFollowing] = useState(initialFollowing);
  const [loading,   setLoading]   = useState(true);
  const [acting,    setActing]    = useState(false);

  useEffect(() => {
    if (targetUserId === currentUserId) { setLoading(false); return; }
    fetch(`/api/social/follow?following_id=${targetUserId}`)
      .then(r => r.json())
      .then(d => { setFollowing(d.following); setLoading(false); });
  }, [targetUserId, currentUserId]);

  async function toggle() {
    if (acting || loading || targetUserId === currentUserId) return;
    setActing(true);
    const action = following ? "unfollow" : "follow";

    const res = await fetch("/api/social/follow", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ following_id: targetUserId, action }),
    });

    const data = await res.json();
    if (res.ok) {
      const nowFollowing = action === "follow";
      setFollowing(nowFollowing);
      onFollowChange?.(nowFollowing, data.followers_count || 0);
    }
    setActing(false);
  }

  if (targetUserId === currentUserId) return null;

  const isSmall = size === "sm";

  return (
    <button
      onClick={toggle}
      disabled={acting || loading}
      style={{
        display: "flex", alignItems: "center", gap: isSmall ? 4 : 6,
        padding: isSmall ? "5px 12px" : "9px 18px",
        borderRadius: 10, border: "none", cursor: acting ? "not-allowed" : "pointer",
        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700,
        fontSize: isSmall ? 12 : 13,
        background: following
          ? "rgba(255,255,255,0.07)"
          : "linear-gradient(135deg,#D4A820,#F0C93A)",
        color:    following ? "rgba(255,255,255,0.6)" : "#050D18",
        outline:  following ? "1px solid rgba(255,255,255,0.12)" : "none",
        transition: "all 0.2s",
        opacity: loading ? 0.5 : 1,
      }}
    >
      {acting || loading
        ? <Loader size={isSmall ? 12 : 14} style={{ animation: "spin 0.8s linear infinite" }} />
        : following
          ? <UserCheck size={isSmall ? 12 : 14} strokeWidth={2.5} />
          : <UserPlus  size={isSmall ? 12 : 14} strokeWidth={2.5} />}
      {acting ? "…" : following ? "Following" : "Follow"}
      <style>{`@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}`}</style>
    </button>
  );
}