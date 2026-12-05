// GET /api/v1/events?after=<seq>&ch=match:m1,tournament:t1 -> { head, events: [{ seq, channel, event }], refused }
// The realtime feed of the web app: events after `after` on the channels asked for, as the session may hear them
// (alerts are a person's own, team channels the owner's, organiser channels organisers'). after=-1 gives the head.
import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { hears, sessionFor } from "@/lib/fx/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const after = Number(url.searchParams.get("after") ?? -1);
  const asked = (url.searchParams.get("ch") ?? "").split(",").map((c) => c.trim()).filter((c) => /^[a-z]+(:[A-Za-z0-9_-]+)?$/.test(c)).slice(0, 60);
  const cookie = req.headers.get("cookie") ?? "";
  const key = cookie.split(/;\s*/).find((c) => c.startsWith("fx_session="))?.slice("fx_session=".length) || null;
  try {
    const { data: top } = await db().from("fx_events").select("seq").order("seq", { ascending: false }).limit(1).maybeSingle();
    const head = Number(top?.seq ?? 0);
    if (!Number.isFinite(after) || after < 0 || asked.length === 0) return NextResponse.json({ head, events: [] }, { headers: { "cache-control": "no-store" } });
    const session = await sessionFor(key);
    const allowed = asked.filter((c) => hears(c, session));
    const refused = asked.filter((c) => !allowed.includes(c));
    let events: { seq: number; channel: string; event: unknown }[] = [];
    if (allowed.length) {
      const { data, error } = await db().from("fx_events").select("seq, channel, event").gt("seq", after).lte("seq", head).in("channel", allowed).order("seq").limit(500);
      if (error) throw error;
      events = (data ?? []).map((e) => ({ seq: Number(e.seq), channel: e.channel as string, event: e.event }));
    }
    // Old events go after a day: a device away that long reads everything again anyway.
    if (Math.random() < 0.01) await db().from("fx_events").delete().lt("at", new Date(Date.now() - 864e5).toISOString());
    // A full page stops at its last event: the next read takes the rest.
    const upTo = events.length === 500 ? events[events.length - 1].seq : head;
    return NextResponse.json({ head: upTo, events, refused }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("events", error);
    return NextResponse.json({ head: after, events: [] }, { status: 500 });
  }
}
