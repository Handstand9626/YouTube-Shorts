#!/usr/bin/env bash
# Publish rendered videos on the orphan branch "media" (only the videos of the latest call are kept,
# so the repository does not grow every day). Prints one public raw URL per video for Metricool.
# Usage: ./publish_video.sh videos/2026-11-10-something.mp4 [videos/another.mp4 ...]
set -euo pipefail
[ $# -ge 1 ] || { echo "usage: $0 video.mp4 [video2.mp4 ...]" >&2; exit 1; }
REPO_URL="$(git -C "$(dirname "$0")" remote get-url origin)"
TMP="$(mktemp -d)"
for VIDEO in "$@"; do cp "$VIDEO" "$TMP/$(basename "$VIDEO")"; done
cd "$TMP"
git init -q -b media
git add -- *.mp4
git -c user.name="youtube-shorts-bot" -c user.email="bot@users.noreply.github.com" commit -q -m "Media: $*"
git push -q -f "$REPO_URL" media:media
for VIDEO in "$@"; do echo "https://raw.githubusercontent.com/Handstand9626/youtube-shorts/media/$(basename "$VIDEO")"; done
