# Design: 36-agent marketing team for the Shorts channel (2026-12-03)

## Intent
Rebuild the system from the TikTok video "A marketing team with 0 employees: 36 Claude agents doing
research, content, posting and analytics in one loop. Nothing goes live until you approve it." for
the owner's channel (Metricool brand "astryveil", YouTube + TikTok). Goal: the team finds what is
viral, makes its own version, and uploads it — automatically, with one approval tap.

## Goals / non-goals / anti-goals
- Goals: 6 teams × 6 agents like in the video; daily loop; approval before anything goes live;
  morning page (what worked, what waits for approval, what is next); learning loop from analytics.
- Non-goals: selling anything (no CRM, payment links, newsletter, booked calls); Instagram, X.
- Anti-goals: re-uploading or copying other people's videos (copyright, "reused content" penalties);
  publishing unverified facts or broken renders.

## Approaches considered
- A: 36 separate subagents, 1:1 like the video — chosen by the owner ("wie im Video").
- B: 6 team agents with 6 roles each — cheaper, same structure; recommended at first, not chosen.
- C: one long checklist without agents — cheapest, but no team and long runs get sloppy.
Chosen: A, with tiny roles done inline by the orchestrator to keep each run affordable.
The "Sales" team of the video is replaced by "Growth" (nothing is sold).

## Decisions
- Agents: `.claude/agents/*.md` (36). Orchestration: `MARKETING_LOOP.md`, slash command `/marketing-loop`.
- Trend source: `tools/trend_scout.py` (YouTube hashtag Shorts feeds via yt-dlp, metadata only;
  needs host www.youtube.com) + WebSearch + competitor channels from config.
- Production: existing `make_short.py` (Piper voice). ElevenLabs only if the owner adds a key.
- Approval: Metricool post with `draft: true`; owner taps "Schedule" in the Metricool app.
  `approval: "auto"` in config switches to direct scheduling.
- Community: YouTube comments via Windsor.ai (`reply_to_comment`, `moderate_comment`); replies are
  drafts unless `auto_reply` is true. TikTok comments need Windsor `tiktok_organic` connected.
- Schedule: one run per day at about 7:00 Europe/Berlin, 2 videos (13:00 + 19:00 slots), replacing
  the previous 2×/day auto-posting task.
- State in the repo: `marketing/` (config, idea bank, lessons, FAQ, stats, morning pages);
  `marketing/work/` is scratch and ignored.

## Left to the builder
Exact analytics metric names (Metricool/Windsor `get_fields`), wording of agent prompts, error handling.
