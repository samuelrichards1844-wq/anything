import Link from "next/link";
import { Baby, Cake, ChevronRight, GraduationCap, Heart, HandCoins, HandHeart, PartyPopper, RefreshCw, Wallet } from "lucide-react";
import { Empty } from "@/components/ui";
import { NewCollection } from "@/components/money/CollectionActions";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { KIND_LABEL, PERSON_KINDS, type CollectionKind } from "@/lib/money/db";

export type TabCollection = {
  id: string; title: string; kind: CollectionKind; amount: number | null; beneficiary_id: string | null;
  closes_on: string | null; created_at: string;
};
export type TabAjo = { id: string; name: string; status: string; current_cycle: number; slots: number; amount: number; frequency: string };
type Member = { id: string; name: string; username: string | null; avatar_url: string | null };

const KIND_ICON: Partial<Record<CollectionKind, typeof Cake>> = {
  wedding: Heart, new_baby: Baby, graduation: GraduationCap, anniversary: Heart, support: HandHeart, celebration: PartyPopper,
};

const isPerson = (k: CollectionKind) => (PERSON_KINDS as readonly string[]).includes(k);

/** Where a member stands on one collection, as a short pill. */
function standing(c: TabCollection, mine: number, forMe: boolean) {
  if (forMe) return <span className="c-pill">For you</span>;
  if (c.amount) {
    const owed = Math.max(0, Number(c.amount) - mine);
    if (owed === 0) return <span className="c-pill">Paid</span>;
    return <span className="c-pill cream">{mine > 0 ? `${naira(owed)} left` : `${naira(Number(c.amount))} due`}</span>;
  }
  return mine > 0 ? <span className="c-pill">You gave {naira(mine)}</span> : <span className="c-pill grey">Any amount</span>;
}

/**
 * The Contributions tab of Community: everything that involves money, as the
 * admins set it up. Celebrations first (birthdays, then occasions such as
 * weddings), then dues, levies and projects, then ajo and the wallet.
 */
export default function ContributionsTab({
  ready, isAdmin, meId, collections, myPaid, nameOf, birthdaysLine, ajo, myAjo, wallet, openWithdrawals, members,
}: {
  ready: boolean; isAdmin: boolean; meId: string;
  collections: TabCollection[]; myPaid: Record<string, number>; nameOf: Record<string, string>;
  birthdaysLine: string; ajo: TabAjo[]; myAjo: string[]; wallet: number; openWithdrawals: number; members: Member[];
}) {
  const celebrations = collections.filter(c => isPerson(c.kind));
  const community = collections.filter(c => !isPerson(c.kind));
  const closes = (c: TabCollection) => c.closes_on
    ? ` · closes ${new Date(c.closes_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "";

  return (
    <>
      <div className="c-section-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>Celebrations</span>
        {isAdmin && ready && <NewCollection mode="person" members={members} compact />}
      </div>
      <nav className="c-list">
        <Link href="/community/celebrations" className="c-item">
          <span className="c-icon-tile cream"><Cake size={19} /></span>
          <div className="c-grow"><div className="title">Birthdays</div><div className="sub c-ellipsis">{birthdaysLine}</div></div>
          <ChevronRight size={18} color="var(--c-text-3)" />
        </Link>
        {celebrations.map(c => {
          const Icon = KIND_ICON[c.kind] || PartyPopper;
          const who = c.beneficiary_id ? nameOf[c.beneficiary_id] : null;
          return (
            <Link key={c.id} href={`/community/celebrations/c/${c.id}`} className="c-item">
              <span className="c-icon-tile cream"><Icon size={19} /></span>
              <div className="c-grow">
                <div className="title c-ellipsis">{c.title}</div>
                <div className="sub c-ellipsis">{KIND_LABEL[c.kind]}{who ? ` · for ${who}` : ""}{closes(c)}</div>
              </div>
              {standing(c, myPaid[c.id] || 0, c.beneficiary_id === meId)}
            </Link>
          );
        })}
      </nav>

      <div className="c-section-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>Dues, levies and projects</span>
        {isAdmin && ready && <NewCollection mode="community" compact />}
      </div>
      {!ready ? <NotReady what="Community collections" /> : community.length === 0 ? (
        <div className="c-card">
          <Empty icon={<HandCoins size={20} />} title="Nothing to pay right now"
            body={isAdmin ? "Use + to start dues, a levy, a project or anything your community needs." : "When your admins start a collection, it shows here."} />
        </div>
      ) : (
        <nav className="c-list">
          {community.map(c => (
            <Link key={c.id} href={`/community/contributions/${c.id}`} className="c-item">
              <span className="c-icon-tile"><HandCoins size={19} /></span>
              <div className="c-grow">
                <div className="title c-ellipsis">{c.title}</div>
                <div className="sub c-ellipsis">{KIND_LABEL[c.kind]}{c.amount ? ` · ${naira(Number(c.amount))} each` : ""}{closes(c)}</div>
              </div>
              {standing(c, myPaid[c.id] || 0, false)}
            </Link>
          ))}
        </nav>
      )}

      {ready && (
        <>
          <div className="c-section-label">Savings and wallet</div>
          <nav className="c-list">
            {ajo.map(g => (
              <Link key={g.id} href={`/community/ajo/${g.id}`} className="c-item">
                <span className="c-icon-tile"><RefreshCw size={19} /></span>
                <div className="c-grow">
                  <div className="title c-ellipsis">{g.name}</div>
                  <div className="sub c-ellipsis">
                    Ajo · {naira(Number(g.amount))} {g.frequency} · {g.status === "running" ? `round ${g.current_cycle} of ${g.slots}` : "filling up"}
                  </div>
                </div>
                {myAjo.includes(g.id) ? <span className="c-pill">You&apos;re in</span> : g.status === "forming" ? <span className="c-pill grey">Open to join</span> : null}
              </Link>
            ))}
            <Link href="/community/ajo" className="c-item">
              <span className="c-icon-tile"><RefreshCw size={19} /></span>
              <div className="c-grow"><div className="title">{ajo.length ? "All ajo groups" : "Ajo"}</div><div className="sub">Save together and take turns collecting the pot</div></div>
              <ChevronRight size={18} color="var(--c-text-3)" />
            </Link>
            <Link href="/community/contributions" className="c-item">
              <span className="c-icon-tile dark"><Wallet size={19} /></span>
              <div className="c-grow">
                <div className="title">Community wallet · {naira(wallet)}</div>
                <div className="sub">{openWithdrawals ? `${openWithdrawals} withdrawal waiting for votes` : "Activity and withdrawals, visible to all members"}</div>
              </div>
              <ChevronRight size={18} color="var(--c-text-3)" />
            </Link>
          </nav>
        </>
      )}
    </>
  );
}
