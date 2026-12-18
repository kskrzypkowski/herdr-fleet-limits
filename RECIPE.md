# Fleet Limits

A "Limits" block under the Agents list. It shows the subscription limits of Claude Code and Codex on every machine Herdr knows (this computer and each `hc machine ls` machine), one line per subscription, grouped by machine.

![Fleet Limits](preview.png)

## What you see

- **Header**: "Limits" (11.5px medium, `dim`) on the left. On the right, a red `!` (`blocked`) only when a machine failed, with one tooltip line per failure, and a 14px refresh icon (`refresh.svg`) that spins while a refresh runs.
- **Sections**: one per machine that reported anything. "This computer" comes first, then the machines by name. The title is 10.5px `dim`.
- **Lines**: one per subscription, 28px tall. From left to right: the agent icon (Herdr's `icons/claude.svg` / `icons/codex.svg`, 14px), then two cells, `5h` and `7d`. Each cell is the label (`dim`), a 4px bar on a `border` track, and the percentage. The bar is `ansi2` below 50 %, `working` from 50 % and `blocked` from 80 %. A window whose reset time has passed shows 0 %.
- **Standby**: a Claude account that is not the one signed in on that machine is drawn at 60 % opacity, under the signed-in one.
- **Card** on hover, `popover` background, 256px: the plan ("Max 5x", "Team", "Plus"), the e-mail, "Signed in on <machine>" or "Standby: not signed in on <machine>", then per window a 6px bar, "Resets today 14:35 · in 4h 28m" and a pace line. The footer reads "3 agents on devbox · Updated 2m ago on devbox".
- **Pace**: hidden until 5 % of the window has passed. Projected use at the reset over 100 % shows "Runs out in 1h 20m" (`blocked`). More than 5 points over the even pace shows "Ahead of pace (N % expected)". Anything else shows "On pace, lasts until reset".
- **Empty**: "No limit data yet." Claude accounts with no numbers say that sessions started before the hook keep the old statusline until restarted.
- The list scrolls (`overflow_y_scrollbar`) when the block is shorter than its content.

## How it behaves

- Every 60 s while the window is visible, and on ↻, the panel reads `collect.sh` once and runs it with `exec("sh", ["-c", script], { on: machine, timeout: 15000 })` on each machine whose layout is not `unavailable`.
- `collect.sh` prints one JSON array of `{ provider, profile, account: { id, email, type, tier }, active, updated_at, windows: [{ minutes, pct, resets_at }] }`.
  - **Claude**: every `~/.cache/herdr-limits/claude-*.json` written by `statusline.sh`, grouped by account id. The newest reading with `rate_limits` gives the numbers. The account in `~/.claude.json` `oauthAccount` is `active`.
  - **Codex**: the newest non-null `rate_limits` from the 10 most recent `~/.codex/sessions/**/rollout-*.jsonl` of the last 8 days (`primary` = 300 min, `secondary` = 10080 min, `plan_type`).
- `merge()` in `logic.js` keeps the freshest windows per `provider:account.id`, so an account used on several machines shows the same numbers everywhere. Codex has no account id, so it is keyed by `machine:profile`.
- Running agents are counted per machine and provider from `agents()` (`app` is `claude-code` or `codex`) and attributed to the signed-in account.

## The hook

`statusline.sh` wraps the user's statusline command (its arguments). On each call it reads Claude Code's statusline JSON from stdin. When `rate_limits` differs from the last value saved for this profile, it writes `{ profile, updated_at, account, rate_limits }` to `claude-<accountUuid>.json` (temp file and `mv`). It then pipes the same input to the original command. It reads only the statusline input and `oauthAccount` from the profile's `.claude.json`.
