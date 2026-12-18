# Fleet Limits

A [Herdr](https://herdr.dev) mod: subscription limits of your coding agents on **every machine Herdr knows**, this computer and each `hc machine ls` machine, in one sidebar panel under the Agents list.

![Fleet Limits](preview.png)

- One section per machine, one line per subscription: each Claude account and Codex, with the 5-hour and weekly windows as bars, colored green, amber from 50 %, red from 80 %.
- Numbers belong to the **account**, not to the machine. An account used on two machines shows its freshest numbers on both. If you switch a machine to another Claude account, each account keeps its own last numbers: the panel shows the signed-in one first and the other as *Standby*, dimmed.
- Hovering over a line opens a card with the plan (Pro, Max 5x, Team…), the account's e-mail, each window's reset time and a pace line in the style of CodexBar: *On pace*, *Ahead of pace (40 % expected)* or *Runs out in 1h 20m*. The card also shows how many agents use the account and how old the numbers are.
- It refreshes every 60 s while the window is visible, and when you press ↻. The list scrolls when you make the block small.

## Where the numbers come from

Everything is read from local files on each machine. Nothing is fetched from Anthropic or OpenAI, and no credential is read.

| Agent | Source |
|---|---|
| Claude Code | The `rate_limits` field Claude Code passes to its [statusline](https://code.claude.com/docs/en/statusline) after every answer (Pro, Max and Team plans). `statusline.sh` wraps your statusline command, saves that field with the profile's `oauthAccount` (id, e-mail, plan) to `~/.cache/herdr-limits/claude-<accountUuid>.json`, and then runs your original statusline with the same input. |
| Codex | `rate_limits` in the `token_count` events of `~/.codex/sessions/**/rollout-*.jsonl`, from the newest sessions of the last 8 days. |

`collect.sh` runs on each machine through Herdr's `exec({on})` with `sh` and `jq`, and prints one JSON array. The panel merges what all machines report.

Claude's numbers update only when a Claude Code session answers. A machine where no session has answered since the hook was installed shows the account with "no numbers yet".

## Install

Requirements on every machine: `sh`, `jq`, and `python3` for the hook installer.

1. Copy the mod and check it:

   ```sh
   cp -R mods/fleet-limits ~/.config/herdr-app/mods/
   herdr-app check ~/.config/herdr-app/mods/fleet-limits
   ```

2. Put it under the Agents list in your layout. Herdr's own layouts are read-only, so clone yours first if you use one of them, then add this block after the `agents` block:

   ```sh
   herdr-app do layout.clone '{"name":"main","as":"my-layout"}'   # skip if your layout is already your own
   ```

   ```json
   { "id": "fleet-limits", "type": "block", "content": { "mod": "fleet-limits" }, "size": { "px": 180 } }
   ```

3. Install the Claude statusline hook **on each machine** that runs Claude Code, from a clone of this repo there:

   ```sh
   python3 install-hook.py
   ```

   It copies `statusline.sh` to `~/.local/share/herdr-limits/`, backs up `~/.claude/settings.json`, and changes `statusLine.command` to `sh ~/.local/share/herdr-limits/statusline.sh <your old command>`. Running it again changes nothing. `python3 install-hook.py --remove` puts the old command back. For a profile in `CLAUDE_CONFIG_DIR`, run it with that variable set.

   Claude Code reads `statusLine` when a session starts, so sessions that are already running keep the old command until you restart them.

Codex needs nothing: its session logs are read as they are.

## Tests

```sh
node mods/fleet-limits/logic.test.mjs     # merging per account, pace
sh mods/fleet-limits/switch.test.sh       # hook + collector in a temp HOME: switching accounts keeps both
```

## Credits

- Built on [**herdr-agent-limits**](https://github.com/mchlkim/herdr-agent-limits) by Michael Kim (MIT). The panel layout, the cell and bar design, the colors and `refresh.svg` come from it. The parts that are new here: the data path (a statusline cache and `collect.sh` per machine over `exec({on})`, instead of calls to the providers' usage endpoints), grouping by machine and account, and the standby rows. That copyright notice is kept in [LICENSE](LICENSE).
- The pace line follows [**CodexBar**](https://github.com/steipete/CodexBar) by Peter Steinberger (MIT). Only the idea is used; no code is copied.
- `refresh.svg` is a [Lucide](https://lucide.dev) icon (ISC), see [NOTICE](NOTICE).

## License

MIT, see [LICENSE](LICENSE).
