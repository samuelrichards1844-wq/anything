"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney, type MoneyResult } from "@/lib/money/db";
import { Empty, useToast } from "@/components/ui";

/**
 * Runs a money function with one busy flag and a toast, then refreshes the
 * server-rendered screen so balances and lists update.
 */
export function useMoney() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function run<T = Record<string, unknown>>(
    fn: string, args: Record<string, unknown>,
    opts: { key?: string; success?: string; refresh?: boolean } = {},
  ): Promise<MoneyResult<T>> {
    setBusy(opts.key || fn);
    try {
      const res = await callMoney<T>(createClient(), fn, args);
      if (!res.ok) toast.show(res.error);
      else {
        if (opts.success) toast.show(opts.success);
        if (opts.refresh ?? true) router.refresh();
      }
      return res;
    } finally {
      setBusy(null);
    }
  }

  return { run, busy, toast: toast.node, show: toast.show };
}

/** Shown in place of a money screen until migration 004 is run on the database. */
export function NotReady({ what }: { what: string }) {
  return (
    <div className="c-card">
      <Empty icon={<Info size={20} />} title={`${what} is being switched on`}
        body="Everything is built and tested. It opens here as soon as the database update is applied." />
    </div>
  );
}
