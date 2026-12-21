import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { SubHeader } from "@/components/ui";
import HelpClient, { type Faq } from "./HelpClient";

const FAQS: Faq[] = [
  { topic: "Birthdays", q: "How do birthday contributions work?", a: "Everyone in your community contributes towards each member's birthday. On your birthday, what your community contributed for you is paid into your wallet. Your payout target is set from what you contributed to other birthdays over the past 12 months." },
  { topic: "Birthdays", q: "Can I lose my birthday payout if I missed contributions?", a: "No. Your payout is whatever your community contributed for you. Missing your own contributions lowers your account health and slows your tier progress, not what you receive." },
  { topic: "Birthdays", q: "What happens if my target isn't met?", a: "Whatever was collected is paid to you anyway. Smaller communities or slow months may not fully cover your target; the community reserve helps bridge shortfalls over time." },
  { topic: "Birthdays", q: "What is a contribution window?", a: "The period when your community can contribute towards your birthday. For most members it opens 3 days before your birthday and closes at midnight on the day. Members with 95–100 health get a 5-day window." },
  { topic: "Birthdays", q: "How do gifts work?", a: "Any member can send you a gift on top of contributions. Gifts have no fixed amount and go entirely to you. They show on your birthday page." },
  { topic: "Birthdays", q: "What happens if I join mid-year?", a: "Your history starts the day you join, so your first payout reflects only the months you were active. You receive back in proportion to what you put in from your join date." },
  { topic: "Birthdays", q: "What is the community reserve?", a: "A 4% surcharge on every contribution goes into the community reserve. It only covers shortfalls when a pool falls short of a member's guaranteed base; it isn't used for bonuses." },
  { topic: "Community", q: "Can I be in more than one community?", a: "No. You belong to one community at a time. You can leave and join another, but you contribute to and receive from one community at a time." },
  { topic: "Community", q: "Can I contribute to someone outside my community?", a: "Not as a birthday contribution; those stay inside your community. You can send money to any Celeray member by username from Wallet → Send." },
  { topic: "Community", q: "How do I report a problem in my community?", a: "Open Community → Tickets and pick a category. Your admins and moderators see it. To report a person, open their profile and tap Report." },
  { topic: "Health and tiers", q: "What raises my account health?", a: "Contributing 3+ days early (+5), 1–2 days early (+3) or on the day (+2), contributing above your community's average (+5), sending a gift (+5), and a 30-day clean record (+2)." },
  { topic: "Health and tiers", q: "What lowers my account health?", a: "A missed contribution (−15), an unfunded wallet on a due date (−2), 30 days without activity (−10), and leaving then rejoining the same community in a year (−10)." },
  { topic: "Health and tiers", q: "Does my tier affect my payout?", a: "No. Your payout is what was contributed for you. Tiers affect your standing, privileges and how much you'll be able to borrow on the Market." },
  { topic: "Health and tiers", q: "How long does it take to reach Odogwu?", a: "Usually 2 to 3 years of consistent, generous participation. Most active members reach Champion within 18 months." },
  { topic: "Wallet", q: "How do I add money?", a: "Wallet → Add money. Pay by bank transfer, card or USSD through Paystack, or charge a saved card. Your wallet is credited as soon as the payment is confirmed." },
  { topic: "Wallet", q: "How do I withdraw?", a: "Wallet → Withdraw. Choose or add a bank account in your own name. Money held for your birthday payout can't be withdrawn until it's released." },
  { topic: "Wallet", q: "A payment didn't show up. What do I do?", a: "Open Wallet → Activity and tap “Missing a payment? Check again”. If it still isn't there, raise a ticket under Payments." },
  { topic: "Verification", q: "Why do I need to verify?", a: "Verifying your NIN protects your community's money. You need it to contribute to birthdays and send birthday gifts, and later to borrow and lend. Your NIN is never shown to other members." },
];

export default function HelpPage() {
  const topics = [...new Set(FAQS.map(f => f.topic))];
  return (
    <main className="c-screen no-nav">
      <SubHeader title="Help and support" backHref="/profile" />
      <HelpClient faqs={FAQS} topics={topics} />
      <section className="c-card c-col" style={{ alignItems: "stretch" }}>
        <div className="c-h3">Still stuck?</div>
        <div className="c-small">Raise a ticket and our team will get back to you. To report a member, open their profile and tap Report.</div>
        <Link href="/community/tickets" className="c-btn block"><MessageCircle size={17} /> Contact support</Link>
      </section>
      <div className="c-small" style={{ textAlign: "center" }}>
        <Link href="/terms" className="c-green-text">Terms</Link> · <Link href="/privacy" className="c-green-text">Privacy</Link>
      </div>
    </main>
  );
}
