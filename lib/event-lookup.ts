// How a named event is run ("Six Kings Slam", "Davis Cup"), for IV-AI (server only). Free and without a key: the
// organiser's words are searched on Wikipedia and the parts of the page about the format are read. Only the words that
// name an event leave the server; nothing about the organiser or FLEXON does.

const API = "https://en.wikipedia.org/w/api.php";
const AGENT = "TournamentFormatReader/1.0";
const MAX_TEXT = 6_000;

export type EventFacts = { title: string; text: string };

/** The message points at an event: a cup, a league, a slam, or "like ...". Anything else is not searched. */
const NAMES_ONE = /\b(cup|slam|league|tour|open|championships?|trophy|masters|kings|games|series|classic|shield|invitational|premier|olympics?|grand|super|challenge|finals?|like|style|similar|based on|same as)\b/i;

const EVENT_NOUN = /\b(cup|slam|league|tour|open|championships?|trophy|masters|kings|games|series|classic|shield|premier|olympics?|finals)\b/;

/** Words that say nothing about which event it is. */
const PLAIN = new Set(
  "one last next this week weekend month year day night club city version called named based create creating held played play a add after an and are as at be before build builder but by can category categories create do doubles draw entries event events exactly fee fees final finals for format formats from game games give group groups guide have help host how i in into is it its kind knockout level levels like make me men mens mixed my need of on or organise organize our players please plan points rules run same scoring semi set setup similar singles some something style suggest team teams than that the then there this to tournament tournaments type up us use want we what when which will win with women womens would you your pickleball padel badminton tennis table squash sport sports racquet round robin single double elimination open league american americano mexicano swiss ladder box court courts referee".split(" "),
);
const KEEP = /^(open|league|tennis|padel|pickleball|badminton|squash|table|team|doubles|singles|mixed|games|finals)$/;
const wordsOf = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’']s?\b/g, "").match(/[a-z0-9]+/g) ?? [];

/** The words worth searching; null when the message names nothing in particular. */
export function eventQuery(message: string): string | null {
  // A pasted format speaks for itself, and its words are the organiser's own: it is not sent anywhere.
  if (message.length > 400 || !NAMES_ONE.test(message)) return null;
  const words = wordsOf(message.replace(/\S+@\S+|\+?\d[\d\s-]{7,}/g, " ")).filter((w) => !/^\d+$/.test(w));
  if (!words.some((w) => !PLAIN.has(w) && w.length > 1)) return null;
  // The event is a run of words side by side ("Hopman Cup" in "a Hopman Cup style weekend for our club"): the search
  // wants every word it is given, so the rest of the sentence would hide the page.
  const runs: string[][] = [[]];
  for (const w of words) {
    if (!PLAIN.has(w) || KEEP.test(w)) runs[runs.length - 1]?.push(w);
    else if (runs[runs.length - 1]?.length) runs.push([]);
  }
  const telling = (run: string[]) => run.some((w) => !PLAIN.has(w) && w.length > 1);
  const best = runs.filter((run) => run.length >= 2 && telling(run)).sort((a, b) => Number(EVENT_NOUN.test(b.join(" "))) - Number(EVENT_NOUN.test(a.join(" "))))[0] ?? runs.find(telling);
  return best ? best.slice(0, 7).join(" ") : null;
}

/** A page is about the event when the message says every word of its title, and one of them is telling. */
export function namesEvent(title: string, message: string): boolean {
  const said = new Set(wordsOf(message));
  const parts = wordsOf(title.replace(/\([^)]*\)/g, " ")).filter((w) => !/^(19|20)\d\d$/.test(w) && !["of", "the", "and", "in", "at", "s"].includes(w));
  return new Set(parts).size >= 2 && parts.every((w) => said.has(w)) && parts.some((w) => !PLAIN.has(w));
}

const plainText = (wikitext: string) =>
  wikitext
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\{\{[^{}|]*\|([^{}]*)\}\}/g, "$1")
    .replace(/'''?|<[^>]+>|[{}]/g, "");

/** The sections of a page about how it is played, as sentences. */
export function formatParts(source: string): string {
  const prose = plainText(source)
    .split("\n")
    .filter((l) => !/^\s*[|!:;]/.test(l))
    .join("\n");
  return prose
    .split(/\n(?===+[^=])/)
    .filter((s) => /^=+[^\n]*(format|rules|scoring|competition|qualif|structure|draw|tie|prize|points|participants|system|match)[^\n]*=+/i.test(s) && s.length > 80)
    .map((s) => s.slice(0, 1_500))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, 3_500)
    .trim();
}

/** The rows of a page's fact box, draws and tables, without the markup. */
export function boxParts(source: string): string {
  return plainText(source)
    .split("\n")
    .map((l) => l.replace(/valign="?\w+"?\s*\|/g, "").trim())
    .filter((l) => /^[|!]/.test(l) && !/image|website|logo|caption|style=|coordinates|width=/i.test(l) && /[a-z0-9]/i.test(l.includes("=") ? l.slice(l.indexOf("=") + 1) : l.slice(1)))
    .join("\n")
    .slice(0, 1_800);
}

async function wiki(params: Record<string, string>): Promise<unknown> {
  const ask = () => fetch(`${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(5_000) });
  let res = await ask();
  if (res.status === 429 || res.status === 503) {
    await new Promise((done) => setTimeout(done, Math.min(4, Number(res.headers.get("retry-after")) || 2) * 1000));
    res = await ask();
  }
  return res.ok ? res.json() : null;
}

/** Events looked up already, while this server runs. */
const known = new Map<string, EventFacts | null>();

type Page = { title: string; index: number; extract?: string; revisions?: { slots?: { main?: { content?: string } } }[] };

/** What is known of the event the message names; null when it names none, or nothing answers in time. */
export async function lookUpEvent(message: string): Promise<EventFacts | null> {
  const query = eventQuery(message);
  if (!query) return null;
  const had = known.get(query);
  if (had !== undefined) return had;
  try {
    // The search and its pages in one request.
    const found = (await wiki({ action: "query", generator: "search", gsrsearch: query, gsrlimit: "5", prop: "revisions|extracts", exlimit: "5", exintro: "1", explaintext: "1", rvprop: "content", rvslots: "main" })) as {
      query?: { pages?: Page[] };
    } | null;
    if (!found) return null;
    const page = (found.query?.pages ?? [])
      .filter((p) => namesEvent(p.title, message))
      // The event itself before one year of it; else the search's own order.
      .sort((a, b) => Number(/\b(19|20)\d\d\b/.test(a.title)) - Number(/\b(19|20)\d\d\b/.test(b.title)) || a.index - b.index)[0];
    const source = page?.revisions?.[0]?.slots?.main?.content ?? "";
    const text = page ? [(page.extract ?? "").slice(0, 2_200), formatParts(source), `From the page's fact box and draws:\n${boxParts(source)}`].join("\n\n").slice(0, MAX_TEXT) : "";
    const facts = page && text.length > 200 ? { title: page.title, text } : null;
    if (known.size > 200) known.clear();
    known.set(query, facts);
    return facts;
  } catch (error) {
    console.error("event lookup failed", (error as Error).message);
    return null;
  }
}
