"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Coins, Users, Calendar, Cake, Lock, Globe, CreditCard,
  Zap, BarChart3, Trophy, Sprout, Star, Gem, Crown, ShieldCheck,
  FileText, Gift, MessageSquare, CheckCircle, Building2, Vote,
  TrendingUp, Bell, ArrowLeftRight, Landmark, Scale, Shield,
  Briefcase, Search, FlaskConical, Wallet, Handshake, CircleDot,
  BadgeCheck, Banknote, ScanSearch, ChevronRight, Dot,
} from "lucide-react";
import style from "styled-jsx/style";

/* ── tiny helpers ─────────────────────────────── */
const Arrow = () => <ArrowRight size={18} strokeWidth={2.5} />;

const Pip = ({ color = "#D4A820" }) => (
  <span style={{ display:"inline-block", width:8, height:8, borderRadius:"50%", background:color, flexShrink:0 }} />
);

/* ── icon wrapper for consistent sizing ──────── */
function IC({ icon: Icon, size=22, color="currentColor" }: { icon: React.ElementType; size?: number; color?: string }) {
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}

/* ── DATA ────────────────────────────────────── */
const TIERS = [
  { name:"Starter",  Icon:Sprout,  range:"₦1,000 – ₦4,999",  qtr:"₦12,000 min / qtr",  monthly:"₦4k–₦12k/mo",  color:"#1A8FBF", glow:"rgba(26,143,191,0.15)" },
  { name:"Standard", Icon:Star,    range:"₦5,000 – ₦9,999",  qtr:"₦40,000 min / qtr",  monthly:"₦13k–₦25k/mo", color:"#D4A820", glow:"rgba(212,168,32,0.15)", popular:true },
  { name:"Premium",  Icon:Gem,     range:"₦10,000 – ₦24,999", qtr:"₦80,000 min / qtr", monthly:"₦27k–₦60k/mo", color:"#8B5CF6", glow:"rgba(139,92,246,0.15)" },
  { name:"Elite",    Icon:Crown,   range:"₦25,000+",           qtr:"₦180,000 min / qtr", monthly:"₦60k+/mo",    color:"#EF4444", glow:"rgba(239,68,68,0.15)" },
];

const EARN_ACTIONS = [
  { action:"Account + BVN verification",         cely:"500",       Icon:ShieldCheck },
  { action:"DOB document verified",              cely:"300",       Icon:FileText    },
  { action:"Simulated contribution (on time)",   cely:"100",       Icon:Cake        },
  { action:"Voluntary boost gift sent",          cely:"50–250",    Icon:Gift        },
  { action:"Quality community message",          cely:"25",        Icon:MessageSquare},
  { action:"Complete a task",                    cely:"500–5,000", Icon:CheckCircle },
  { action:"Refer a verified user",              cely:"1,000",     Icon:Users       },
  { action:"Complete first full cycle",          cely:"2,000",     Icon:Trophy      },
];

const ROLES = [
  { name:"Newcomer",    mult:"×1.00", color:"#888",    months:"Day 1",     desc:"Basic wallet access, read-only chat" },
  { name:"Contributor", mult:"×1.05", color:"#1A8FBF", months:"3 months",  desc:"Full chat, gift visibility, task unlock" },
  { name:"Reliable",    mult:"×1.10", color:"#22C55E", months:"6 months",  desc:"Reputation badge, $CELY bonus allocation" },
  { name:"Champion",    mult:"×1.20", color:"#D4A820", months:"12 months", desc:"Featured profile, cross-tier gifting" },
  { name:"odogwu",      mult:"×1.40", color:"#8B5CF6", months:"24 months", desc:"Moderator, governance ×2 vote weight" },
];

const ROADMAP = [
  { q:"Q2 2025",    label:"Legal & Seed",  items:["Dual entity incorporation","SAFT round ($1M target)","CBN / SEC advisory","Smart contract development"],          done:true  },
  { q:"Q3 2025",    label:"Foundation",    items:["Wallet & tier system built","Admin ops dashboard","Payment rails (Paystack)","Crypto rails (Bitnob)"],              done:true  },
  { q:"Q4 2025",    label:"Testnet A",     items:["500 founding member closed beta","$CELY ledger live","Community chat opens","Simulated birthday cycles"],           done:false, active:true },
  { q:"Q1–Q2 2026", label:"Testnet B",     items:["Public testnet (5,000 cap)","Early Adopter badge locks","Leaderboard + ambassador programme","Influencer campaign"],done:false },
  { q:"Q2 2026",    label:"TGE",           items:["$CELY minted on Solana","Raydium DEX listing","Yellow Card / Luno listing","Testnet balances convert 1:1"],          done:false },
  { q:"Q3 2026",    label:"Mainnet",       items:["First real birthday payouts (July)","Reputation staking live","Governance module","cNGN & USDT wallet"],             done:false },
];

const GIFT_LABELS = [
  { label:"Low",        range:"₦500 – ₦999",      color:"#888"    },
  { label:"Fair",       range:"₦1,000 – ₦2,499",  color:"#1A8FBF" },
  { label:"Good",       range:"₦2,500 – ₦4,999",  color:"#22C55E" },
  { label:"Impressive", range:"₦5,000 – ₦9,999",  color:"#D4A820" },
  { label:"High",       range:"₦10,000 – ₦24,999", color:"#F97316" },
  { label:"Expensive",  range:"₦25,000+",          color:"#8B5CF6" },
];

const FAQS = [
  { q:"What is Celeray?",                                     a:"Celeray is Nigeria's community birthday rewards platform. Members contribute for each other's birthdays throughout the year, then receive a pooled payout — augmented by reputation and voluntary gifts — on their own birthday." },
  { q:"What is $CELY?",                                       a:"$CELY is Celeray's native utility token on the Solana blockchain. It is earned through platform participation during the testnet — not purchased. It powers reputation staking, voluntary gifting, governance voting, and premium subscription discounts. $CELY is not an investment product." },
  { q:"What is the testnet and how do I earn $CELY?",         a:"The testnet is a 6-month simulation of the full platform using mock contributions. Every verified action — joining, contributing, gifting, chatting, completing tasks, and referring friends — earns you $CELY. These convert to real $CELY at TGE at a 1:1 ratio with a 12-month vesting schedule." },
  { q:"What is the Early Adopter badge?",                     a:"The first 5,000 verified users receive a permanent, non-transferable Early Adopter badge. This badge gives a 1.5× multiplier on all $CELY earned during the testnet — permanently boosting your token allocation at TGE." },
  { q:"How is my birthday payout calculated?",                a:"Payout = (Base Pool Share × Reputation Multiplier) + Voluntary Boost Contributions + Pre-saved Escrow Gifts. Your reputation multiplier is determined by your Role (Newcomer to Legend) and your Account Health and Engagement scores." },
  { q:"What happens if someone in my community misses a contribution?", a:"A 4% reserve is withheld from every contribution into a sub-community buffer. This fund automatically covers shortfalls caused by defaults, ensuring your birthday payout is protected even if a member misses a payment." },
  { q:"Is this regulated?",                                   a:"Yes. Celeray operates under a dual-entity structure: an offshore token entity (UAE or BVI) for $CELY and a Nigerian-registered operating company (CAC) for the product. We are engaged with CBN-licensed fintech counsel, the Nigerian SEC for digital asset compliance, and the NDPC for NDPR data protection certification." },
  { q:"What wallets does Celeray support?",                   a:"The in-app wallet supports NGN (naira), USDT (TRC-20 and BEP-20), USDC, cNGN (Nigerian naira stablecoin), and $CELY. Users can fund via bank transfer, card, USSD, or crypto deposit." },
];

type TickerItem = { Icon: React.ElementType; text: string };
const TICKER_ITEMS: TickerItem[] = [
  { Icon: Coins,       text: "1B $CELY Total Supply"          },
  { Icon: Star,        text: "5,000 Early Adopter Cap"         },
  { Icon: Cake,        text: "First Payouts: July 2026"        },
  { Icon: Lock,        text: "Token Audit: Halborn / OtterSec" },
  { Icon: Globe,       text: "Built for Nigeria"               },
  { Icon: CreditCard,  text: "NGN · USDT · USDC · cNGN"       },
  { Icon: Zap,         text: "Powered by Solana"               },
  { Icon: BarChart3,   text: "30% Community Token Allocation"  },
  { Icon: Handshake,   text: "SAFT Round: $1M Target"          },
  { Icon: Trophy,      text: "6-Month Testnet Campaign"        },
];

const TOKEN_DIST = [
  { label:"Community & Testnet", pct:30, color:"#D4A820" },
  { label:"Private Investors",   pct:20, color:"#1A8FBF" },
  { label:"Team & Founders",     pct:15, color:"#8B5CF6" },
  { label:"Ecosystem",           pct:15, color:"#22C55E" },
  { label:"Treasury / DAO",      pct:15, color:"#F97316" },
  { label:"Liquidity",           pct:5,  color:"#EF4444" },
];

/* ── FAQ ITEM ─────────────────────────────────── */
function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="glass"
      style={{ marginBottom:8, padding:"20px 24px", cursor:"pointer", transition:"all 0.2s",
               borderColor: open ? "rgba(212,168,32,0.3)" : undefined }}
      onClick={() => setOpen(!open)}
    >
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:16 }}>
        <span style={{ fontWeight:600, fontSize:15, color:"white" }}>{q}</span>
        <span style={{
          color:"#D4A820", fontSize:20, flexShrink:0,
          transform: open ? "rotate(45deg)" : "none", transition:"transform 0.2s",
          display:"inline-flex", alignItems:"center",
        }}>+</span>
      </div>
      {open && (
        <p style={{ marginTop:12, color:"rgba(255,255,255,0.6)", fontSize:14, lineHeight:1.7 }}>{a}</p>
      )}
    </div>
  );
}

/* ── MAIN PAGE ────────────────────────────────── */
export default function LandingPage() {
  const router = useRouter();

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) {
      router.replace("/splash");
    }
  }, []);

  return (
    <main style={{ background:"#050D18", minHeight:"100vh", overflowX:"hidden" }}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
      `}</style>

      {/* ══ NAV ══ */}
      <nav className="nav-blur">
        <div className="container" style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 24px", maxWidth:1100, margin:"0 auto" }}>
          <div>
            <div className="display" style={{ fontSize:22, color:"white" }}>
              Celer<span className="gold-text">ay</span>
            </div>
            <div style={{ fontSize:10, color:"rgba(255,255,255,0.4)", letterSpacing:"0.1em", textTransform:"uppercase", marginTop:1 }}>
              Celebrate Everyone. Earn on Yours.
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <div className="tag" style={{ marginRight:8, display:"flex", alignItems:"center", gap:6 }}>
              <span style={{ width:7, height:7, borderRadius:"50%", background:"#22C55E", display:"inline-block" }} />
              Testnet Live
            </div>
            <Link href="/login"  className="btn-outline" style={{ padding:"10px 20px", fontSize:14 }}>Log in</Link>
            <Link href="/signup" className="btn-gold"    style={{ padding:"10px 20px", fontSize:14, display:"flex", alignItems:"center", gap:6 }}>
              Join Testnet <Arrow />
            </Link>
          </div>
        </div>
      </nav>

      {/* ══ HERO ══ */}
      <section
        className="grid-bg"
        style={{ position:"relative", paddingTop:160, paddingBottom:120, paddingLeft:24, paddingRight:24, overflow:"hidden" }}
      >
        <div className="orb float"       style={{ width:500, height:500, background:"rgba(212,168,32,0.07)", top:-100, right:-150 }} />
        <div className="orb float-delay" style={{ width:400, height:400, background:"rgba(26,143,191,0.07)", bottom:-80, left:-100 }} />

        <div className="container" style={{ position:"relative", zIndex:2, textAlign:"center" }}>

          {/* Live badges */}
          <div style={{ display:"inline-flex", alignItems:"center", gap:10, marginBottom:28 }}>
            <div className="tag" style={{ display:"flex", alignItems:"center", gap:7 }}>
              <div className="pulse-gold" style={{ width:8, height:8, borderRadius:"50%", background:"#D4A820" }} />
              Testnet Live — Earn $CELY Now
            </div>
            <div className="tag" style={{ background:"rgba(26,143,191,0.12)", borderColor:"rgba(26,143,191,0.25)", color:"#60C4E8", display:"flex", alignItems:"center", gap:6 }}>
              <Zap size={13} strokeWidth={2.5} />
              Powered by Solana
            </div>
          </div>

          {/* Headline */}
          <h1 className="display" style={{ fontSize:"clamp(42px,7vw,84px)", color:"white", maxWidth:900, margin:"0 auto 24px" }}>
            Nigeria's birthday<br />
            <span className="gold-text">rewards revolution.</span>
          </h1>

          <p style={{ fontSize:"clamp(16px,2vw,20px)", color:"rgba(255,255,255,0.55)", maxWidth:600, margin:"0 auto 16px", lineHeight:1.7, fontFamily:"DM Sans" }}>
            Contribute for your community's birthdays all year. Earn roles, accumulate $CELY, and receive a meaningful payout — boosted by your reputation — on your own birthday.
          </p>
          <p style={{ fontSize:14, color:"rgba(255,255,255,0.35)", marginBottom:44, fontFamily:"DM Sans" }}>
            Built on the cultural tradition of <em>ajo</em>. Powered by Web3.
          </p>

          <div style={{ display:"flex", gap:12, justifyContent:"center", flexWrap:"wrap", marginBottom:60 }}>
            <Link href="/signup" className="btn-gold" style={{ fontSize:16, padding:"16px 32px", display:"flex", alignItems:"center", gap:8 }}>
              Join the Testnet <Arrow />
            </Link>
            <a href="#how-it-works" className="btn-outline" style={{ fontSize:16, padding:"16px 32px" }}>
              How it works
            </a>
          </div>

          {/* Hero stat cards */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(180px, 1fr))", gap:12, maxWidth:820, margin:"0 auto" }}>
            {[
              { Icon:Coins,    val:"1,000,000,000", label:"$CELY Total Supply",   sub:"Fixed — no further minting",  color:"#D4A820" },
              { Icon:Users,    val:"5,000",          label:"Early Adopter Cap",    sub:"1.5× earning multiplier",     color:"#1A8FBF" },
              { Icon:Calendar, val:"6 Months",        label:"Testnet Duration",    sub:"Q4 2025 → Q2 2026",           color:"#22C55E" },
              { Icon:Cake,     val:"July 2026",       label:"First Live Payouts",  sub:"Q3 activation strategy",      color:"#8B5CF6" },
            ].map(s => (
              <div key={s.label} className="glass glass-hover" style={{ padding:"20px 18px", textAlign:"left" }}>
                <div style={{ marginBottom:10 }}>
                  <IC icon={s.Icon} size={22} color={s.color} />
                </div>
                <div className="display" style={{ fontSize:20, color:"white", marginBottom:2 }}>{s.val}</div>
                <div style={{ fontSize:12, color:"#D4A820", fontWeight:700, marginBottom:4, textTransform:"uppercase", letterSpacing:"0.05em" }}>{s.label}</div>
                <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)" }}>{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ TICKER ══ */}
      <div className="ticker-wrap" style={{ background:"rgba(212,168,32,0.07)", borderTop:"1px solid rgba(212,168,32,0.12)", borderBottom:"1px solid rgba(212,168,32,0.12)", padding:"13px 0", overflow:"hidden", whiteSpace:"nowrap" }}>
        <div className="ticker-inner" style={{ display:"inline-flex", gap:48, alignItems:"center" }}>
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, i) => (
            <span key={i} style={{ color:"#D4A820", fontSize:13, fontWeight:600, letterSpacing:"0.05em", display:"inline-flex", alignItems:"center", gap:7 }}>
              <item.Icon size={14} strokeWidth={2} />
              {item.text}
            </span>
          ))}
        </div>
      </div>

      {/* ══ HOW IT WORKS ══ */}
      <section id="how-it-works" className="section content-section">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16 }}>The model</div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              How <span className="gold-text">Celeray</span> works
            </h2>
            <p style={{ color:"rgba(255,255,255,0.5)", fontSize:16, maxWidth:500, margin:"0 auto", lineHeight:1.7 }}>
              The two-layer contribution model that guarantees your birthday payout while keeping giving fully voluntary.
            </p>
          </div>

          {/* Formula */}
          <div className="glass-gold" style={{ padding:"28px 32px", marginBottom:48, textAlign:"center" }}>
            <div style={{ fontSize:12, color:"rgba(212,168,32,0.7)", letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:12, fontWeight:700 }}>Birthday Payout Formula</div>
            <div className="display" style={{ fontSize:"clamp(14px,2.5vw,22px)", color:"#F0C93A", lineHeight:1.6 }}>
              Payout = (Base Pool Share × Reputation Multiplier)<br/>
              + Voluntary Boost + Escrow Gifts
            </div>
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(280px, 1fr))", gap:20 }}>
            {[
              {
                n:"01", title:"Verify & choose your tier",
                body:"Sign up with BVN, government ID, and verified date of birth. Choose your contribution tier — Starter, Standard, Premium, or Elite — and get placed in a sub-community of 25–30 members.",
                detail:"Sub-communities are capped at 30 to keep monthly costs predictable (~7–8 birthdays per quarter).",
                Icon: ShieldCheck, iconColor:"#22C55E",
              },
              {
                n:"02", title:"Two-layer contribution",
                body:"Layer 1 (mandatory): Your minimum quarterly base contribution funds the guaranteed pool. Layer 2 (optional): Voluntarily gift any amount to any birthday, at any time, to any amount label — Low to Expensive.",
                detail:"The mandatory layer guarantees every member's payout. The voluntary layer is where reputation and culture live.",
                Icon: Banknote, iconColor:"#D4A820",
              },
              {
                n:"03", title:"Build reputation all year",
                body:"Every on-time contribution, quality chat message, completed task, and voluntary gift earns you Engagement Score, Account Health Score, and $CELY. Your scores determine your role — and your role determines your payout multiplier.",
                detail:"ODOGWU earn 1.4× their base payout. Active members consistently earn more than they contributed.",
                Icon: TrendingUp, iconColor:"#1A8FBF",
              },
              {
                n:"04", title:"Earn your birthday reward",
                body:"On your birthday, the platform pools contributions from your community, applies your reputation multiplier, adds your escrow gifts and voluntary boosts, and pays out to your wallet within 3 business days.",
                detail:"You see who gifted you, at what label, and can one-tap automate a return contribution for their birthday.",
                Icon: Cake, iconColor:"#8B5CF6",
              },
            ].map(s => (
              <div key={s.n} className="glass glass-hover" style={{ padding:"28px 24px" }}>
                <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:16 }}>
                  <div className="display" style={{ fontSize:36, color:"rgba(212,168,32,0.25)", lineHeight:1 }}>{s.n}</div>
                  <IC icon={s.Icon} size={28} color={s.iconColor} />
                </div>
                <div className="display" style={{ fontSize:18, color:"white", marginBottom:10 }}>{s.title}</div>
                <p style={{ color:"rgba(255,255,255,0.55)", fontSize:14, lineHeight:1.7, marginBottom:12 }}>{s.body}</p>
                <p style={{ color:"rgba(212,168,32,0.6)", fontSize:12, lineHeight:1.6, padding:"10px 14px", background:"rgba(212,168,32,0.06)", borderRadius:8, borderLeft:"2px solid rgba(212,168,32,0.3)" }}>
                  {s.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ TIERS ══ */}
      <section id="tiers" className="section content-section">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16 }}>Contribution tiers</div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              Choose your <span className="gold-text">level</span>
            </h2>
            <p style={{ color:"rgba(255,255,255,0.5)", fontSize:16, maxWidth:480, margin:"0 auto", lineHeight:1.7 }}>
              Your tier determines your sub-community, your quarterly commitment, and your expected birthday payout range.
            </p>
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(240px, 1fr))", gap:16, marginBottom:40 }}>
            {TIERS.map(t => (
              <div
                key={t.name}
                className="glass glass-hover"
                style={{ padding:"28px 24px", position:"relative",
                         borderColor: t.popular ? "rgba(212,168,32,0.3)" : undefined,
                         background:  t.popular ? "rgba(212,168,32,0.06)" : undefined }}
              >
                {t.popular && (
                  <div style={{ position:"absolute", top:-10, left:"50%", transform:"translateX(-50%)",
                    background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18",
                    fontSize:10, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase",
                    padding:"4px 14px", borderRadius:99 }}>
                    Most Popular
                  </div>
                )}
                <div style={{ marginBottom:14 }}>
                  <IC icon={t.Icon} size={32} color={t.color} />
                </div>
                <div className="display" style={{ fontSize:22, color:t.color, marginBottom:4 }}>{t.name}</div>
                <div style={{ fontSize:15, color:"rgba(255,255,255,0.8)", fontWeight:600, marginBottom:4 }}>{t.range}</div>
                <div style={{ fontSize:12, color:"rgba(255,255,255,0.35)", marginBottom:20 }}>per birthday contributed</div>
                <div style={{ height:1, background:"rgba(255,255,255,0.06)", marginBottom:20 }} />
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {[
                    { label:"Min quarterly", val:t.qtr.split(" ")[0] },
                    { label:"Avg monthly",   val:t.monthly },
                    { label:"Sub-community", val:"25–30 members" },
                    { label:"Reserve fund",  val:"4% withheld", green:true },
                  ].map(r => (
                    <div key={r.label} style={{ display:"flex", justifyContent:"space-between", fontSize:13 }}>
                      <span style={{ color:"rgba(255,255,255,0.45)" }}>{r.label}</span>
                      <span style={{ color: r.green ? "#22C55E" : "white", fontWeight:600 }}>{r.val}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Gift labels */}
          <div className="glass" style={{ padding:"24px 28px" }}>
            <div style={{ fontSize:13, color:"rgba(255,255,255,0.5)", fontWeight:600, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:16 }}>
              Voluntary Gift Amount Labels
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(140px, 1fr))", gap:10 }}>
              {GIFT_LABELS.map(g => (
                <div key={g.label} style={{ padding:"10px 14px", background:"rgba(255,255,255,0.03)", borderRadius:10, border:`1px solid ${g.color}22` }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:3 }}>
                    <Gift size={12} color={g.color} strokeWidth={2} />
                    <span style={{ fontSize:13, fontWeight:700, color:g.color }}>{g.label}</span>
                  </div>
                  <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)" }}>{g.range}</div>
                </div>
              ))}
            </div>
            <p style={{ marginTop:14, fontSize:12, color:"rgba(255,255,255,0.3)", lineHeight:1.6 }}>
              Gift labels are used in tasks and achievements. "Gift 5 people at Impressive level" counts toward your Contributor → Reliable upgrade and earns $CELY task rewards.
            </p>
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ $CELY TOKEN ══ */}
      <section id="token" className="section content-section">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16 }}>$CELY Token</div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              Real utility.<br /><span className="gold-text">Real demand.</span>
            </h2>
            <p style={{ color:"rgba(255,255,255,0.5)", fontSize:16, maxWidth:520, margin:"0 auto", lineHeight:1.7 }}>
              $CELY is not a fundraising instrument dressed as a utility token. Every use case below is functional inside the product from day one of mainnet.
            </p>
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(300px, 1fr))", gap:20, marginBottom:48 }}>
            {[
              { Icon:Building2,     iconColor:"#1A8FBF", title:"Reputation Staking",  body:"Stake $CELY to increase your birthday payout multiplier. More tokens held longer = higher multiplier. Creates sustained lock-up demand from within the product." },
              { Icon:Gift,          iconColor:"#D4A820", title:"Voluntary Gifting",    body:"Send birthday gifts denominated in $CELY instead of NGN. 2% of all $CELY gifted is permanently burned — deflationary pressure with every transaction." },
              { Icon:Vote,          iconColor:"#8B5CF6", title:"DAO Governance",       body:"$CELY holders vote on platform proposals — tier structures, rule changes, brand sponsorships. ODOGWU receive ×2 vote weight. Governance is binding." },
              { Icon:Star,          iconColor:"#F97316", title:"Pro Subscription",     body:"Pay for Celeray Pro in $CELY at a 20% discount vs. NGN price. 50% of subscription $CELY is burned; 50% returns to DAO treasury." },
              { Icon:Users,         iconColor:"#22C55E", title:"Community Creation",   body:"Stake $CELY to create a user-generated sub-community. Staked tokens burn on dissolution — deflationary mechanic tied to platform health." },
              { Icon:BarChart3,     iconColor:"#EF4444", title:"Testnet Allocation",   body:"30% of total supply (300M $CELY) is reserved entirely for community and testnet rewards. The people who build the culture own the most of it." },
            ].map(u => (
              <div key={u.title} className="glass glass-hover" style={{ padding:"24px" }}>
                <div style={{ marginBottom:14 }}>
                  <IC icon={u.Icon} size={28} color={u.iconColor} />
                </div>
                <div className="display" style={{ fontSize:17, color:"white", marginBottom:8 }}>{u.title}</div>
                <p style={{ color:"rgba(255,255,255,0.5)", fontSize:14, lineHeight:1.7 }}>{u.body}</p>
              </div>
            ))}
          </div>

          {/* Token specs + distribution */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(300px, 1fr))", gap:20 }}>
            <div className="glass" style={{ padding:"28px" }}>
              <div style={{ fontSize:14, fontWeight:700, color:"#D4A820", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:20 }}>Token Specifications</div>
              {[
                ["Ticker",          "$CELY"],
                ["Total Supply",    "1,000,000,000 (fixed)"],
                ["Blockchain",      "Solana (SPL Token)"],
                ["TGE Target Price","$0.005 – $0.010 USD"],
                ["TGE Market Cap",  "$5M – $10M USD (FDV)"],
                ["DEX Listing",     "Raydium (Solana)"],
                ["CEX Target",      "Yellow Card, Luno"],
                ["Security Audit",  "Halborn / OtterSec"],
              ].map(([k, v]) => (
                <div key={k} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", fontSize:13 }}>
                  <span style={{ color:"rgba(255,255,255,0.45)" }}>{k}</span>
                  <span style={{ color:"white", fontWeight:600 }}>{v}</span>
                </div>
              ))}
            </div>

            <div className="glass" style={{ padding:"28px" }}>
              <div style={{ fontSize:14, fontWeight:700, color:"#D4A820", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:20 }}>Token Distribution</div>
              {TOKEN_DIST.map(d => (
                <div key={d.label} style={{ marginBottom:16 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <Pip color={d.color} />
                      <span style={{ fontSize:13, color:"rgba(255,255,255,0.7)" }}>{d.label}</span>
                    </div>
                    <span style={{ fontSize:13, fontWeight:700, color:d.color }}>{d.pct}%</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width:`${d.pct * (100/30)}%`, background:`linear-gradient(90deg,${d.color}88,${d.color})` }} />
                  </div>
                </div>
              ))}
              <p style={{ marginTop:16, fontSize:11, color:"rgba(255,255,255,0.25)", lineHeight:1.6 }}>
                All allocations subject to vesting. Team: 12-month cliff, 36-month vest. Investors: 6-month cliff, 18-month vest. Community: 12-month linear vest from TGE.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ TESTNET CAMPAIGN ══ */}
      <section id="testnet" className="section content-section" style={{ background:"rgba(212,168,32,0.03)" }}>
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16, display:"inline-flex", alignItems:"center", gap:6 }}>
              <FlaskConical size={13} strokeWidth={2} />
              Testnet Campaign
            </div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              Earn $CELY.<br /><span className="gold-text">Before the world does.</span>
            </h2>
            <p style={{ color:"rgba(255,255,255,0.5)", fontSize:16, maxWidth:540, margin:"0 auto", lineHeight:1.7 }}>
              The testnet is a 6-month full simulation of Celeray with mock contributions. Every verified action earns real $CELY that converts 1:1 at TGE. The Early Adopter badge is permanent — and limited to 5,000 users.
            </p>
          </div>

          {/* Early adopter callout */}
          <div className="glass-gold" style={{ padding:"32px", marginBottom:40, display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(200px, 1fr))", gap:24, alignItems:"center" }}>
            <div>
              <div className="display" style={{ fontSize:42, color:"#F0C93A" }}>×1.5</div>
              <div style={{ fontWeight:700, color:"white", fontSize:16 }}>Early Adopter Multiplier</div>
              <p style={{ color:"rgba(255,255,255,0.5)", fontSize:13, marginTop:6, lineHeight:1.6 }}>
                The first 5,000 verified users receive a permanent, non-transferable Early Adopter badge. Every $CELY you earn during testnet is multiplied by 1.5 — permanently.
              </p>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              {[
                { label:"Early Adopter Cap", val:"5,000 users",       color:"#D4A820" },
                { label:"Multiplier",         val:"1.5× all earnings", color:"#D4A820" },
                { label:"Founding Members",   val:"First 500",         color:"#22C55E" },
                { label:"Founding Bonus",     val:"+2,000 $CELY",      color:"#22C55E" },
              ].map(s => (
                <div key={s.label} style={{ padding:"14px", background:"rgba(0,0,0,0.2)", borderRadius:10 }}>
                  <div style={{ fontSize:14, fontWeight:700, color:s.color }}>{s.val}</div>
                  <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginTop:2 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Earn actions table */}
          <div className="glass" style={{ padding:"28px", marginBottom:24 }}>
            <div style={{ fontSize:14, fontWeight:700, color:"#D4A820", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:20 }}>
              How to Earn $CELY on Testnet
            </div>
            <div style={{ display:"grid", gap:2 }}>
              {EARN_ACTIONS.map((e, i) => (
                <div
                  key={i}
                  style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 16px",
                    background: i%2===0 ? "rgba(255,255,255,0.02)" : "transparent", borderRadius:10, gap:12 }}
                >
                  <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                    <IC icon={e.Icon} size={18} color="#D4A820" />
                    <span style={{ fontSize:14, color:"rgba(255,255,255,0.75)" }}>{e.action}</span>
                  </div>
                  <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, color:"#F0C93A", fontSize:15, whiteSpace:"nowrap" }}>
                    +{e.cely} <span style={{ fontSize:11, color:"rgba(212,168,32,0.6)" }}>$CELY</span>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop:16, padding:"12px 16px", background:"rgba(212,168,32,0.07)", borderRadius:10, fontSize:12, color:"rgba(255,255,255,0.4)", lineHeight:1.7 }}>
              All $CELY balances convert to real on-chain tokens at TGE (Q2 2026) at 1:1 ratio, subject to 12-month linear vesting. Early Adopter ×1.5 multiplier is applied retroactively to all earnings.
            </div>
          </div>

          <div style={{ textAlign:"center" }}>
            <Link href="/signup" className="btn-gold" style={{ fontSize:16, padding:"16px 36px", display:"inline-flex", alignItems:"center", gap:8 }}>
              Join the Testnet — Earn $CELY <Arrow />
            </Link>
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ ROLES ══ */}
      <section id="roles" className="section content-section">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16 }}>Roles & Reputation</div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              Your role.<br /><span className="gold-text">Your multiplier.</span>
            </h2>
            <p style={{ color:"rgba(255,255,255,0.5)", fontSize:16, maxWidth:500, margin:"0 auto", lineHeight:1.7 }}>
              Progress through five roles by staying consistent, engaging genuinely, and completing tasks. Each role directly increases your birthday payout.
            </p>
          </div>

          <div style={{ display:"grid", gap:12 }}>
            {ROLES.map((r) => (
              <div key={r.name} className="glass glass-hover" style={{ padding:"22px 28px", display:"grid", gridTemplateColumns:"160px 1fr auto", gap:20, alignItems:"center" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ width:10, height:10, borderRadius:"50%", background:r.color, boxShadow:`0 0 10px ${r.color}88`, flexShrink:0 }} />
                  <div className="display" style={{ fontSize:17, color:r.color }}>{r.name}</div>
                </div>
                <div>
                  <div style={{ fontSize:13, color:"rgba(255,255,255,0.55)", marginBottom:2 }}>{r.desc}</div>
                  <div style={{ fontSize:12, color:"rgba(255,255,255,0.3)" }}>Unlocks after {r.months} of consistent activity</div>
                </div>
                <div style={{ textAlign:"right", flexShrink:0 }}>
                  <div className="display" style={{ fontSize:22, color:r.color }}>{r.mult}</div>
                  <div style={{ fontSize:10, color:"rgba(255,255,255,0.3)", textTransform:"uppercase", letterSpacing:"0.08em" }}>multiplier</div>
                </div>
              </div>
            ))}
          </div>

          {/* Scores */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(280px, 1fr))", gap:16, marginTop:24 }}>
            {[
              {
                title:"Account Health Score", color:"#22C55E",
                items:[
                  { label:"Payment consistency",  pts:40 },
                  { label:"Wallet adequacy",       pts:25 },
                  { label:"Identity completeness", pts:20 },
                  { label:"Account tenure",        pts:15 },
                ],
              },
              {
                title:"Engagement Score", color:"#1A8FBF",
                items:[
                  { label:"Quality chat messages", pts:30 },
                  { label:"Tasks completed",        pts:25 },
                  { label:"Voluntary gifts sent",   pts:25 },
                  { label:"Birthday page activity", pts:20 },
                ],
              },
            ].map(s => (
              <div key={s.title} className="glass" style={{ padding:"24px" }}>
                <div style={{ fontSize:14, fontWeight:700, color:s.color, textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:16 }}>{s.title}</div>
                {s.items.map(it => (
                  <div key={it.label} style={{ marginBottom:12 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:6 }}>
                      <span style={{ color:"rgba(255,255,255,0.55)" }}>{it.label}</span>
                      <span style={{ color:"white", fontWeight:700 }}>{it.pts} pts</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width:`${it.pts}%`, background:`linear-gradient(90deg,${s.color}88,${s.color})` }} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="glass-gold" style={{ marginTop:16, padding:"16px 24px" }}>
            <p style={{ fontSize:13, color:"rgba(255,255,255,0.6)", lineHeight:1.7 }}>
              <span style={{ color:"#F0C93A", fontWeight:700 }}>Score floor guarantee:</span> Every user with an Account Health Score above 70 is guaranteed a minimum birthday payout equal to their tier's base quarterly total × 0.85 — regardless of engagement.
            </p>
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ WALLET ══ */}
      <section className="section">
        <div className="container">
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(320px, 1fr))", gap:40, alignItems:"center" }}>
            <div>
              <div className="tag" style={{ marginBottom:16 }}>In-App Wallet</div>
              <h2 className="display" style={{ fontSize:"clamp(28px,4vw,44px)", color:"white", marginBottom:16 }}>
                Your money.<br /><span className="gold-text">Your currencies.</span>
              </h2>
              <p style={{ color:"rgba(255,255,255,0.5)", fontSize:15, lineHeight:1.8, marginBottom:24 }}>
                The Celeray wallet isn't just a balance. It's a full financial command centre — supporting naira and major stablecoins, with automated contribution rules, preset withdrawals, and proactive low-balance alerts.
              </p>
              <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                {[
                  { Icon:Globe,      color:"#22C55E", label:"NGN (Nigerian Naira)"            },
                  { Icon:Wallet,     color:"#26A17B", label:"USDT — TRC-20 & BEP-20"          },
                  { Icon:Coins,      color:"#2775CA", label:"USDC"                            },
                  { Icon:Banknote,   color:"#F0A500", label:"cNGN (Nigerian Naira Stablecoin)" },
                  { Icon:Coins,      color:"#D4A820", label:"$CELY (Celeray Token)"           },
                ].map(c => (
                  <div key={c.label} style={{ display:"flex", alignItems:"center", gap:10, fontSize:14, color:"rgba(255,255,255,0.7)" }}>
                    <IC icon={c.Icon} size={18} color={c.color} />
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass" style={{ padding:"28px" }}>
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.4)", marginBottom:16, textTransform:"uppercase", letterSpacing:"0.08em" }}>
                Wallet Features
              </div>
              {[
                { Icon:Calendar,       color:"#D4A820", f:"Monthly spend projection",  d:"See your exact projected spend before each month begins" },
                { Icon:Zap,            color:"#F97316", f:"Auto-debit contributions",  d:"Set and forget — contributions process automatically" },
                { Icon:Bell,           color:"#EF4444", f:"Low balance alerts",        d:"Custom threshold notifications via push, SMS, email" },
                { Icon:Gift,           color:"#8B5CF6", f:"Preset birthday gifts",     d:"Schedule gifts to saved contacts for future birthdays" },
                { Icon:Building2,      color:"#1A8FBF", f:"Preset withdrawals",        d:"Auto-transfer your birthday payout to your bank account" },
                { Icon:BarChart3,      color:"#22C55E", f:"Full transaction history",  d:"Every naira and $CELY movement, timestamped and auditable" },
                { Icon:ArrowLeftRight, color:"#D4A820", f:"Crypto on/off ramp",        d:"Fund via card, bank transfer, USSD, or crypto deposit" },
                { Icon:Lock,           color:"#1A8FBF", f:"Escrow gifting",            d:"Gifts sent early are held securely until the birthday fires" },
              ].map(w => (
                <div key={w.f} style={{ display:"flex", gap:12, padding:"12px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ flexShrink:0, marginTop:1 }}>
                    <IC icon={w.Icon} size={18} color={w.color} />
                  </div>
                  <div>
                    <div style={{ fontSize:13, fontWeight:600, color:"white", marginBottom:2 }}>{w.f}</div>
                    <div style={{ fontSize:12, color:"rgba(255,255,255,0.35)" }}>{w.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ ROADMAP ══ */}
      <section id="roadmap" className="section">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:64 }}>
            <div className="tag" style={{ marginBottom:16 }}>Roadmap</div>
            <h2 className="display" style={{ fontSize:"clamp(32px,5vw,52px)", color:"white", marginBottom:16 }}>
              The path to <span className="gold-text">July 2026.</span>
            </h2>
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(280px, 1fr))", gap:16 }}>
            {ROADMAP.map((r) => (
              <div
                key={r.q}
                className="glass"
                style={{
                  padding:"24px",
                  borderColor: r.active ? "rgba(212,168,32,0.4)" : r.done ? "rgba(34,197,94,0.2)" : undefined,
                  background:  r.active ? "rgba(212,168,32,0.05)" : r.done ? "rgba(34,197,94,0.03)" : undefined,
                  opacity: !r.done && !r.active ? 0.7 : 1,
                }}
              >
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
                  <div style={{ fontSize:12, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.1em",
                    color: r.active ? "#D4A820" : r.done ? "#22C55E" : "rgba(255,255,255,0.4)" }}>
                    {r.q}
                  </div>
                  <div style={{ fontSize:11, padding:"3px 10px", borderRadius:99, fontWeight:700,
                    background: r.active ? "rgba(212,168,32,0.15)" : r.done ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.05)",
                    color:      r.active ? "#D4A820" : r.done ? "#22C55E" : "rgba(255,255,255,0.3)",
                    display:"flex", alignItems:"center", gap:5 }}>
                    {r.active ? (
                      <><span style={{ width:6, height:6, borderRadius:"50%", background:"#D4A820", display:"inline-block" }} /> In Progress</>
                    ) : r.done ? (
                      <><CheckCircle size={11} strokeWidth={2.5} /> Done</>
                    ) : "Upcoming"}
                  </div>
                </div>
                <div className="display" style={{ fontSize:17, color:"white", marginBottom:14 }}>{r.label}</div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {r.items.map(item => (
                    <div key={item} style={{ display:"flex", alignItems:"flex-start", gap:8, fontSize:13, color:"rgba(255,255,255,0.55)" }}>
                      <span style={{ flexShrink:0, marginTop:1 }}>
                        {r.done
                          ? <CheckCircle size={13} color="#22C55E" strokeWidth={2.5} />
                          : <span style={{ display:"inline-block", width:13, height:13, borderRadius:"50%", border:`1.5px solid ${r.active ? "#D4A820" : "rgba(255,255,255,0.2)"}` }} />}
                      </span>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ TRUST & REGULATION ══ */}
      <section className="section-sm">
        <div className="container">
          <div style={{ textAlign:"center", marginBottom:40 }}>
            <div className="tag" style={{ marginBottom:16 }}>Compliance & Trust</div>
            <h2 className="display" style={{ fontSize:"clamp(26px,4vw,40px)", color:"white", marginBottom:12 }}>
              Built to last. <span className="gold-text">Regulated to scale.</span>
            </h2>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(220px, 1fr))", gap:16 }}>
            {[
              { Icon:Landmark,    iconColor:"#D4A820", title:"Dual Entity Structure",  body:"Offshore token entity (UAE/BVI) + Nigerian CAC-registered operating company. Standard structure for legitimate Web3 products." },
              { Icon:Lock,        iconColor:"#1A8FBF", title:"CBN-Adjacent Licensing", body:"Operations run under PSSP licence via Paystack. MFB or PSB licence applications filed at scale." },
              { Icon:Scale,       iconColor:"#22C55E", title:"Nigerian SEC Compliance", body:"$CELY classified and registered as a utility token under Nigeria's 2024 Digital Assets Rules before any public offering." },
              { Icon:Shield,      iconColor:"#8B5CF6", title:"NDPR Certified",          body:"Data protection certification with the Nigeria Data Protection Commission (NDPC) before launch. DPO appointed within 6 months." },
              { Icon:ScanSearch,  iconColor:"#F97316", title:"Smart Contract Audit",   body:"Full security audit by Halborn or OtterSec before any tokens are minted. Audit report published publicly." },
              { Icon:Briefcase,   iconColor:"#EF4444", title:"AML / KYC Enforced",     body:"BVN verification, one account per identity, enhanced due diligence on transactions above ₦50,000. NFIU reporting on transactions above ₦5M." },
            ].map(t => (
              <div key={t.title} className="glass glass-hover" style={{ padding:"22px" }}>
                <div style={{ marginBottom:12 }}>
                  <IC icon={t.Icon} size={28} color={t.iconColor} />
                </div>
                <div style={{ fontSize:14, fontWeight:700, color:"white", marginBottom:8 }}>{t.title}</div>
                <p style={{ fontSize:12, color:"rgba(255,255,255,0.45)", lineHeight:1.7 }}>{t.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="divider" />

      {/* ══ FAQ ══ */}
      <section id="faq" className="section">
        <div className="container-sm">
          <div style={{ textAlign:"center", marginBottom:52 }}>
            <div className="tag" style={{ marginBottom:16 }}>FAQ</div>
            <h2 className="display" style={{ fontSize:"clamp(28px,4vw,44px)", color:"white" }}>
              Common questions
            </h2>
          </div>
          {FAQS.map((f, i) => <FaqItem key={i} q={f.q} a={f.a} />)}
        </div>
      </section>

      {/* ══ FINAL CTA ══ */}
      <section className="section" style={{ position:"relative", overflow:"hidden" }}>
        <div className="orb" style={{ width:600, height:600, background:"rgba(212,168,32,0.06)", top:"50%", left:"50%", transform:"translate(-50%,-50%)" }} />
        <div style={{ position:"relative", zIndex:2, textAlign:"center" }}>
          <div className="tag" style={{ marginBottom:20 }}>Limited spots remaining</div>
          <h2 className="display" style={{ fontSize:"clamp(36px,7vw,72px)", color:"white", marginBottom:16 }}>
            Your birthday should<br />
            <span className="gold-text">make you money.</span>
          </h2>
          <p style={{ color:"rgba(255,255,255,0.5)", fontSize:17, maxWidth:480, margin:"0 auto 40px", lineHeight:1.7 }}>
            Join the testnet today. Build your reputation. Accumulate $CELY. And when July 2026 arrives — receive the birthday payout you've earned.
          </p>
          <div style={{ display:"flex", gap:12, justifyContent:"center", flexWrap:"wrap" }}>
            <Link href="/signup" className="btn-gold" style={{ fontSize:17, padding:"18px 40px", display:"inline-flex", alignItems:"center", gap:8 }}>
              Join Testnet — It's Free <Arrow />
            </Link>
            <a href="#how-it-works" className="btn-outline" style={{ fontSize:17, padding:"18px 40px" }}>
              Learn more
            </a>
          </div>
          <p style={{ color:"rgba(255,255,255,0.25)", fontSize:12, marginTop:20 }}>
            No real money involved during testnet. $CELY is a utility token, not an investment product.
          </p>
        </div>
      </section>

      {/* ══ FOOTER ══ */}
      <footer style={{ background:"#030B15", borderTop:"1px solid rgba(255,255,255,0.06)", padding:"60px 24px 40px" }}>
        <div className="container">
          <div style={{ display:"grid", gridTemplateColumns:"2fr repeat(3,1fr)", gap:40, marginBottom:48, flexWrap:"wrap" }}>
            <div>
              <div className="display" style={{ fontSize:24, color:"white", marginBottom:6 }}>
                Celer<span className="gold-text">ay</span>
              </div>
              <p style={{ fontSize:13, color:"rgba(255,255,255,0.35)", lineHeight:1.8, maxWidth:260, marginBottom:16 }}>
                Nigeria's community birthday rewards platform. Built on the tradition of ajo. Powered by Solana.
              </p>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                {["NGN","USDT","USDC","cNGN","$CELY"].map(c => (
                  <span key={c} style={{ fontSize:10, fontWeight:700, padding:"3px 10px", borderRadius:99,
                    background:"rgba(212,168,32,0.1)", color:"#D4A820", border:"1px solid rgba(212,168,32,0.2)", letterSpacing:"0.06em" }}>
                    {c}
                  </span>
                ))}
              </div>
            </div>

            {[
              { title:"Product",   links:["How it works","Tiers","$CELY Token","Testnet","Roadmap"] },
              { title:"Community", links:["Discord","Twitter/X","Telegram","Ambassador Programme"] },
              { title:"Company",   links:["About","Whitepaper","Compliance","Privacy Policy","Terms of Service"] },
            ].map(col => (
              <div key={col.title}>
                <div style={{ fontSize:12, fontWeight:700, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:16 }}>
                  {col.title}
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                  {col.links.map(l => (
                    <a
                      key={l} href="#"
                      style={{ fontSize:13, color:"rgba(255,255,255,0.45)", textDecoration:"none", transition:"color 0.2s", display:"flex", alignItems:"center", gap:5 }}
                      onMouseOver={e => { e.currentTarget.style.color="#D4A820"; }}
                      onMouseOut={e =>  { e.currentTarget.style.color="rgba(255,255,255,0.45)"; }}
                    >
                      <ChevronRight size={12} strokeWidth={2} style={{ opacity:0.4 }} />
                      {l}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ height:1, background:"rgba(255,255,255,0.06)", marginBottom:28 }} />

          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:12 }}>
            <div style={{ fontSize:12, color:"rgba(255,255,255,0.25)" }}>
              © 2025 Celeray Technologies Ltd. Registered in Nigeria (CAC). All rights reserved.
            </div>
            <div style={{ fontSize:12, color:"rgba(255,255,255,0.2)" }}>
              $CELY is a utility token. Not an investment product. Not financial advice.
            </div>
          </div>
        </div>
      </footer>

    </main>
  );
}