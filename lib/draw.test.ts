import { test } from "node:test";
import assert from "node:assert/strict";
import { makeGroups, roundRobin, crossover, seededBracket, schedule, lineupWindow } from "./draw.ts";

const E = (n: number) => Array.from({ length: n }, (_, i) => ({ id: "e" + (i + 1), seed: i + 1 }));

test("snake seeding spreads top seeds", () => {
  const g = makeGroups(E(8), 2).map((x) => x.map((e) => e.seed));
  assert.deepEqual(g, [[1, 4, 5, 8], [2, 3, 6, 7]]);
});

test("round robin: everyone meets once", () => {
  const m = roundRobin(["a", "b", "c", "d", "e"]);
  assert.equal(m.length, 10);
  const keys = new Set(m.map((x) => [x.a, x.b].sort().join()));
  assert.equal(keys.size, 10);
});

test("group winners meet other group's runner-up", () => {
  assert.deepEqual(crossover([["A1", "A2"], ["B1", "B2"]]), [["A1", "B2"], ["B1", "A2"]]);
});

test("bracket pads with byes", () => {
  const b = seededBracket(E(5));
  assert.equal(b.length, 4);
  assert.equal(b[0][1], null);
});

test("schedule never double-books a player", () => {
  const s = schedule([{ players: ["a", "b"] }, { players: ["a", "c"] }, { players: ["d", "e"] }], new Date("2026-12-13T09:00:00+05:30"), 30, 2);
  assert.equal(s[0].court, 1); assert.equal(s[1].court, 2); assert.deepEqual(s[1].players, ["d", "e"]);
  assert.equal(s[2].at.getTime() - s[0].at.getTime(), 30 * 60_000);
});

test("lineup window is the 30 minutes before the tie", () => {
  const w = lineupWindow(new Date("2026-11-07T16:00:00+05:30"));
  assert.equal(w.opens.toISOString(), new Date("2026-11-07T15:30:00+05:30").toISOString());
});

import { scheduleDag, type SchedItem } from "./draw.ts";

function checkSchedule(items: SchedItem[], courts: number) {
  const p = scheduleDag(items, courts);
  assert.equal(p.size, items.length, "every item placed");
  const slotsOf = (k: string) => Array.from({ length: p.get(k)!.len }, (_, i) => p.get(k)!.slot + i);
  for (const it of items) {
    for (const a of it.after) assert.ok(p.get(a)!.slot + p.get(a)!.len <= p.get(it.key)!.slot, `${it.key} starts before ${a} ends`);
    assert.ok(p.get(it.key)!.court >= 1 && p.get(it.key)!.court <= courts);
  }
  for (const a of items) for (const b of items) if (a.key < b.key) {
    const clash = slotsOf(a.key).some((s) => slotsOf(b.key).includes(s));
    if (clash) {
      assert.notEqual(p.get(a.key)!.court, p.get(b.key)!.court, `${a.key}/${b.key} share a court and slot`);
      assert.ok(!a.players.some((x) => b.players.includes(x)), `${a.key}/${b.key} double-book a player`);
    }
  }
  return p;
}

test("scheduler: bracket rounds follow their feeders and nothing is double-booked", () => {
  // 8-team single elimination
  const items: SchedItem[] = [];
  const t = (i: number) => "t" + i;
  for (let i = 0; i < 4; i++) items.push({ key: `r1m${i}`, players: [t(i * 2), t(i * 2 + 1)], after: [], order: 1000 + i });
  items.push({ key: "sf0", players: [], after: ["r1m0", "r1m1"], order: 2000 }, { key: "sf1", players: [], after: ["r1m2", "r1m3"], order: 2001 }, { key: "f", players: [], after: ["sf0", "sf1"], order: 3000 });
  const p = checkSchedule(items, 2);
  assert.ok(p.get("f")!.slot > p.get("sf0")!.slot);
  assert.equal(Math.max(...[...p.values()].map((x) => x.slot)), 3, "2 courts: 4 + 2 + 1 matches fit in 4 slots");
});

test("scheduler: players in several matches are never on two courts at once; team ties stay together on one court", () => {
  const items: SchedItem[] = [
    { key: "a", players: ["p1", "p2"], after: [], order: 1 }, { key: "b", players: ["p1", "p3"], after: [], order: 2 },
    { key: "c", players: ["p4", "p5"], after: [], order: 3 },
    { key: "tie1", players: ["A", "B"], after: [], len: 4, order: 4 }, { key: "tie2", players: ["C", "D"], after: [], len: 4, order: 5 },
    { key: "tie3", players: ["A", "C"], after: [], len: 4, order: 6 },
  ];
  const p = checkSchedule(items, 3);
  assert.notEqual(p.get("a")!.slot, p.get("b")!.slot);
  assert.ok(p.get("tie3")!.slot >= Math.min(p.get("tie1")!.slot, p.get("tie2")!.slot) + 4, "team A/C wait for their earlier tie");
  assert.equal(p.get("tie1")!.len, 4);
});

test("scheduler: a large double-elimination style graph schedules without conflicts", () => {
  const items: SchedItem[] = [];
  for (let i = 0; i < 16; i++) items.push({ key: `w1-${i}`, players: ["e" + i * 2, "e" + (i * 2 + 1)], after: [], order: i });
  for (let i = 0; i < 8; i++) items.push({ key: `w2-${i}`, players: [], after: [`w1-${i * 2}`, `w1-${i * 2 + 1}`], order: 100 + i });
  for (let i = 0; i < 8; i++) items.push({ key: `l1-${i}`, players: [], after: [`w1-${i * 2}`, `w1-${i * 2 + 1}`], order: 150 + i });
  for (let i = 0; i < 8; i++) items.push({ key: `l2-${i}`, players: [], after: [`l1-${i}`, `w2-${i}`], order: 200 + i });
  checkSchedule(items, 4);
});
