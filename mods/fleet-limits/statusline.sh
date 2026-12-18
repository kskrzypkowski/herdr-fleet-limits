#!/bin/sh
# Claude Code statusLine wrapper for the fleet-limits Herdr mod.
# Claude Code hands its statusline the account's rate_limits (5h / 7d) after every answer; this
# saves them, with the account of the profile it runs under, to
# ~/.cache/herdr-limits/claude-<accountUuid>.json (one file per account, so switching accounts
# keeps each one's last numbers). Any arguments are the original statusline command,
# run with the same input, so the existing statusline keeps working:
#   "statusLine": { "type": "command",
#     "command": "sh ~/.local/share/herdr-limits/statusline.sh node ~/.claude/hooks/gsd-statusline.js" }
# Reads no credentials: only Claude Code's statusline input and oauthAccount from .claude.json.

PATH="$PATH:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin"
input=$(cat)

if command -v jq >/dev/null 2>&1; then
  rl=$(printf '%s' "$input" | jq -c '.rate_limits // empty' 2>/dev/null)
  if [ -n "$rl" ]; then
    profile="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
    cache="${XDG_CACHE_HOME:-$HOME/.cache}/herdr-limits"
    slug=$(printf '%s' "$profile" | tr '/ ' '__')
    # The statusline repeats the last answer's numbers on every redraw: act only when this
    # profile's numbers change (a switched account changes them too), so redraws stay cheap and
    # updated_at says when the value was seen.
    last="$cache/last-$slug.json"
    if [ "$rl" != "$(cat "$last" 2>/dev/null)" ]; then
      cfg="$HOME/.claude.json"
      [ -n "$CLAUDE_CONFIG_DIR" ] && cfg="$CLAUDE_CONFIG_DIR/.claude.json"
      account=$(jq -c '.oauthAccount // null | if . == null then null else
          {id: .accountUuid, email: .emailAddress, type: .organizationType,
           tier: (.userRateLimitTier // .organizationRateLimitTier)} end' "$cfg" 2>/dev/null)
      id=$(printf '%s' "$account" | jq -r '.id // empty' 2>/dev/null)
      # One file per account, so switching accounts on a profile keeps each one's numbers.
      file="$cache/claude-${id:-$slug}.json"
      mkdir -p "$cache"
      if jq -nc --argjson rl "$rl" --argjson account "${account:-null}" --arg p "$profile" --argjson now "$(date +%s)" \
          '{profile: $p, updated_at: $now, account: $account, rate_limits: $rl}' >"$file.$$" 2>/dev/null; then
        mv -f "$file.$$" "$file"
        printf '%s' "$rl" >"$last"
      else
        rm -f "$file.$$"
      fi
    fi
  fi
fi

if [ "$#" -gt 0 ]; then
  printf '%s' "$input" | "$@"
fi
