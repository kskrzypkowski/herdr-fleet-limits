#!/usr/bin/env python3
"""Install the fleet-limits statusline hook for Claude Code on this machine.

Copies mods/fleet-limits/statusline.sh to ~/.local/share/herdr-limits/ and wraps the statusLine
command in ~/.claude/settings.json (or $CLAUDE_CONFIG_DIR/settings.json) with it, keeping your
current statusline as its arguments. Backs settings.json up first. Running it again changes nothing.
Sessions started before this keep their old statusline until restarted.

  python3 install-hook.py            install
  python3 install-hook.py --remove   restore the original statusline command
"""
import json, os, shutil, sys, time

here = os.path.dirname(os.path.abspath(__file__))
hook = os.path.expanduser("~/.local/share/herdr-limits/statusline.sh")
settings = os.path.join(os.environ.get("CLAUDE_CONFIG_DIR") or os.path.expanduser("~/.claude"), "settings.json")
prefix = f'sh "{hook}"'

d = json.load(open(settings)) if os.path.exists(settings) else {}
sl = d.get("statusLine") or {}
cmd = sl.get("command", "")

if "--remove" in sys.argv:
    if not cmd.startswith(prefix):
        sys.exit("the hook is not installed")
    rest = cmd[len(prefix):].strip()
    if rest:
        d["statusLine"] = {**sl, "command": rest}
    else:
        d.pop("statusLine", None)
else:
    os.makedirs(os.path.dirname(hook), exist_ok=True)
    shutil.copy(os.path.join(here, "mods/fleet-limits/statusline.sh"), hook)
    if cmd.startswith(prefix):
        sys.exit(print("hook updated; settings already wired") or 0)
    d["statusLine"] = {**sl, "type": "command", "command": f"{prefix} {cmd}".rstrip()}

if os.path.exists(settings):
    shutil.copy2(settings, f"{settings}.bak-herdr-limits-{time.strftime('%Y%m%d-%H%M%S')}")
os.makedirs(os.path.dirname(settings), exist_ok=True)
tmp = settings + ".tmp"
with open(tmp, "w") as f:
    json.dump(d, f, indent=2, ensure_ascii=False)
    f.write("\n")
os.replace(tmp, settings)
print("statusLine:", (d.get("statusLine") or {}).get("command", "(none)"))
