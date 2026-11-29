import { test } from "node:test";
import assert from "node:assert/strict";
import { captainActive } from "./captain.ts";

const now = Date.parse("2026-11-29T10:00:00Z");
test("captain access: on, no end date", () => assert.equal(captainActive({ owner_access: true, owner_until: null }, now), true));
test("captain access: paused by organiser", () => assert.equal(captainActive({ owner_access: false, owner_until: null }, now), false));
test("captain access: temporary, still running", () => assert.equal(captainActive({ owner_access: true, owner_until: "2026-11-30T00:00:00Z" }, now), true));
test("captain access: temporary, ended", () => assert.equal(captainActive({ owner_access: true, owner_until: "2026-11-29T09:59:59Z" }, now), false));
test("captain access: paused even before its end date", () => assert.equal(captainActive({ owner_access: false, owner_until: "2026-12-31T00:00:00Z" }, now), false));
