# The marketing loop – 36 agents, 0 employees

"Run the marketing loop" = follow this file. The team: 6 teams × 6 agents, defined in
`.claude/agents/` (one file per agent). Settings: `marketing/config.json`.
Nothing is sold. The team only makes and uploads our own English "crazy facts" Shorts on
YouTube + TikTok, and nothing goes live until the owner approves it (when `approval` is `"draft"`).

```
 Research ──► Content ──► Approval (you) ──► Publish ──► Community
    ▲                                                        │
    └──────────── The Loop ◄──────── Growth ◄────────────────┘
```

| Team | Agents |
|---|---|
| Research | trend-scout, audience-listener, comment-miner, competitor-watch, script-writer, fact-checker |
| Content | visual-designer, cover-designer, voiceover, video-editor, brand-check, approval-desk |
| Publish | scheduler, youtube-poster, tiktok-poster, title-hashtags, first-comment, upload-check |
| Community | comment-replier, faq-builder, question-collector, spam-guard, pin-comment, escalation |
| The Loop | post-analyst, views-tracker, hook-analyst, weekly-report, idea-bank, loop-feeder |
| Growth | series-planner, hook-tester, best-time, format-lab, playlist-sorter, channel-health |

## How to run (orchestrator = you, the main Claude session)

**Lean mode (default, `"mode": "lean"` in config):** do NOT start subagents. You play all 36 roles
yourself, in the order below, following each agent file in `.claude/agents/` briefly. Keep it cheap:
one trend_scout.py call (max 3 tags, `--per-tag 25`), few WebSearch calls, skip Competitor Watch when
`competitors` is empty, skip Community when Windsor is not connected, Monday-only roles only on Mondays.
Only with `"mode": "team"` start the agents as subagents as described next.

Start each agent with the Agent tool (`subagent_type` = the agent's name). Agents in the same
step are independent: start them in ONE message so they run in parallel. Give each agent today's
date and the paths it needs. Agents marked *(inline)* are tiny: do them yourself instead of
starting a subagent, following their file in `.claude/agents/`. Keep going if an optional agent
reports "NOT CONNECTED"; list it on the morning page.

0. **Setup + duplicate check.** `mkdir -p marketing/work`. Do AUTOMATION.md step 1 (fonts, ffmpeg,
   `python3 -m pip install piper-tts numpy pillow yt-dlp`, Piper voice). Metricool
   `getScheduledPosts` for today: slots that already have a YouTube post (draft or scheduled) are
   filled. If all `slots` are filled, skip steps 2–4 (still do 1, 5, 6, 7).
1. **The Loop (look back first).** Parallel: `post-analyst`, `views-tracker`, `upload-check`.
   Then `hook-analyst`, then *(inline)* `idea-bank`, `loop-feeder`. Mondays also `weekly-report`,
   `best-time` and `format-lab`.
2. **Research.** Parallel: `trend-scout`, `audience-listener`, `competitor-watch`.
   Then *(inline)* `comment-miner`. Then `script-writer` (one story per free slot),
   *(inline)* `hook-tester`, then `fact-checker`.
3. **Content.** *(inline)* `visual-designer`, `title-hashtags`, `first-comment`, `youtube-poster`,
   `tiktok-poster`, `voiceover`. Then `video-editor` (renders all), then `brand-check`.
   If brand-check fails a video: fix and re-render (max 2 rounds); if it still fails, drop it and
   say so — never upload a broken or unverified video. Then *(inline)* `cover-designer`.
4. **Approval Desk.** `approval-desk` (commit stories to main + push, `./publish_video.sh` with all
   of today's videos in ONE call, one Metricool post per video and slot; `draft: true` when
   `approval` is "draft"). *(inline)* `scheduler` rules apply: never two posts in one slot.
5. **Community.** Parallel: `comment-replier`, `spam-guard`. Then *(inline)* `faq-builder`,
   `question-collector`, `pin-comment`, `escalation`.
6. **Growth.** *(inline)* `series-planner`, `channel-health`, `playlist-sorter`.
7. **Morning page.** Write `marketing/morning/YYYY-MM-DD.md` (format below), commit
   `marketing/` (not `marketing/work/`) to main and push. End your reply with the same page
   in German.

## Morning page format (German, max ~25 lines)

```
Guten Morgen. ☕  (<Datum>)

⚠️ Braucht dich: <escalations, failures – or "nichts">

Was lief: <best video yesterday: title – views (network)>, gesamt <views> Views, <+/-followers>
Wartet auf deine Freigabe (Metricool-App → Entwurf → „Planen“):
  13:00  <title>  <plannerUrl>
  19:00  <title>  <plannerUrl>
Kommentare: <n beantwortet / n Entwürfe>, Top-Frage: <...>
Trend heute: <1 line>
Als Nächstes: <next 3 ideas from the idea bank>
Nicht verbunden: <agents that reported NOT CONNECTED>
```

Rules: English for everything published; German only for the morning page. Never invent numbers:
if analytics are empty, say "noch keine Daten".
