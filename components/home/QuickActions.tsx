"use client";

import Link from "next/link";
import { useState } from "react";
import { LayoutGrid, X } from "lucide-react";
import { MORE_GROUPS, PRIMARY } from "./actions";

/** Home's quick actions. More expands in place to show every other shortcut. */
export default function QuickActions() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav className="c-actions" aria-label="Quick actions">
        {PRIMARY.map(({ href, label, Icon }) => (
          <Link key={label} href={href} className="c-action">
            <span className="disc"><Icon size={22} /></span>
            {label}
          </Link>
        ))}
        <button type="button" className="c-action" aria-expanded={open} aria-controls="more-actions" onClick={() => setOpen(o => !o)}>
          <span className={`disc${open ? " on" : ""}`}>{open ? <X size={22} /> : <LayoutGrid size={22} />}</span>
          {open ? "Less" : "More"}
        </button>
      </nav>
      <div id="more-actions" className={`c-expand${open ? " open" : ""}`} aria-hidden={!open}>
        <div>
          <section className="c-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {MORE_GROUPS.map(g => (
              <div key={g.label}>
                <div className="c-section-label" style={{ margin: "0 0 6px" }}>{g.label}</div>
                <div className="c-more-grid">
                  {g.items.map(({ href, label, Icon }) => (
                    <Link key={href + label} href={href} tabIndex={open ? 0 : -1}>
                      <span className="c-icon-tile"><Icon size={19} /></span>
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
