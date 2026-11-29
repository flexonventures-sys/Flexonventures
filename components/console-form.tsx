"use client";
// Organiser's extra registration questions for a tournament. Player profile details (name, verified
// WhatsApp mobile, email, age, sex, DUPR levels and ID) are always filled in from the profile and never asked again.
import type { FormField } from "@/components/tournament";

export const PROFILE_FIELDS = ["Name", "WhatsApp mobile (verified)", "Email", "Age", "Sex", "DUPR singles", "DUPR doubles", "DUPR ID"];

export function QuestionsEditor({ value, onChange }: { value: FormField[]; onChange: (v: FormField[]) => void }) {
  const qs = value.filter((f) => /^q\d+$/.test(f.key));
  const set = (i: number, patch: Partial<FormField>) => onChange(qs.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const add = () => {
    const n = Math.max(0, ...qs.map((q) => +q.key.slice(1))) + 1;
    onChange([...qs, { key: `q${n}`, label: "", type: "text", mode: "required" }]);
  };
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">Filled in automatically from each player&apos;s profile</p>
        <p className="mt-1 flex flex-wrap gap-1.5">{PROFILE_FIELDS.map((f) => <span key={f} className="tag bg-surface dark:bg-surface-dark">{f}</span>)}</p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">Extra questions <span className="muted font-normal">(optional; with none, players go straight to payment)</span></p>
        {qs.map((q, i) => (
          <div key={q.key} className="grid gap-2 border border-line p-3 sm:grid-cols-[1fr_140px_130px_auto] dark:border-line-dark">
            <label className="block text-sm"><span className="sr-only">Question {i + 1}</span>
              <input className="inp" placeholder={`Question ${i + 1}, e.g. T-shirt size`} maxLength={120} value={q.label} onChange={(e) => set(i, { label: e.target.value })} /></label>
            <label className="block text-sm"><span className="sr-only">Answer type</span>
              <select className="inp" value={q.type} onChange={(e) => set(i, { type: e.target.value as FormField["type"], options: e.target.value === "select" ? q.options ?? [] : undefined })}>
                <option value="text">Short answer</option><option value="number">Number</option><option value="yesno">Yes / No</option><option value="select">Pick one</option>
              </select></label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={q.mode === "required"} onChange={(e) => set(i, { mode: e.target.checked ? "required" : "optional" })} />Required</label>
            <button type="button" className="btn-sec !min-h-11 text-sm" onClick={() => onChange(qs.filter((_, k) => k !== i))} aria-label={`Remove question ${i + 1}`}>Remove</button>
            {q.type === "select" && (
              <label className="block text-sm sm:col-span-4"><span className="muted text-xs">Choices, separated by commas</span>
                <input className="inp mt-1" placeholder="S, M, L, XL" value={(q.options ?? []).join(", ")} onChange={(e) => set(i, { options: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
            )}
          </div>
        ))}
        {qs.length < 15 && <button type="button" className="btn-sec text-sm" onClick={add}>+ Add a question</button>}
      </div>
    </div>
  );
}

/** Returns an error message, or "" when the questions are valid. */
export function checkQuestions(v: FormField[]) {
  for (const [i, q] of v.entries()) {
    if (q.label.trim().length < 2) return `Question ${i + 1} needs a label`;
    if (q.type === "select" && (q.options ?? []).length < 2) return `Question ${i + 1} needs at least two choices`;
  }
  return "";
}
