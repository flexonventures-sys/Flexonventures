import { test } from "node:test";
import assert from "node:assert/strict";
import { tidy } from "./ivai.ts";

test("IV-AI reply: groups and courts the builder does not offer become the closest offered value", () => {
  const reply = ['- "Groups": 6', "- **Groups:** 3", "- Groups: 4", "- Courts: 30", "- Courts: 8", "6 groups of 4 is not offered."].join("\n");
  assert.deepEqual(tidy(reply).split("\n"), [
    '- "Groups": 4 (6 groups is not offered: the builder takes 1, 2 or 4)',
    "- **Groups:** 4 (3 groups is not offered: the builder takes 1, 2 or 4)",
    "- Groups: 4",
    "- Courts: 24 (30 courts is over the builder's 24)",
    "- Courts: 8",
    "6 groups of 4 is not offered.",
  ]);
});
