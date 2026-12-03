# YouTube-Shorts

Daily animated "crazy facts" Shorts.

- `make_short.py` – renders a 1080x1920 Short from a story JSON (Piper neural voice, animated emoji scenes, kinetic captions, music and sound effects).
- `stories/` – one JSON per video (title, description, tags, scenes).
- `videos/` – rendered videos, served publicly so Metricool can pick them up.
- `MARKETING_LOOP.md` – the 36-agent marketing team (6 teams × 6 agents in `.claude/agents/`):
  trends → script → fact check → render → approval (Metricool draft) → comments → analytics loop.
  Run it with `/marketing-loop` in Claude Code. Settings: `marketing/config.json`.
- `tools/trend_scout.py` – most viewed Shorts in YouTube hashtag feeds right now.

## Setup

```bash
sudo apt-get install -y fonts-noto-color-emoji ffmpeg
pip install piper-tts numpy pillow
mkdir -p voices && curl -sL https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-us-ryan-high.tar.gz | tar xz -C voices
```

## Render

```bash
python3 make_short.py stories/2026-11-09-emu-war.json videos/2026-11-09-emu-war.mp4
```
