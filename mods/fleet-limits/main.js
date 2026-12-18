// Subscription limits of the coding agents on every machine Herdr knows (this computer and
// `hc machine ls`), under the Agents list: one section per machine, one line per subscription
// (Claude account or Codex) with its 5-hour and weekly windows.
// collect.sh beside this file runs on each machine with `sh -c` and reads only local files:
// Claude Code's rate_limits saved by statusline.sh (Claude Code's own statusline input) and
// Codex's session logs. Limits belong to the account, not the machine: an account seen on several
// machines shows the freshest numbers everywhere. Based on mchlkim/herdr-agent-limits (MIT).

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, HoverCard } from "gpui-base";
import { merge, pace, until } from "./logic.js";
import { agents, spaces, machines, exec, readTextFile, appHome, theme, layout, checking, window } from "herdr";

const ICON = { claude: "icons/claude.svg", codex: "icons/codex.svg" };
const NAMES = { claude: "Claude", codex: "Codex" };
const KIND = { "claude-code": "claude", claude: "claude", codex: "codex" };
const EVERY = 60000;
const MID = 50;
const HIGH = 80;
const ICON_SIZE = 14;
const LABEL_W = 22;
const PCT_W = 30;
const HEAD_H = 41;
const SEC_H = 24;
const ROW_H = 28;
const CARD = 256;
const CARD_BAR = CARD - 2 * 14 - 2;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const clamp = (pct) => Math.max(0, Math.min(100, pct ?? 0));
const fillWidth = (bar, pct) => (pct > 0 ? Math.max(3, (bar * clamp(pct)) / 100) : 0);
const pad = (n) => String(n).padStart(2, "0");
const machineName = (m) => m ?? "This computer";
const find = (node, test) => {
  if (node && test(node)) return node;
  for (const c of node?.children ?? []) {
    const f = find(c, test);
    if (f) return f;
  }
  return null;
};
const sidebarWidth = () => find(layout(), (n) => n.id === "sidebar")?.size?.px;

// "Max 5x", "Team", "Plus".
function plan(a) {
  const type = (a?.type ?? "").replace(/^claude_/, "");
  const tier = /max_(\d+x)/.exec(a?.tier ?? "")?.[1];
  const name = type ? type[0].toUpperCase() + type.slice(1) : "";
  return [name, tier && type !== "team" ? tier : null].filter(Boolean).join(" ");
}

function at(ts, now) {
  const d = new Date(ts * 1000);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day = (x) => Math.floor((x.getTime() - x.getTimezoneOffset() * 60000) / 86400000);
  const days = day(d) - day(new Date(now * 1000));
  if (days <= 0) return `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days < 7) return `${DAYS[d.getDay()]} ${time}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()} ${time}`;
}

function ago(s) {
  const m = Math.floor(s / 60);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}

export default class FleetLimits extends View {
  init(_props, cx) {
    this.rows = {}; // machine key ("" = this computer) → rows from collect.sh
    this.errors = {};
    this.busy = false;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(EVERY, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx);
    });
  }

  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      this.script ??= await readTextFile(`${appHome()}/mods/fleet-limits/collect.sh`);
      const list = machines().filter((m) => m.layout !== "unavailable");
      await Promise.all(list.map(async (m) => {
        const k = m.name ?? "";
        try {
          const r = await exec("sh", ["-c", this.script], { on: m.name, timeout: 15000 });
          if (r.code !== 0) throw new Error(r.stderr.trim() || `collect.sh exited ${r.code}`);
          this.rows[k] = JSON.parse(r.stdout || "[]");
          delete this.errors[k];
        } catch (e) {
          this.errors[k] = String(e?.message ?? e);
        }
      }));
      this.busy = false;
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    const now = Date.now() / 1000;
    const shownMachines = new Set(machines().map((m) => m.name ?? ""));
    const merged = merge(Object.fromEntries(Object.entries(this.rows).filter(([k]) => shownMachines.has(k))));

    // Agents running per machine and provider; Herdr doesn't say which profile, so they count
    // toward the machine's default profile (or its only one).
    const machineOf = Object.fromEntries(spaces().map((s) => [s.id, s.machine ?? ""]));
    const running = {};
    for (const a of agents()) {
      const p = KIND[a.app] ?? KIND[a.program?.key];
      if (!p) continue;
      const k = `${machineOf[a.space] ?? ""}|${p}`;
      running[k] = (running[k] ?? 0) + 1;
    }

    const sections = Object.entries(merged)
      .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)))
      .map(([m, rows]) => ({
        m,
        rows: rows.map((r) => {
          const same = rows.filter((x) => x.provider === r.provider && x.active);
          const isDefault = r.active && (same.length === 1 || /\/\.claude$|\/\.codex$/.test(r.profile));
          return {
            ...r,
            agents: isDefault ? running[`${m}|${r.provider}`] ?? 0 : 0,
            windows: r.windows.map((w) => (w.resets_at != null && w.resets_at <= now ? { ...w, pct: 0, past: true } : w)),
          };
        }),
      }));

    const tone = (pct) => (pct >= HIGH ? t.blocked : pct >= MID ? t.working : t.ansi2);
    const width = (sidebarWidth() ?? 240) - 1;
    const cellW = Math.max(70, Math.floor((width - 32 - ICON_SIZE - 10 - 12) / 2));
    const barW = cellW - LABEL_W - PCT_W - 10;

    const cell = (w, on) => {
      if (!w) return div().w(cellW).flex_none();
      return h_flex().w(cellW).flex_none().gap(5).items_center()
        .child(div().w(LABEL_W).whitespace_nowrap().text_size(11).text_color(t.dim).child(w.label))
        .child(div().w(barW).h(4).rounded(2).bg(t.border)
          .child(div().h_full().w(fillWidth(barW, w.pct)).rounded(2).bg(tone(w.pct))))
        .child(div().w(PCT_W).whitespace_nowrap().text_right().text_size(11.5).text_color(on ? t.muted : t.dim)
          .when(w.pct >= HIGH, (el) => el.font_semibold())
          .child(`${Math.floor(clamp(w.pct))}%`));
    };

    const meter = (w) => v_flex().gap(5)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(12).text_color(t.muted).child(w.minutes < 1440 ? `${Math.round(w.minutes / 60)}-hour` : w.minutes === 10080 ? "Weekly" : w.label))
        .child(div().text_size(13).font_semibold().child(`${Math.floor(clamp(w.pct))}%`)))
      .child(div().w(CARD_BAR).h(6).rounded(3).bg(t.border)
        .child(div().h_full().w(fillWidth(CARD_BAR, w.pct)).rounded(3).bg(tone(w.pct))))
      .when(w.past || w.resets_at != null, (el) => el.child(div().text_size(11.5).text_color(t.dim)
        .child(w.past ? "New window started" : `Resets ${at(w.resets_at, now)} · ${until(w.resets_at - now)}`)))
      .when(pace(w, now) != null, (el) => el.child(div().text_size(11.5)
        .text_color(pace(w, now).hot ? t.blocked : t.muted).child(pace(w, now).text)));

    const card = (r, m) => {
      const where = r.from != null && r.from !== m ? ` on ${machineName(r.from || null)}` : "";
      const foot = [
        r.agents ? `${r.agents} agent${r.agents > 1 ? "s" : ""} on ${machineName(m || null)}` : null,
        r.updated_at ? `Updated ${ago(now - r.updated_at)}${where}` : null,
      ].filter(Boolean).join(" · ");
      const empty = r.provider === "claude"
        ? "No numbers yet. They come from Claude Code's statusline (statusline.sh as its statusLine). Sessions started before the hook was set keep the old statusline until restarted."
        : "No numbers yet.";
      return v_flex().w(CARD).p(14).gap(12).bg(t.popover).border(1).border_color(t.border).rounded(10).shadow_lg()
        .text_size(12.5).text_color(t.foreground)
        .child(h_flex().items_center().gap(8)
          .child(image(ICON[r.provider]).w(ICON_SIZE).h(ICON_SIZE).flex_none())
          .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(`${NAMES[r.provider]} ${plan(r.account)}`.trim())))
        .when(Boolean(r.account?.email), (el) => el.child(div().truncate().text_size(11.5).text_color(t.muted).child(r.account.email)))
        .child(div().truncate().text_size(11).text_color(t.dim)
          .child(r.active ? `Signed in on ${r.profile}` : `Standby: not signed in now (last on ${r.profile})`))
        .when(r.windows.length === 0, (el) => el.child(div().text_size(12).text_color(t.muted).child(empty)))
        .children(r.windows.map(meter))
        .when(Boolean(foot), (el) => el.child(div().pt(10).border_t(1).border_color(t.border).text_size(11).text_color(t.dim).child(foot)));
    };

    const row = (r, m, i) => HoverCard.new(`fl-card-${m}-${i}`)
      .anchor("bottom_left").open_delay(350).close_delay(150)
      .trigger(h_flex().id(`fl-${m}-${i}`).px(8).h(ROW_H).flex_none().rounded(8).items_center().gap(10)
        .hover((s) => s.bg(t.hover))
        .accessibility_label(`${NAMES[r.provider]} ${plan(r.account)}`)
        .when(!r.active, (el) => el.opacity(0.6))
        .child(image(ICON[r.provider]).w(ICON_SIZE).h(ICON_SIZE).flex_none().when(!r.agents, (e) => e.opacity(0.5)))
        .when(r.windows.length === 0, (el) => el.child(div().flex_1().truncate().text_size(11.5).text_color(t.dim)
          .child(`${plan(r.account) || NAMES[r.provider]} · no data yet`)))
        .when(r.windows.length > 0, (el) => el.child(h_flex().flex_1().gap(12)
          .child(cell(r.windows.find((w) => w.minutes < 1440), r.agents > 0))
          .child(cell(r.windows.find((w) => w.minutes >= 1440), r.agents > 0)))))
      .content(card(r, m));

    const problems = Object.entries(this.errors).map(([m, e]) => `${machineName(m || null)}: ${e}`).join("\n");

    return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(12.5)
      .child(h_flex().px(16).h(HEAD_H).pt(14).pb(5).flex_none().items_center().justify_between()
        .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Limits"))
        .child(h_flex().gap(10).items_center()
          .when(Boolean(problems), (el) => el.child(div().id("fl-error").text_size(11).font_semibold().text_color(t.blocked).tooltip(problems).child("!")))
          .child(div().id("fl-refresh").text_color(this.busy ? t.foreground : t.dim)
            .hover((s) => s.text_color(t.foreground))
            .on_click((_e, cx) => this.refresh(cx))
            .tooltip("Check all machines now")
            .child(svg("mods/fleet-limits/refresh.svg").size(14).when(this.busy, (el) => el.spin(900))))))
      .when(sections.length === 0, (el) => el.child(div().px(16).text_size(12).text_color(t.dim).child(this.busy ? "Checking machines…" : "No limit data yet.")))
      // The list scrolls when the block is dragged smaller than its lines; the header stays.
      .child(v_flex().id("fl-list").flex_1().min_h(0).overflow_y_scrollbar().px(8).pb(8).children(sections.map(({ m, rows }) => v_flex()
        .child(div().px(8).h(SEC_H).pt(6).text_size(10.5).font_medium().text_color(t.dim).child(machineName(m || null)))
        .when(rows.length === 0, (el) => el.child(div().px(8).h(ROW_H).text_size(11.5).text_color(t.dim).child("No subscription found")))
        .children(rows.map((r, i) => row(r, m, i))))));
  }
}
