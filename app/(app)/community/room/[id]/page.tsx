"use client";

import { useParams } from "next/navigation";
import RoomChat from "@/components/community/RoomChat";

export default function RoomPage() {
  const { id } = useParams<{ id: string }>();
  return <RoomChat channelId={id} />;
}
