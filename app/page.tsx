"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type BizKey = "play" | "builds" | "events" | "venues";
type BizStatus = "active" | "enquire" | "coming_soon";

interface BizRow {
  key: BizKey;
  position: number;
  title: string;
  line: string;
  status: BizStatus;
  action_label: string;
}

const DEFAULTS: BizRow[] = [
  {
    key: "play",
    position: 1,
    title: "PLAY",
    line: "Tournaments, player profiles, registrations, live scores and rankings.",
    status: "active",
    action_label: "Enter PLAY",
  },
  {
    key: "builds",
    position: 2,
    title: "BUILDS",
    line: "Sports court construction, design, flooring, lighting and infrastructure.",
    status: "enquire",
    action_label: "Enquire",
  },
  {
    key: "events",
    position: 3,
    title: "EVENTS",
    line: "Tournament planning, leagues, competitions and sports events.",
    status: "enquire",
    action_label: "Enquire",
  },
  {
    key: "venues",
    position: 4,
    title: "VENUES",
    line: "Venue listings, court discovery, bookings and venue partnerships.",
    status: "coming_soon",
    action_label: "Coming soon",
  },
];

const THEME: Record<BizKey, { bg: string; img: string; href: string; dot: string }> = {
  play: { bg: "#1652d8", img: "/brand/pillar-play.jpg", href: "/play", dot: "#1652d8" },
  builds: { bg: "#147244", img: "/brand/pillar-builds.jpg", href: "/builds", dot: "#147244" },
  events: { bg: "#b65b00", img: "/brand/pillar-events.jpg", href: "/events", dot: "#b65b00" },
  venues: { bg: "#6629d4", img: "/brand/pillar-venues.jpg", href: "/venues", dot: "#6629d4" },
};

interface TickerTour {
  code: string;
  name: string;
  status: string;
  fee_paise?: number | null;
  fee_unit?: string | null;
  capacity?: number | null;
}

export default function EcosystemHomePage() {
  const [businesses, setBusinesses] = useState<BizRow[]>(DEFAULTS);
  const [tours, setTours] = useState<TickerTour[]>([]);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [enqBiz, setEnqBiz] = useState<"builds" | "events" | "venues">("builds");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash.startsWith("#/")) {
      window.location.replace(`/play${window.location.hash}`);
      return;
    }
    fetch("/api/site")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.businesses?.length) {
          setBusinesses(d.businesses);
        }
      })
      .catch(() => {});
    fetch("/api/tournaments")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.tournaments?.length) {
          setTours(d.tournaments.filter((t: TickerTour) => t.status === "live" || t.status === "upcoming"));
        }
      })
      .catch(() => {});
  }, []);

  const playBiz = businesses.find((b) => b.key === "play") ?? DEFAULTS[0];
  const subPillars = businesses.filter((b) => b.key !== "play");
  const openEnquiryPillars = subPillars.filter((b) => b.status !== "coming_soon");

  async function submitEnquiry(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setSent(false);
    setBusy(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_key: enqBiz,
          name,
          phone,
          email,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit enquiry");
      setSent(true);
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not submit enquiry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07090d] text-white">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6 space-y-4">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3 py-1">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/brand/flexon-mark-96.png" alt="FLEXON" className="h-8 w-8 rounded-full object-cover" />
            <span className="text-2xl font-black tracking-tight text-white">FLEXON</span>
          </Link>
          <span
            className="bg-[#d9f930] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-black"
            style={{ transform: "skewX(-10deg)" }}
          >
            <span style={{ display: "inline-block", transform: "skewX(10deg)" }}>THE SPORTS ECOSYSTEM</span>
          </span>
        </header>

        {/* Hero FLEXON PLAY card + 3 Pillar cards */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* PLAY HERO CARD */}
          <section className="lg:col-span-6 overflow-hidden rounded-2xl border border-white/10 bg-[#1652d8] flex flex-col">
            <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-[#0e1526]">
              <img
                src={THEME.play.img}
                alt="FLEXON Play"
                className="h-full w-full object-cover object-center"
              />
              <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#d9f930] px-3 py-1 text-xs font-bold text-black shadow">
                <span className="h-2 w-2 rounded-full bg-black" />
                Open now
              </span>
            </div>

            {/* Slanted lime divider + overlapping Enter PLAY button */}
            <div className="relative">
              <div
                className="h-2 w-full bg-[#d9f930]"
                style={{ transform: "rotate(-1.3deg) scaleX(1.04)", transformOrigin: "left center" }}
              />
              <Link
                href="/play"
                className="absolute right-4 -top-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-lg transition hover:bg-[#d9f930]"
              >
                Enter PLAY <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 pt-4 sm:p-6">
              <div>
                <span className="inline-block bg-[#d9f930] px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-black">
                  FLEXON
                </span>
                <h1 className="mt-2 text-6xl sm:text-7xl font-black uppercase leading-none tracking-tight text-white">
                  PLAY
                </h1>
              </div>
              <p className="mt-4 text-sm sm:text-base text-white/95 leading-relaxed">
                {playBiz.line}
              </p>
            </div>
          </section>

          {/* BUILDS, EVENTS, VENUES SPLIT CARDS */}
          <div className="lg:col-span-6 flex flex-col gap-3.5">
            {subPillars.map((biz) => {
              const t = THEME[biz.key];
              const isComingSoon = biz.status === "coming_soon";
              const pillLabel = isComingSoon ? "Coming soon" : "Taking enquiries";
              const ctaLabel = isComingSoon ? "View" : biz.action_label || "Enquire";
              return (
                <article
                  key={biz.key}
                  className="relative overflow-hidden rounded-2xl border border-white/10 min-h-[164px] grid grid-cols-12"
                  style={{ backgroundColor: t.bg }}
                >
                  {/* Left solid colored block */}
                  <div className="col-span-7 p-4 sm:p-5 flex flex-col justify-between z-10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[#d9f930] px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                        FLEXON
                      </span>
                      <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white leading-none">
                        {biz.key.toUpperCase()}
                      </h2>
                    </div>
                    <p className="mt-2.5 text-xs sm:text-sm text-white/95 leading-snug">
                      {biz.line}
                    </p>
                  </div>

                  {/* Right angled photo + status pill + CTA */}
                  <div className="col-span-5 relative overflow-hidden">
                    <div
                      className="absolute inset-y-0 -left-4 w-6 z-20 bg-[#d9f930]"
                      style={{ transform: "skewX(-9deg)" }}
                    />
                    <img
                      src={t.img}
                      alt={biz.title}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/25" />
                    <span className="absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-black shadow">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.dot }} />
                      {pillLabel}
                    </span>
                    <Link
                      href={t.href}
                      className="absolute right-2.5 bottom-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs sm:text-sm font-bold text-black shadow-md transition hover:bg-[#d9f930]"
                    >
                      {ctaLabel} <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Live Ticker */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10141c] px-4 py-2.5 text-xs sm:text-sm">
          <div className={`truncate text-white/90 ${tickerPaused ? "opacity-60" : ""}`}>
            {tours.length > 0 ? (
              <>
                <span className="font-bold text-[#d9f930]">
                  {tours[0].status === "live" ? "LIVE" : "OPEN"}
                </span>{" "}
                · {tours[0].name}
                {tours[0].fee_paise ? ` · ₹${Math.round(tours[0].fee_paise / 100).toLocaleString("en-IN")} ${tours[0].fee_unit || ""}`.trimEnd() : ""}
                {tours[0].capacity ? ` · ${tours[0].capacity} places` : ""}
                {" · "}
                <Link href={`/t/${tours[0].code}`} className="underline hover:text-[#d9f930]">
                  View tournament
                </Link>
              </>
            ) : (
              <>
                <span className="font-bold text-[#d9f930]">PLAY</span> · Live tournaments, draws &amp; court scores ·{" "}
                <Link href="/play#/tournaments" className="underline hover:text-[#d9f930]">
                  Browse on FLEXON Play
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTickerPaused((p) => !p)}
            className="shrink-0 rounded-md border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            {tickerPaused ? "▶ Play" : "|| Pause"}
          </button>
        </div>

        {/* Inline Enquiry Section */}
        <section className="rounded-2xl border border-white/10 bg-[#10141c] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight">Start an enquiry</h2>
            <span className="text-xs text-white/60">Direct to FLEXON team</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {(openEnquiryPillars.length ? openEnquiryPillars : DEFAULTS.slice(1, 3)).map((p) => {
              const active = enqBiz === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setEnqBiz(p.key as "builds" | "events" | "venues")}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                    active ? "bg-[#d9f930] text-black" : "border border-white/20 text-white/80 hover:border-white/40"
                  }`}
                >
                  {p.key}
                </button>
              );
            })}
          </div>

          {err && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200" role="alert">
              {err}
            </p>
          )}
          {sent && (
            <p className="rounded-lg border border-lime-400/40 bg-lime-400/15 px-3 py-2 text-sm text-lime-200" role="status">
              Enquiry received! Our team will contact you shortly.
            </p>
          )}

          <form onSubmit={submitEnquiry} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 outline-none"
              />
              <input
                required
                minLength={7}
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone / WhatsApp"
                className="rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 outline-none"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className="rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 outline-none"
              />
            </div>
            <textarea
              required
              minLength={5}
              maxLength={1500}
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us about your court build or event..."
              className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-500 outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#d9f930] px-6 py-2.5 text-sm font-bold text-black hover:bg-lime-300 disabled:opacity-60"
              >
                {busy ? "Sending..." : "Send enquiry"}
              </button>
              <p className="text-xs text-white/70">
                Flexon uses these details only to answer your enquiry.{" "}
                <Link href="/privacy" className="text-[#d9f930] underline">
                  Privacy
                </Link>
              </p>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
