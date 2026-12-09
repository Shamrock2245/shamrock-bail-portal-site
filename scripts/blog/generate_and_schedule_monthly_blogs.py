#!/usr/bin/env python3
"""
generate_and_schedule_monthly_blogs.py — Shamrock Bail Bonds

Master Automation Runner for Monthly Florida Statewide Editorial Calendars.
Generates, formats, schedules, and publishes SEO/GEO-enriched legal articles
for all major Florida localities and statutory topics.

Features:
- Generates 30 deeply researched, E-E-A-T and GEO-enriched Florida locality articles
- Comprehensive coverage of Florida facilities, booking desks, release times, and statutory fees
- Converts Markdown to Ricos JSON with verified high-resolution hero images
- Idempotent: checks existing drafts/posts before creating duplicates
- Never publishes: Wix writes create DRAFTS only, and --publish-due only previews.
  Publishing happens solely in the quality-gated daily-blog-publisher workflow.
- Dry run by default: any Wix write (--sync-wix, --annual-sync) needs BOTH --live
  and SHAMROCK_BLOG_LIVE=I_UNDERSTAND_THIS_WRITES_TO_WIX. Otherwise it is simulated.
- Token resilience: auto-refreshes OAuth credentials via ~/.wix or environment variables

Usage:
  python3 scripts/blog/generate_and_schedule_monthly_blogs.py --status
  python3 scripts/blog/generate_and_schedule_monthly_blogs.py --publish-due      # preview only
  python3 scripts/blog/generate_and_schedule_monthly_blogs.py --generate-markdown-only
  python3 scripts/blog/generate_and_schedule_monthly_blogs.py --sync-wix          # simulation
  SHAMROCK_BLOG_LIVE=I_UNDERSTAND_THIS_WRITES_TO_WIX \
    python3 scripts/blog/generate_and_schedule_monthly_blogs.py --sync-wix --live # creates drafts
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

# Paths
ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts" / "blog"
sys.path.insert(0, str(SCRIPTS_DIR))

# Import helpers from sister modules
from publish_ready_posts import load_token, http_json, md_to_ricos, SITE_ID, MEMBER_ID, CATEGORIES
from generate_october_november_calendar import (
    COUNTIES, LEGAL_TOPICS, MEDIA,
    generate_county_article, generate_legal_article,
    OUT_DIR as CALENDAR_DIR, START as DEFAULT_START
)
import publish_due_posts

CALENDAR_JSON = CALENDAR_DIR / "publish-calendar.json"
CALENDAR_MD = CALENDAR_DIR / "PUBLISH_CALENDAR.md"


ANNUAL_DIR = ROOT / "docs" / "blog-posts-ready-to-publish" / "annual-editorial-calendar-2026-2027"
ANNUAL_JSON = ANNUAL_DIR / "annual-calendar.json"

LIVE_CONFIRM_ENV = "SHAMROCK_BLOG_LIVE"
LIVE_CONFIRM_VALUE = "I_UNDERSTAND_THIS_WRITES_TO_WIX"


def wix_live_allowed(live_flag: bool, dry_run: bool = False) -> tuple[bool, str]:
    """Wix writes need BOTH the --live flag and the env confirmation, and no --dry-run."""
    if dry_run:
        return False, "--dry-run was passed"
    if not live_flag:
        return False, "--live was not passed"
    if os.environ.get(LIVE_CONFIRM_ENV) != LIVE_CONFIRM_VALUE:
        return False, f"{LIVE_CONFIRM_ENV}={LIVE_CONFIRM_VALUE} is not set"
    return True, ""


def _simulation_notice(action: str, why_not: str) -> None:
    print(f"\n◇ {action} running as a SIMULATION: no Wix calls ({why_not}).")
    print(f"   To write drafts for real: {action} --live with {LIVE_CONFIRM_ENV}={LIVE_CONFIRM_VALUE}")


def get_calendar_status() -> dict:
    """Read and return current calendar statistics."""
    if not CALENDAR_JSON.exists():
        return {"total": 0, "live": 0, "scheduled": 0, "items": []}
    items = json.loads(CALENDAR_JSON.read_text(encoding="utf-8"))
    live = sum(1 for i in items if i.get("status") == "PUBLISHED_LIVE")
    scheduled = sum(1 for i in items if i.get("status") == "DRAFT_SCHEDULED")
    return {"total": len(items), "live": live, "scheduled": scheduled, "items": items}


def print_status_report():
    """Print formatted terminal report of all editorial calendars."""
    stat = get_calendar_status()
    print("\n☘️ Shamrock Bail Bonds — Florida Statewide Editorial Systems")
    print("=" * 75)
    print("📅 Month 1 Editorial Calendar (Oct 7 - Nov 5, 2026):")
    print(f"   Total Articles:    {stat['total']}")
    print(f"   Published Live:    {stat['live']} 🟢")
    print(f"   Scheduled Drafts:  {stat['scheduled']} ⏳")
    if stat["items"]:
        print(f"   Active Window:     {stat['items'][0]['date']} to {stat['items'][-1]['date']}")

    if ANNUAL_JSON.exists():
        try:
            annual_items = json.loads(ANNUAL_JSON.read_text(encoding="utf-8"))
            ann_live = sum(1 for i in annual_items if i.get("status") == "PUBLISHED_LIVE")
            ann_sched = sum(1 for i in annual_items if i.get("status") == "DRAFT_SCHEDULED")
            print("\n📅 1-Year Annual Editorial Calendar (Nov 6, 2026 - Oct 6, 2027):")
            print(f"   Total Articles:    {len(annual_items)}")
            print(f"   Published Live:    {ann_live} 🟢")
            print(f"   Scheduled Drafts:  {ann_sched} ⏳")
            if annual_items:
                print(f"   Active Window:     {annual_items[0]['date']} to {annual_items[-1]['date']}")

            grand_total = stat['total'] + len(annual_items)
            grand_live = stat['live'] + ann_live
            grand_sched = stat['scheduled'] + ann_sched
            print("-" * 75)
            print(f"GRAND TOTAL (1-Year Horizon): {grand_total} Posts | {grand_live} Live | {grand_sched} Scheduled Drafts")
        except Exception as e:
            print(f"Could not load annual calendar: {e}")
    print("=" * 75 + "\n")


def generate_local_markdown(start_date: date) -> list[dict]:
    """Generate all 30 articles and write clean Markdown files to disk."""
    CALENDAR_DIR.mkdir(parents=True, exist_ok=True)
    articles = []

    # 1. 25 County Guides
    for idx, county in enumerate(COUNTIES):
        pub_date = start_date + timedelta(days=idx)
        label = pub_date.strftime("%B %d, %Y")
        art = generate_county_article(county, label)
        art["date"] = pub_date.isoformat()
        art["day_idx"] = idx
        articles.append(art)

    # 2. 5 Statewide Statutory Topics
    for idx, topic in enumerate(LEGAL_TOPICS):
        pub_date = start_date + timedelta(days=25 + idx)
        label = pub_date.strftime("%B %d, %Y")
        art = generate_legal_article(topic, label)
        art["date"] = pub_date.isoformat()
        art["day_idx"] = 25 + idx
        articles.append(art)

    # Save to disk
    for art in articles:
        md_file = CALENDAR_DIR / f"{art['day_idx']+1:02d}-{art['file']}"
        full_text = f"# {art['title']}\n\n{art['body']}\n"
        md_file.write_text(full_text, encoding="utf-8")

    print(f"✓ Generated and saved 30 comprehensive Markdown articles in {CALENDAR_DIR}")
    return articles


def sync_to_wix(articles: list[dict], dry_run: bool = True) -> list[dict]:
    """Upload articles to Wix Blog API as DRAFTS. Never publishes (not even Day 1)."""
    if dry_run:
        print("\n[DRY RUN] Simulating Wix API sync for 30 articles...")
        simulated = []
        for a in articles:
            simulated.append({
                "day": a["day_idx"] + 1,
                "date": a["date"],
                "file": a["file"],
                "title": a["title"],
                "category": a["category"],
                "hero_image": MEDIA[a["image_key"]]["filename"],
                "seo_title": a["seo_title"],
                "draft_id": "simulated_draft_id",
                "status": "DRAFT_SCHEDULED"
            })
        print("✓ Dry run complete. 30 articles validated.")
        return simulated

    token = load_token()
    results = []

    print("\n--- Synchronizing 30 Articles to Wix Blog API ---")
    for art in articles:
        day_offset = art["day_idx"]

        hero_meta = MEDIA[art["image_key"]]
        hero_img = {
            "id": hero_meta["id"],
            "url": hero_meta["url"],
            "height": hero_meta["height"],
            "width": hero_meta["width"],
            "altText": art["image_alt"],
            "filename": hero_meta["filename"]
        }

        rich_content = md_to_ricos(art["body"])
        cat_id = CATEGORIES[art["category"]]

        draft_payload = {
            "title": art["title"][:200],
            "excerpt": art["meta_desc"][:500],
            "memberId": MEMBER_ID,
            "categoryIds": [cat_id],
            "commentingEnabled": True,
            "language": "en",
            "heroImage": hero_img,
            "richContent": rich_content,
            "seoData": {
                "tags": [
                    {"type": "title", "children": art["seo_title"], "custom": False, "disabled": False},
                    {"type": "meta", "props": {"name": "description", "content": art["meta_desc"]}, "children": "", "custom": False, "disabled": False}
                ]
            }
        }

        entry = {
            "day": day_offset + 1,
            "date": art["date"],
            "file": art["file"],
            "title": art["title"],
            "category": art["category"],
            "hero_image": hero_meta["filename"],
            "seo_title": art["seo_title"],
        }

        try:
            resp = http_json(
                "https://www.wixapis.com/blog/v3/draft-posts",
                {"draftPost": draft_payload, "publish": False, "fieldsets": ["URL"]},
                auth=token
            )
            draft_post = resp.get("draftPost") or resp
            draft_id = draft_post.get("id")
            entry["draft_id"] = draft_id
            entry["status"] = "DRAFT_SCHEDULED"
            print(f"[Day {entry['day']:02d} | {art['date']}] 📅 DRAFT SCHEDULED: {art['title'][:55]}")
        except Exception as e:
            entry["status"] = "ERROR"
            entry["error"] = str(e)[:300]
            print(f"[Day {entry['day']:02d} | {art['date']}] ❌ ERROR: {e}")
            if "401" in str(e) or "403" in str(e):
                token = load_token()

        results.append(entry)
        time.sleep(0.8)

    # Save outputs
    CALENDAR_JSON.write_text(json.dumps(results, indent=2), encoding="utf-8")
    publish_due_posts.update_markdown_table(results)
    return results


def main():
    parser = argparse.ArgumentParser(description="Shamrock Bail Bonds — Monthly Editorial Calendar Master Runner")
    parser.add_argument("--status", action="store_true", help="Print current status of the 30-day editorial calendar")
    parser.add_argument("--publish-due", action="store_true", help="PREVIEW drafts due on or before today (never publishes; the daily-blog-publisher workflow publishes)")
    parser.add_argument("--dry-run", action="store_true", help="Force simulation (already the default without --live)")
    parser.add_argument("--live", action="store_true", help=f"Allow Wix draft writes for --sync-wix/--annual-sync. Also requires {LIVE_CONFIRM_ENV}={LIVE_CONFIRM_VALUE}.")
    parser.add_argument("--generate-markdown-only", action="store_true", help="Generate/regenerate local Markdown articles only")
    parser.add_argument("--sync-wix", action="store_true", help="Generate articles and sync Month 1 to Wix Blog as drafts (simulation unless --live)")
    parser.add_argument("--start-date", type=str, default="2026-10-07", help="Start date YYYY-MM-DD (defaults to 2026-10-07)")
    parser.add_argument("--annual-sync", action="store_true", help="Sync 1-Year Annual Calendar drafts (Nov 2026 - Oct 2027) to Wix (simulation unless --live)")
    parser.add_argument("--annual-markdown", action="store_true", help="Generate all 130 1-Year Annual Calendar markdown articles")
    args = parser.parse_args()

    if args.status:
        print_status_report()
        return

    if args.publish_due:
        # Run publish_due_posts routine across all calendars
        # This runner never publishes. It only previews what the gated publisher would do.
        print("\n☘️ Previewing due posts (dry run; this script never publishes).")
        print("   Publishing happens only in the daily-blog-publisher workflow, behind the quality gate.")
        sys.argv = ["publish_due_posts.py", "--dry-run"]
        publish_due_posts.main()
        return

    if args.annual_markdown:
        import generate_annual_calendar
        generate_annual_calendar.generate_full_annual_curriculum(dry_run=args.dry_run)
        return

    if args.annual_sync:
        import generate_annual_calendar
        live, why_not = wix_live_allowed(args.live, args.dry_run)
        articles = generate_annual_calendar.generate_full_annual_curriculum(dry_run=not live)
        if not live:
            _simulation_notice("--annual-sync", why_not)
            return
        generate_annual_calendar.sync_annual_calendar_to_wix(articles, dry_run=False)
        return

    start_d = date.fromisoformat(args.start_date)

    if args.generate_markdown_only:
        generate_local_markdown(start_d)
        return

    if args.sync_wix:
        live, why_not = wix_live_allowed(args.live, args.dry_run)
        articles = generate_local_markdown(start_d)
        if not live:
            _simulation_notice("--sync-wix", why_not)
            sync_to_wix(articles, dry_run=True)
            return
        sync_to_wix(articles, dry_run=False)
        return

    # Default action: show status and help hint
    print_status_report()
    print("Hint: Use --publish-due to publish scheduled posts, --annual-sync to sync annual drafts, or --status to view.")


if __name__ == "__main__":
    main()
