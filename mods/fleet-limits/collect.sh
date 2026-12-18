#!/bin/sh
# Prints this machine's subscription limits as JSON for the fleet-limits Herdr mod. main.js runs it
# with `sh -c` on every machine, so nothing needs installing there except jq (and, for Claude,
# statusline.sh as Claude Code's statusLine).
# [{provider, profile, active, account: {id, email, type, tier} | null, updated_at, windows: [{label, minutes, pct, resets_at}]}]
# Claude: one row per account statusline.sh saved (Claude Code's rate_limits), plus the account signed
#   in on the default profile now (windows empty until its first save); `active` marks signed-in ones.
# Codex: the newest token_count rate_limits in the 10 most recent session logs of the last 8 days.
# Reads no credentials.

PATH="$PATH:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin"
command -v jq >/dev/null 2>&1 || { echo "jq is not installed on $(hostname)" >&2; exit 1; }
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/herdr-limits"

claude() {
  {
    # The account signed in on the default profile now.
    [ -f "$HOME/.claude.json" ] && jq -c --arg p "$HOME/.claude" '
      .oauthAccount // empty
      | {profile: $p, active: true, account: {id: .accountUuid, email: .emailAddress, type: .organizationType,
         tier: (.userRateLimitTier // .organizationRateLimitTier)}}' "$HOME/.claude.json" 2>/dev/null
    # One saved file per account (statusline.sh), signed in or not.
    cat "$CACHE"/claude-*.json 2>/dev/null
  } | jq -cs '
    def win($l; $m): if . == null then empty
      else {label: $l, minutes: $m, pct: .used_percentage, resets_at: .resets_at} end;
    # One row per account: its saved numbers, marked active when it is signed in on a profile now.
    group_by(.account.id // .profile)[]
    | (map(select(.rate_limits)) | max_by(.updated_at)) as $saved
    | (map(select(.active)) | first) as $now
    | ($saved // $now)
    | {provider: "claude", profile: ($now.profile // .profile), account: ($now.account // .account),
       active: ($now != null), updated_at: (.updated_at // null),
       windows: [(.rate_limits.five_hour | win("5h"; 300)), (.rate_limits.seven_day | win("7d"; 10080))]}'
}

codex() {
  home="${CODEX_HOME:-$HOME/.codex}"
  [ -d "$home/sessions" ] || return 0
  # shortcut: assumes no spaces in session paths (Codex names them by date), fine for ~/.codex.
  for f in $(find "$home/sessions" -name 'rollout-*.jsonl' -mtime -8 2>/dev/null | xargs ls -t 2>/dev/null | head -10); do
    # Some token_count events carry rate_limits with primary null; take the last real one.
    line=$(grep '"rate_limits":{' "$f" | grep -v '"primary":null' | tail -n 1)
    [ -n "$line" ] || continue
    printf '%s' "$line" | jq -c --arg p "$home" --argjson mt "$(date -r "$f" +%s)" '
      def win: if . == null then empty else {label: (if .window_minutes < 1440 then "\(.window_minutes / 60 | floor)h" else "\(.window_minutes / 1440 | floor)d" end),
        minutes: .window_minutes, pct: .used_percent, resets_at: .resets_at} end;
      .payload.rate_limits as $r
      | {provider: "codex", profile: $p, active: true, account: {id: null, type: $r.plan_type},
         updated_at: ((.timestamp // "" | sub("\\.[0-9]+"; "") | fromdateiso8601?) // $mt),
         windows: [($r.primary | win), ($r.secondary | win)]}'
    return 0
  done
}

{ claude; codex; } | jq -cs .
