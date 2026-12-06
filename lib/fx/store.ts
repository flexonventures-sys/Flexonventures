// The FLEXON web app's backend: the prototype's handlers (lib/fx/engine.mjs, from flexon-frontend/server/engine.ts)
// over one store kept in Postgres as cells (supabase/migrations/20261205000001_fx_store.sql).
//
// Each server keeps the store in memory and catches up by revision before every call. A call runs on a copy; a
// change commits through fx_commit only if nobody committed since the revision it read, else the call runs again
// on the newer store (optimistic concurrency). Login codes leave after the commit (deliver.ts).
import { createHmac, randomInt } from "node:crypto";
import * as engine from "./engine.mjs";
import type { CallOutcome, Db, Session } from "./engine.mjs";
import { db } from "@/lib/supabase";

const ORGANISERS = (process.env.FX_ORGANISERS || "info@flexonventures.in:Flexon Admin")
  .split(",").map((s) => s.trim()).filter(Boolean)
  .map((s) => { const [email, name] = s.split(":"); return { email: email.trim(), name: (name || "Flexon").trim() }; });

/** The engine builds absolute URLs; answers carry them as paths (see stripOrigin). */
export const FX_ORIGIN = "https://fx.invalid";
export const stripOrigin = (json: string) => json.split(`${FX_ORIGIN}/`).join("/");

let hooked = false;
function hooks() {
  if (hooked) return;
  const secret = process.env.FX_PIN_SECRET || process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  if (!secret) throw new Error("FX_PIN_SECRET or SESSION_SECRET must be set");
  engine.installHooks({
    hashPin: (court, pin) => createHmac("sha256", secret).update(`flexon-court-${court}:${pin}`).digest("hex"),
    newCode: () => String(randomInt(0, 1_000_000)).padStart(6, "0"),
    // A placeholder origin the API strips (route.ts), so picture URLs are same-origin paths on every domain.
    origin: FX_ORIGIN,
  });
  hooked = true;
}

type Cache = { db: Db; rev: number; texts: Map<string, string> };
let cache: Cache | null = null;

const NESTED = new Set(["logs", "mediaData", "runtime", "sessions"]);
function applyCell(target: Record<string, unknown>, key: string, value: unknown) {
  const slash = key.indexOf("/");
  if (slash === -1) { if (value === undefined) delete target[key]; else target[key] = value; return; }
  const table = key.slice(0, slash), inner = key.slice(slash + 1);
  const t = (target[table] ??= {}) as Record<string, unknown>;
  if (value === undefined) delete t[inner]; else t[inner] = value;
}

async function metaRev(): Promise<number> {
  const { data, error } = await db().from("fx_meta").select("rev").eq("id", 1).single();
  if (error) throw error;
  return Number(data.rev);
}

async function rowsSince(rev: number) {
  const rows: { key: string; value: unknown; rev: number }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from("fx_cells").select("key, value, rev").gt("rev", rev).order("rev").order("key").range(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []).map((r) => ({ key: r.key as string, value: r.value, rev: Number(r.rev) })));
    if (!data || data.length < 1000) return rows;
  }
}

/** A burst of calls (a page asks for ten things at once) shares one revision check for this long. */
const FRESH_MS = 400;
let freshCheck: { at: number; promise: Promise<Cache> } | null = null;

/** The store at the newest revision, shared by calls that arrive together. */
function current(): Promise<Cache> {
  if (freshCheck && Date.now() - freshCheck.at < FRESH_MS) return freshCheck.promise;
  const promise = load();
  freshCheck = { at: Date.now(), promise };
  promise.catch(() => { freshCheck = null; });
  return promise;
}

/** The store at the newest revision: from memory, caught up with what other servers committed since. */
async function load(): Promise<Cache> {
  hooks();
  const rev = await metaRev();
  if (cache && cache.rev === rev) return cache;
  if (rev === 0) return bootstrap();
  const base: Cache = cache && cache.rev < rev
    ? cache
    : { db: { logs: {}, mediaData: {}, runtime: {}, sessions: {} } as unknown as Db, rev: -1, texts: new Map() };
  const rows = await rowsSince(base.rev);
  const next = base === cache ? { db: structuredClone(base.db), rev: base.rev, texts: new Map(base.texts) } : base;
  for (const row of rows) {
    if (row.key.startsWith("~")) {
      const key = row.key.slice(1);
      applyCell(next.db as Record<string, unknown>, key, undefined);
      next.texts.delete(key);
    } else {
      applyCell(next.db as Record<string, unknown>, row.key, row.value);
      next.texts.set(row.key, JSON.stringify(row.value));
    }
    next.rev = Math.max(next.rev, row.rev);
  }
  next.rev = Math.max(next.rev, rev);
  cache = next;
  return next;
}

/** The first production store (no demo data), committed as revision 1. */
async function bootstrap(): Promise<Cache> {
  const fresh = engine.initialDb(ORGANISERS);
  const set: Record<string, unknown> = {};
  for (const [key, value] of engine.toCells(fresh)) set[key] = value;
  const { data, error } = await db().rpc("fx_commit", { p_expected: 0, p_set: set, p_del: [], p_events: [] });
  if (error) throw error;
  if (Number(data) === -1) { cache = null; return current(); }
  cache = { db: fresh, rev: Number(data), texts: new Map(Object.entries(set).map(([k, v]) => [k, JSON.stringify(v)])) };
  return cache;
}

/** FLEXON's file storage (supabase/migrations/20261206000001_fx_media.sql), served at /media (next.config.ts). */
export const MEDIA_BUCKET = "fx-media";
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Moves every photo still held as a data URL into file storage and keeps only its URL in the store, so a page
 * of photos is a few short paths, not megabytes of text. Idempotent: the file name is the photo's id.
 */
async function externaliseMedia(store: Db): Promise<void> {
  const data = store.mediaData as Record<string, string>;
  for (const [id, value] of Object.entries(data)) {
    if (!value.startsWith("data:")) continue;
    const mime = value.slice(5, value.indexOf(";"));
    const file = `${id}.${EXT[mime] ?? "bin"}`;
    const bytes = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
    const { error } = await db().storage.from(MEDIA_BUCKET).upload(file, bytes, { contentType: mime, upsert: true, cacheControl: "31536000" });
    if (error) { console.error(`media ${id} stays inline:`, error.message); continue; }
    data[id] = `${FX_ORIGIN}/media/${file}`;
  }
}
const hasInlineMedia = (store: Db) => Object.values(store.mediaData as Record<string, string>).some((v) => v.startsWith("data:"));

let queue: Promise<unknown> = Promise.resolve();
/** One call at a time on this server; across servers, fx_commit's revision check orders them. */
function serial<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

export interface Call { method: string; input: unknown; sessionKey: string | null; origin: string }

/** Runs one call of the web app and commits what it changed. */
export async function call(req: Call, before?: (store: Db) => Promise<Call> | Call): Promise<CallOutcome> {
  // Reads run side by side on the shared store; only one that changed something (the clock's own work, a
  // session sliding on) goes on to the one-at-a-time commit below.
  if (engine.methodKind(req.method) === 'read' && !before) {
    const base = await current();
    const outcome = engine.runCall({ db: base.db }, req);
    if (!outcome.changed) return outcome;
  }
  return serial(async () => {
    for (let attempt = 0; attempt < 6; attempt++) {
      const base = await current();
      const prepared = before ? await before(base.db) : req;
      const holder = { db: base.db };
      const outcome = engine.runCall(holder, prepared);
      if (!outcome.changed) return outcome;
      if (hasInlineMedia(holder.db)) {
        await externaliseMedia(holder.db);
        // The answer was made before the move: it names the photo by its new URL.
        if (prepared.method === "media.upload" && outcome.result.ok) {
          const ref = outcome.result.data as { id?: string; url?: string };
          const stored = ref.id ? (holder.db.mediaData as Record<string, string>)[ref.id] : undefined;
          if (stored && !stored.startsWith("data:")) ref.url = stored;
        }
      }
      const cells = engine.toCells(holder.db);
      const set: Record<string, unknown> = {};
      const texts = new Map(base.texts);
      for (const [key, value] of cells) {
        const text = JSON.stringify(value);
        if (base.texts.get(key) !== text) { set[key] = value; texts.set(key, text); }
      }
      const del = [...base.texts.keys()].filter((key) => !cells.has(key));
      del.forEach((key) => texts.delete(key));
      if (Object.keys(set).length === 0 && del.length === 0 && outcome.events.length === 0) return outcome;
      const { data, error } = await db().rpc("fx_commit", { p_expected: base.rev, p_set: set, p_del: del, p_events: outcome.events });
      if (error) throw error;
      if (Number(data) === -1) { cache = null; freshCheck = null; continue; }
      cache = { db: holder.db, rev: Number(data), texts };
      freshCheck = null;
      return outcome;
    }
    return { result: { ok: false, error: { code: "internal", message: "The server was busy: try again" } }, changed: false, events: [], sessionKey: req.sessionKey, deliveries: [] };
  });
}

/** The session of a key, for the realtime feed's channel rules. */
export async function sessionFor(key: string | null): Promise<Session | null> {
  if (!key) return null;
  const store = await current();
  return engine.sessionOf(store.db, key);
}

export const hears = engine.hears;

/** A login code request as the store keeps it (for the email path of auth.verifyCode). */
export async function codeRequest(id: string) {
  const store = await current();
  return store.db.runtime.codeRequests.find((r) => r.id === id) ?? null;
}

export { NESTED };
