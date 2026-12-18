#!/bin/sh
# sh switch.test.sh: switching accounts on one profile keeps each account's numbers in its own row.
set -e
cd "$(dirname "$0")"
T=$(mktemp -d) # temp HOME, removed below
acct() { printf '{"oauthAccount":{"accountUuid":"%s","organizationType":"claude_max"}}' "$1" >"$T/.claude.json"; }
rl() { printf '{"rate_limits":{"five_hour":{"used_percentage":%s,"resets_at":1897014841}}}' "$1"; }
acct main; rl 90 | HOME=$T sh statusline.sh
acct backup; rl 10 | HOME=$T sh statusline.sh
got=$(HOME=$T sh collect.sh | jq -c '[.[] | select(.provider == "claude") | [.account.id, .active, .windows[0].pct]] | sort')
rm -r "$T"
[ "$got" = '[["backup",true,10],["main",false,90]]' ] || { echo "FAIL: $got"; exit 1; }
echo "switch ok"
