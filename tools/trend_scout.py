"""List the most viewed YouTube Shorts currently in hashtag feeds (what is viral right now).

Usage: python3 tools/trend_scout.py [--per-tag 40] [--top 25] [--all-languages] facts didyouknow science ...
Prints JSON sorted by views: tag, title, views, url.
Needs network access to www.youtube.com (metadata only, no video download).
By default keeps only titles that look English (mostly ASCII letters), because the channel is English.
"""
import argparse, json, subprocess, sys


def feed(tag, n):
    url = f"https://www.youtube.com/hashtag/{tag.lstrip('#')}/shorts"
    cmd = [sys.executable, "-m", "yt_dlp", "--no-warnings", "--flat-playlist", "--ignore-errors",
           "--playlist-end", str(n), "--print", "%(.{id,title,view_count})j", url]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    return [json.loads(line) for line in out.splitlines() if line.startswith("{")]


def looks_english(title):
    letters = [c for c in title if c.isalpha()]
    return bool(letters) and sum(c.isascii() for c in letters) / len(letters) > 0.9


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-tag", type=int, default=40)
    ap.add_argument("--top", type=int, default=25)
    ap.add_argument("--all-languages", action="store_true")
    ap.add_argument("tags", nargs="+")
    a = ap.parse_args()
    seen, rows = set(), []
    for tag in a.tags:
        for v in feed(tag, a.per_tag):
            title = v.get("title") or ""
            if v["id"] in seen or not v.get("view_count"):
                continue
            if not a.all_languages and not looks_english(title):
                continue
            seen.add(v["id"])
            rows.append(dict(tag=tag, title=title, views=v["view_count"],
                             url=f"https://www.youtube.com/shorts/{v['id']}"))
    rows.sort(key=lambda r: r["views"], reverse=True)
    print(json.dumps(rows[: a.top], indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
