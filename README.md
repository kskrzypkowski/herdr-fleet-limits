<p align="center">
  <img src="docs/banner.png" alt="Fleet Limits: Claude and Codex subscription limits for every machine, in the Herdr sidebar" width="100%">
</p>

<p align="center">
  <a href="https://herdr.dev/mods"><img alt="Herdr mod" src="https://img.shields.io/badge/Herdr-mod-7ecc8c?style=flat-square"></a>
  <img alt="Claude Code" src="https://img.shields.io/badge/Claude%20Code-5h%20%2F%207d-d97757?style=flat-square">
  <img alt="Codex" src="https://img.shields.io/badge/Codex-5h%20%2F%207d-444?style=flat-square">
  <img alt="Local files only" src="https://img.shields.io/badge/network-none-2ea44f?style=flat-square">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square"></a>
</p>

You run agents on your laptop and on a server or two. Each has its own Claude or Codex subscription, and each subscription has a 5-hour and a weekly limit. **Fleet Limits** puts all of them in one [Herdr](https://herdr.dev) sidebar panel: one section per machine, one line per account, with bars that turn amber and then red as they fill.

<p align="center">
  <img src="docs/panel.png" alt="Fleet Limits panel" width="420">
</p>

## Features

| | |
|---|---|
| 🖥️ **Every machine** | This computer and every machine in `hc machine ls`, read over Herdr's own connection. Nothing to install on the servers except a statusline hook. |
| 👤 **Per account, not per machine** | An account used on two machines shows the same, freshest numbers on both. Switch a machine to another Claude account, and each account keeps its own numbers. |
| 💤 **Standby accounts** | An account that is not signed in right now stays in the list, dimmed, with its last numbers. That is handy with [Claude Switch](https://github.com/kskrzypkowski/herdr-claude-switch). |
| 📈 **Pace** | Hover a line: plan, e-mail, reset times, and *On pace*, *Ahead of pace (40 % expected)* or *Runs out in 1h 20m*. |
| 🔒 **No network, no credentials** | Reads only local files that Claude Code and Codex write themselves. Nothing is sent anywhere. |
| 🪶 **Small** | `sh` + `jq` on each machine; the panel scrolls when you make it small. |

## How it works

```mermaid
flowchart LR
  subgraph M["each machine"]
    CC["Claude Code"] -- "statusline JSON (rate_limits)" --> H["statusline.sh<br/>(wraps your statusline)"]
    H --> C[("~/.cache/herdr-limits/<br/>claude-&lt;account&gt;.json")]
    X["Codex sessions<br/>~/.codex/sessions"] --> K["collect.sh"]
    C --> K
  end
  K -- "Herdr exec({on}) every 60 s" --> P["Fleet Limits panel"]
```

| Agent | Source |
|---|---|
| Claude Code | The `rate_limits` field Claude Code passes to its [statusline](https://code.claude.com/docs/en/statusline) after every answer (Pro, Max and Team plans). `statusline.sh` wraps your statusline command. It saves that field with the profile's `oauthAccount` (id, e-mail, plan) to `~/.cache/herdr-limits/claude-<accountUuid>.json`, then runs your original statusline with the same input. |
| Codex | `rate_limits` in the `token_count` events of `~/.codex/sessions/**/rollout-*.jsonl`, from the newest sessions of the last 8 days. |

Claude's numbers update when a Claude Code session answers. A machine where no session has answered since the hook was installed shows the account with "no numbers yet".

## Quick start

Requirements on every machine: `sh`, `jq`, and `python3` for the hook installer.

**1. The panel** (on the computer running Herdr):

```sh
git clone https://github.com/kskrzypkowski/herdr-fleet-limits
cp -R herdr-fleet-limits/mods/fleet-limits ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/fleet-limits
```

**2. Put it under the Agents list** in your layout. Herdr's shipped layouts are read-only, so clone yours first if you use one of them, then add this block after the `agents` block:

```sh
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'   # skip if your layout is already your own
```

```json
{ "id": "fleet-limits", "type": "block", "content": { "mod": "fleet-limits" }, "size": { "px": 180 } }
```

**3. The statusline hook**, on each machine that runs Claude Code, from a clone of this repo there:

```sh
python3 install-hook.py            # --remove puts your old statusline back
```

It copies `statusline.sh` to `~/.local/share/herdr-limits/` and backs up `~/.claude/settings.json`. Then it changes `statusLine.command` to `sh ~/.local/share/herdr-limits/statusline.sh <your old command>`, so your current statusline keeps working. Running it again changes nothing. For a profile in `CLAUDE_CONFIG_DIR`, run it with that variable set. Sessions that are already running keep the old statusline until you restart them.

Codex needs nothing: its session logs are read as they are.

## Pairs well with Claude Switch

[**Claude Switch**](https://github.com/kskrzypkowski/herdr-claude-switch) moves a server to your backup Claude account when the main one hits its limit, and back when it resets. Fleet Limits shows both accounts: the active one on top, the standby one dimmed. Claude Switch also reads this mod's cache for the active account's numbers.

<p align="center">
  <img src="docs/sidebar.png" alt="Fleet Limits and Claude Switch in the Herdr sidebar" width="360">
</p>

## Tests

```sh
node mods/fleet-limits/logic.test.mjs     # merging per account, pace
sh mods/fleet-limits/switch.test.sh       # hook + collector in a temp HOME: switching accounts keeps both
```

## Credits

- Built on [**herdr-agent-limits**](https://github.com/mchlkim/herdr-agent-limits) by Michael Kim (MIT). The panel layout, the cell and bar design, the colors and `refresh.svg` come from it. New here: the data path, grouping by machine and account, and the standby rows. The data path is a statusline cache and `collect.sh` per machine over `exec({on})`, instead of calls to the providers' usage endpoints. That copyright notice is kept in [LICENSE](LICENSE).
- The pace line follows [**CodexBar**](https://github.com/steipete/CodexBar) by Peter Steinberger (MIT). Only the idea is used; no code is copied.
- `refresh.svg` is a [Lucide](https://lucide.dev) icon (ISC), see [NOTICE](NOTICE).

## License

MIT, see [LICENSE](LICENSE).
