// Pure logic of the panel, apart from main.js so logic.test.mjs can run it in node.

// rows per machine → rows with each account's freshest windows; an account without its own id
// (Codex) is per machine and profile.
export function merge(byMachine) {
  const key = (m, r) => `${r.provider}:${r.account?.id ?? `${m ?? ""}:${r.profile}`}`;
  const best = {};
  for (const [m, rows] of Object.entries(byMachine)) {
    for (const r of rows) {
      const k = key(m, r);
      if (r.windows.length && (!best[k] || (r.updated_at ?? 0) > (best[k].updated_at ?? 0))) best[k] = { ...r, from: m };
    }
  }
  const out = {};
  for (const [m, rows] of Object.entries(byMachine)) {
    out[m] = rows.map((r) => {
      const b = best[key(m, r)];
      return b ? { ...r, windows: b.windows, updated_at: b.updated_at, from: b.from } : r;
    });
  }
  return out;
}

export function until(s) {
  const m = Math.max(1, Math.ceil(s / 60));
  if (m < 60) return `in ${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `in ${h}h ${m % 60}m` : `in ${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `in ${d}d ${h % 24}h` : `in ${d}d`;
}

// CodexBar-style pace: use so far against the time gone in the window. Null early in a window,
// where one answer swings it.
export function pace(w, now) {
  if (w.past || w.resets_at == null || !w.minutes) return null;
  const span = w.minutes * 60;
  const gone = span - (w.resets_at - now);
  if (gone < span * 0.05 || w.pct <= 0) return null;
  const expected = (100 * gone) / span;
  const outIn = ((100 - w.pct) * gone) / w.pct; // seconds left at this rate
  if (outIn < w.resets_at - now) return { text: `Runs out ${until(outIn)}`, hot: true };
  if (w.pct > expected + 5) return { text: `Ahead of pace (${Math.round(expected)}% expected)`, hot: false };
  return { text: "On pace, lasts until reset", hot: false };
}
