// node merge.test.mjs — checks that an account seen on two machines shows the freshest numbers on
// both, and that Codex (no account id) stays per machine.
import assert from "node:assert/strict";
import { merge, pace } from "./logic.js";

const w = (pct) => [{ label: "5h", minutes: 300, pct, resets_at: 9e9 }];
const out = merge({
  "": [
    { provider: "claude", profile: "/m/.claude", account: { id: "A" }, updated_at: 100, windows: w(10) },
    { provider: "codex", profile: "/m/.codex", account: { id: null }, updated_at: 50, windows: w(1) },
  ],
  ct200: [
    { provider: "claude", profile: "/h/.claude", account: { id: "A" }, updated_at: 200, windows: w(40) },
    { provider: "claude", profile: "/h/.claude-alt", account: { id: "B" }, updated_at: null, windows: [] },
    { provider: "codex", profile: "/h/.codex", account: { id: null }, updated_at: 60, windows: w(2) },
  ],
});
assert.equal(out[""][0].windows[0].pct, 40);
assert.equal(out[""][0].from, "ct200");
assert.equal(out.ct200[0].windows[0].pct, 40);
assert.deepEqual(out.ct200[1].windows, []);
assert.equal(out[""][1].windows[0].pct, 1);
assert.equal(out.ct200[2].windows[0].pct, 2);

// pace: 50% used halfway through a 5h window is on pace; 80% at a quarter runs out before reset.
const now = 1000000, span = 300 * 60;
assert.equal(pace({ minutes: 300, pct: 50, resets_at: now + span / 2 }, now).text, "On pace, lasts until reset");
assert.equal(pace({ minutes: 300, pct: 80, resets_at: now + span * 0.75 }, now).hot, true);
assert.equal(pace({ minutes: 300, pct: 30, resets_at: now + span * 0.99 }, now), null);
console.log("logic ok");
