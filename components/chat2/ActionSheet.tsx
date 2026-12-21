"use client";

import { Copy, CornerUpLeft, Forward, Pencil, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui";
import { QUICK_REACTIONS } from "./parts";

/** Long-press menu for a message: react, reply, copy, edit, forward, delete. */
export default function MessageActions({
  open, onClose, canEdit, canDelete, canCopy, onReact, onReply, onCopy, onEdit, onForward, onDelete,
}: {
  open: boolean; onClose: () => void;
  canEdit: boolean; canDelete: boolean; canCopy: boolean;
  onReact: (emoji: string) => void; onReply: () => void; onCopy: () => void;
  onEdit: () => void; onForward?: () => void; onDelete: () => void;
}) {
  const act = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <Sheet open={open} onClose={onClose}>
      <div style={{ display: "flex", justifyContent: "space-between", background: "#fff", borderRadius: 999, padding: "8px 12px" }}>
        {QUICK_REACTIONS.map(e => (
          <button key={e} type="button" onClick={act(() => onReact(e))} style={{ fontSize: 24, padding: 4 }} aria-label={`React ${e}`}>{e}</button>
        ))}
      </div>
      <div className="c-list">
        <button type="button" className="c-item" onClick={act(onReply)}><CornerUpLeft size={20} /><span className="title">Reply</span></button>
        {canCopy && <button type="button" className="c-item" onClick={act(onCopy)}><Copy size={20} /><span className="title">Copy text</span></button>}
        {canEdit && <button type="button" className="c-item" onClick={act(onEdit)}><Pencil size={20} /><span className="title">Edit</span></button>}
        {onForward && <button type="button" className="c-item" onClick={act(onForward)}><Forward size={20} /><span className="title">Forward to a person</span></button>}
        {canDelete && <button type="button" className="c-item" onClick={act(onDelete)} style={{ color: "var(--c-red)" }}><Trash2 size={20} /><span className="title">Delete</span></button>}
      </div>
    </Sheet>
  );
}
