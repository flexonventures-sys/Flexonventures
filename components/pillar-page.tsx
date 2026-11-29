"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type BizStatus = "active" | "enquire" | "coming_soon";

export interface PillarMeta {
  key: "builds" | "events" | "venues";
  title: string;
  line: string;
  status: BizStatus;
  action_label: string;
  highlights: string[];
}

export function PillarPage({ initial }: { initial: PillarMeta }) {
  const [meta, setMeta] = useState<PillarMeta>(initial);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneId, setDoneId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/site")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.businesses) return;
        const found = d.businesses.find((b: { key: string }) => b.key === initial.key);
        if (found) {
          setMeta((prev) => ({
            ...prev,
            title: found.title || prev.title,
            line: found.line || prev.line,
            status: found.status || prev.status,
            action_label: found.action_label || prev.action_label,
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initial.key]);

  async function submitEnquiry(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_key: meta.key,
          name,
          phone,
          email,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not submit enquiry");
      }
      setDoneId(data.enquiry?.id || "submitted");
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit enquiry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0d10] text-[#f5f7fa] px-5 py-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <nav className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 text-sm">
          <Link href="/" className="font-bold tracking-wider text-lime-400 hover:underline">
            FLEXON Sports Hub
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-white/75">
            <Link href="/play" className="hover:text-white">Play</Link>
            <Link href="/builds" className={meta.key === "builds" ? "text-lime-400 font-semibold" : "hover:text-white"}>Builds</Link>
            <Link href="/events" className={meta.key === "events" ? "text-lime-400 font-semibold" : "hover:text-white"}>Events</Link>
            <Link href="/venues" className={meta.key === "venues" ? "text-lime-400 font-semibold" : "hover:text-white"}>Venues</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
          </div>
        </nav>

        <header className="fx-rise space-y-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
              meta.status === "coming_soon"
                ? "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                : "bg-lime-400/15 text-lime-300 border border-lime-400/30"
            }`}
          >
            {meta.status !== "coming_soon" && <span className="fx-dot-live h-2 w-2 rounded-full bg-lime-400" />}
            {meta.status === "coming_soon" ? "Coming soon" : meta.action_label || "Open for Enquiries"}
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-black uppercase tracking-tight">{meta.title}</h1>
          <p className="text-base text-white/75">{meta.line}</p>
        </header>

        <section className="fx-rise fx-d2 grid gap-3 sm:grid-cols-3">
          {meta.highlights.map((h) => (
            <div key={h} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/85 transition duration-300 hover:-translate-y-0.5 hover:border-[#d9f930]/40">
              {h}
            </div>
          ))}
        </section>

        {meta.status === "coming_soon" ? (
          <section className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-6 space-y-2">
            <h2 className="text-lg font-semibold text-amber-200">Launching Soon</h2>
            <p className="text-sm text-white/80">
              {meta.title} is currently in preparation and is not accepting enquiries yet. In the meantime, explore live
              tournaments on{" "}
              <Link href="/play" className="text-lime-400 underline">
                FLEXON Play
              </Link>
              .
            </p>
          </section>
        ) : doneId ? (
          <section className="rounded-2xl border border-lime-400/30 bg-lime-400/10 p-6 space-y-3">
            <h2 className="text-lg font-semibold text-lime-300">Enquiry received</h2>
            <p className="text-sm text-white/85">
              Thanks for reaching out to {meta.title}. Our team will follow up on your phone or email shortly.
            </p>
            <button
              type="button"
              onClick={() => setDoneId(null)}
              className="rounded-lg border border-white/20 px-4 py-2 text-sm font-medium hover:bg-white/10"
            >
              Send another enquiry
            </button>
          </section>
        ) : (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-4">
            <h2 className="text-xl font-semibold">{meta.action_label || "Send an enquiry"}</h2>
            {error && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200" role="alert">
                {error}
              </p>
            )}
            <form onSubmit={submitEnquiry} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">
                  <span className="text-white/80">Your name</span>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rahul Gupta"
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-lime-400"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="text-white/80">Phone / WhatsApp</span>
                  <input
                    required
                    minLength={7}
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98300 00000"
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-lime-400"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-sm">
                <span className="text-white/80">Email (optional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-lime-400"
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-white/80">Project or event details</span>
                <textarea
                  required
                  minLength={5}
                  maxLength={1500}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us your city, timeline, number of courts, or expected group size..."
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-lime-400"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-lime-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
                >
                  {busy ? "Submitting..." : "Submit enquiry"}
                </button>
                <span className="text-xs text-white/60">
                  By submitting you agree to our{" "}
                  <Link href="/privacy" className="text-lime-400 underline">
                    Privacy &amp; Data Policy
                  </Link>
                  .
                </span>
              </div>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
