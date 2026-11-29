"use client";
import { useCallback, useEffect, useState } from "react";
import type { ApiFn } from "@/components/console-overrides";

type Biz = {
  key: "play" | "builds" | "events" | "venues";
  position: number;
  title: string;
  line: string;
  status: "active" | "enquire" | "coming_soon";
  action_label: string;
};

type Enquiry = {
  id: string;
  business_key: string;
  name: string;
  phone: string;
  email: string | null;
  message: string;
  read_at: string | null;
  created_at: string;
};

export function EcosystemPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const [businesses, setBusinesses] = useState<Biz[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, e] = await Promise.all([
      api<{ businesses: Biz[] }>("site"),
      api<{ enquiries: Enquiry[] }>(`enquiries${unreadOnly ? "?unread=1" : ""}`),
    ]);
    setBusinesses(s.businesses ?? []);
    setEnquiries(e.enquiries ?? []);
  }, [api, unreadOnly]);

  useEffect(() => {
    load().catch((err) => say((err as Error).message));
  }, [load, say]);

  async function saveBiz(b: Biz) {
    setBusyKey(b.key);
    try {
      const res = await api<{ businesses: Biz[] }>("site", b, "PATCH");
      setBusinesses(res.businesses);
      say(`Saved ${b.title}`);
    } catch (err) {
      say((err as Error).message);
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleRead(enq: Enquiry) {
    try {
      await api("enquiries", { id: enq.id, read: !enq.read_at }, "PATCH");
      await load();
      say(enq.read_at ? "Marked unread" : "Marked read");
    } catch (err) {
      say((err as Error).message);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">FLEXON Ecosystem Pillars</h2>
            <p className="muted text-sm">Configure the 4 FLEXON business lines shown across /play, /builds, /events, and /venues. FLEXON Play always stays active.</p>
          </div>
          <div className="flex gap-2 text-xs">
            <a className="btn sec" href="/builds" target="_blank" rel="noreferrer">Preview /builds</a>
            <a className="btn sec" href="/events" target="_blank" rel="noreferrer">Preview /events</a>
            <a className="btn sec" href="/venues" target="_blank" rel="noreferrer">Preview /venues</a>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {businesses.map((b, idx) => (
            <div key={b.key} className="cn-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider opacity-70">{b.key}</span>
                <select
                  className="inp w-auto py-1 text-xs"
                  value={b.status}
                  disabled={b.key === "play"}
                  onChange={(e) => {
                    const next = [...businesses];
                    next[idx] = { ...b, status: e.target.value as Biz["status"] };
                    setBusinesses(next);
                  }}
                >
                  <option value="active">Active</option>
                  <option value="enquire">Open for Enquiries</option>
                  <option value="coming_soon">Coming soon</option>
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <label className="col-span-3 block text-xs">
                  Title
                  <input
                    className="inp mt-1"
                    value={b.title}
                    onChange={(e) => {
                      const next = [...businesses];
                      next[idx] = { ...b, title: e.target.value };
                      setBusinesses(next);
                    }}
                  />
                </label>
                <label className="block text-xs">
                  Order
                  <input
                    className="inp mt-1"
                    type="number"
                    min={1}
                    max={10}
                    value={b.position}
                    onChange={(e) => {
                      const next = [...businesses];
                      next[idx] = { ...b, position: Number(e.target.value) || 1 };
                      setBusinesses(next);
                    }}
                  />
                </label>
              </div>
              <label className="block text-xs">
                Summary line
                <input
                  className="inp mt-1"
                  value={b.line}
                  onChange={(e) => {
                    const next = [...businesses];
                    next[idx] = { ...b, line: e.target.value };
                    setBusinesses(next);
                  }}
                />
              </label>
              <div className="flex items-end gap-2">
                <label className="flex-1 text-xs">
                  Action label
                  <input
                    className="inp mt-1"
                    value={b.action_label}
                    onChange={(e) => {
                      const next = [...businesses];
                      next[idx] = { ...b, action_label: e.target.value };
                      setBusinesses(next);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn"
                  disabled={busyKey === b.key}
                  onClick={() => saveBiz(b)}
                >
                  {busyKey === b.key ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">Enquiries Inbox ({enquiries.length})</h2>
            <p className="muted text-sm">Incoming leads from FLEXON Builds and FLEXON Events.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
            Unread only
          </label>
        </div>
        {enquiries.length === 0 ? (
          <p className="muted cn-card p-6 text-sm">No enquiries yet.</p>
        ) : (
          <div className="space-y-2">
            {enquiries.map((q) => (
              <div key={q.id} className={`cn-card flex flex-wrap items-start justify-between gap-3 p-4 ${q.read_at ? "opacity-75" : ""}`}>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded bg-black/10 px-2 py-0.5 font-mono text-xs uppercase dark:bg-white/10">{q.business_key}</span>
                    <b>{q.name}</b>
                    <span className="muted">{q.phone}</span>
                    {q.email && <span className="muted">· {q.email}</span>}
                    <span className="muted text-xs">· {new Date(q.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-sm">{q.message}</p>
                </div>
                <button type="button" className="btn sec text-xs" onClick={() => toggleRead(q)}>
                  {q.read_at ? "Mark unread" : "Mark read"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
