#!/usr/bin/env python3
"""
Automated Daily Blog Post Publisher for Shamrock Bail Bonds

Publishes scheduled draft posts from the 30-Day Florida Statewide Editorial Calendar
(Oct 7 - Nov 5, 2026) when their target date arrives.

Usage:
  python3 scripts/blog/publish_due_posts.py                  # Publish any due drafts (<= today ET)
  python3 scripts/blog/publish_due_posts.py --dry-run        # Preview due drafts without publishing
  python3 scripts/blog/publish_due_posts.py --date 2026-10-08 # Target specific date
  python3 scripts/blog/publish_due_posts.py --status         # Print current calendar status
  python3 scripts/blog/publish_due_posts.py --gate-only      # Read-only: run the quality gate on due drafts, publish nothing

Every due draft must pass the pre-publish quality gate (scripts/blog/quality_gate.py,
thresholds in quality_gate_config.json) before it is published. The gate fails
closed: a held draft stays DRAFT_SCHEDULED, its reasons are written to the
calendar row and to docs/blog-posts-ready-to-publish/quality-gate-reports/, and
the run exits non-zero after any passing posts are published. At most
publishing.max_auto_publishes_per_day calendar posts go live per America/New_York day.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

# Add scripts/blog to python path
ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts" / "blog"
sys.path.insert(0, str(SCRIPTS_DIR))

from publish_ready_posts import load_token, http_json, SITE_ID
import quality_gate as qg

SITE_HOST = "www.shamrockbailbonds.biz"
SITE_ORIGIN = f"https://{SITE_HOST}"
INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow"
INDEXNOW_KEY = "a00e3857-675a-493b-91d8-a1dbc5e7c499"
INDEXNOW_KEY_LOCATION = f"{SITE_ORIGIN}/_functions/indexnow"

CALENDARS = [
    {
        "name": "Month 1 (Oct 7 - Nov 5, 2026)",
        "json": ROOT / "docs" / "blog-posts-ready-to-publish" / "2026-10-october-november-calendar" / "publish-calendar.json",
        "md": ROOT / "docs" / "blog-posts-ready-to-publish" / "2026-10-october-november-calendar" / "PUBLISH_CALENDAR.md",
    },
    {
        "name": "Annual 2026-2027 (Nov 6, 2026 - Oct 6, 2027)",
        "json": ROOT / "docs" / "blog-posts-ready-to-publish" / "annual-editorial-calendar-2026-2027" / "annual-calendar.json",
        "md": ROOT / "docs" / "blog-posts-ready-to-publish" / "annual-editorial-calendar-2026-2027" / "ANNUAL_EDITORIAL_CALENDAR.md",
    }
]


GATE_REPORT_DIR = ROOT / "docs" / "blog-posts-ready-to-publish" / "quality-gate-reports"


def _eastern_date(iso_ts: str | None) -> date | None:
    if not iso_ts:
        return None
    try:
        from zoneinfo import ZoneInfo
        ts = datetime.fromisoformat(str(iso_ts).replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return ts.astimezone(ZoneInfo("America/New_York")).date()
    except Exception:
        return None


def calendar_posts_published_on(corpus: "qg.Corpus", manifest_ids: set[str], day: date) -> int:
    """Calendar posts Wix reports as first published on `day` (America/New_York)."""
    n = 0
    for p in corpus.posts.values():
        if p.get("source") != "published" or p.get("id") not in manifest_ids:
            continue
        if _eastern_date(p.get("firstPublishedDate")) == day:
            n += 1
    return n


def write_gate_report(report: dict, report_dir: Path = GATE_REPORT_DIR) -> Path:
    report_dir.mkdir(parents=True, exist_ok=True)
    path = report_dir / f"{report['post_id']}.json"
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def _display_path(path: Path) -> str:
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def record_gate_result(post: dict, report: dict, report_path: Path | None) -> None:
    """Keep a short, human-readable gate record on the calendar row."""
    reasons = report["failures"] if report["decision"] == qg.FAIL else report["warnings"]
    post["quality_gate"] = {
        "decision": report["decision"],
        "checked_at": report.get("checked_at"),
        "reasons": list(dict.fromkeys(f"{i['check']}: {i['message']}" for i in reasons))[:12],
        "report": _display_path(report_path) if report_path else None,
    }


def gate_due_posts(due_posts: list[dict], corpus: "qg.Corpus", drafts: dict, cfg: dict,
                   manifest_ids: set[str], today: date, link_checker=None,
                   report_dir: Path | None = GATE_REPORT_DIR, override_id: str | None = None) -> dict:
    """Decide what happens to each due post. Pure apart from writing report files.

    Returns {"publish": [...], "held": [...], "deferred": [...], "already_live": [...], "reports": [...]}.
    """
    out = {"publish": [], "held": [], "deferred": [], "already_live": [], "reports": []}
    cap = int(cfg["publishing"].get("max_auto_publishes_per_day", 1))
    used = calendar_posts_published_on(corpus, manifest_ids, today)
    for post in sorted(due_posts, key=lambda p: (p.get("date") or "", p.get("draft_id") or "")):
        did = post["draft_id"]
        live = corpus.posts.get(did)
        if live and live.get("source") == "published":
            out["already_live"].append(post)
            continue
        draft = drafts.get(did)
        if not draft:
            report = {
                "post_id": did, "title": post.get("title"), "target_date": post.get("date"), "decision": qg.FAIL,
                "checked_at": datetime.now(timezone.utc).isoformat(),
                "failures": [{"check": "structure.draft_unreadable", "severity": "fail",
                              "message": "draft could not be read from Wix, so it cannot be checked"}],
                "warnings": [], "scores": {},
            }
        else:
            draft.setdefault("target_date", post.get("date"))
            report = qg.evaluate(draft, corpus, cfg, manifest_item=post, link_checker=link_checker)
        if report["decision"] == qg.FAIL and override_id == did:
            blocking = [i for i in report["failures"] if i["check"].startswith("compliance.")
                        or i["check"] == "structure.draft_unreadable"]
            if not blocking:
                report["override"] = "manual --gate-override-id (non-compliance failures only)"
                report["decision"] = qg.WARN
                report["warnings"] = report["failures"] + report["warnings"]
                report["failures"] = []
        path = write_gate_report(report, report_dir) if report_dir else None
        record_gate_result(post, report, path)
        out["reports"].append(report)
        if report["decision"] == qg.FAIL:
            out["held"].append(post)
        elif used + len(out["publish"]) >= cap:
            out["deferred"].append(post)
        else:
            out["publish"].append(post)
    return out


def get_eastern_today() -> date:
    """Returns today's date in America/New_York (UTC-4 during EDT)."""
    utc_now = datetime.now(timezone.utc)
    from datetime import timedelta
    edt_now = utc_now - timedelta(hours=4)
    return edt_now.date()


def load_all_calendars() -> list[dict]:
    """Load items from all existing calendar manifests."""
    loaded = []
    for cal in CALENDARS:
        if cal["json"].exists():
            items = json.loads(cal["json"].read_text(encoding="utf-8"))
            for it in items:
                it["_cal_name"] = cal["name"]
                it["_cal_json"] = cal["json"]
                it["_cal_md"] = cal["md"]
            loaded.append({"meta": cal, "items": items})
    return loaded


def save_calendar_manifest(cal_entry: dict):
    """Save items back to their respective json and markdown files."""
    json_path = cal_entry["meta"]["json"]
    md_path = cal_entry["meta"]["md"]
    items = cal_entry["items"]

    # Filter out internal helper keys before dumping to json
    clean_items = []
    for it in items:
        c = {k: v for k, v in it.items() if not k.startswith("_")}
        clean_items.append(c)

    json_path.write_text(json.dumps(clean_items, indent=2), encoding="utf-8")

    # Update markdown table
    if "Month 1" in cal_entry["meta"]["name"]:
        update_month1_markdown(clean_items, md_path)
    else:
        update_annual_markdown(clean_items, md_path)


def update_month1_markdown(items: list[dict], md_path: Path):
    lines = [
        "# Florida Bail Bonds Statewide Editorial Calendar (Oct 7 - Nov 5, 2026)",
        "",
        "> **Statewide Coverage**: All major Florida counties, judicial circuits, and jail facilities.",
        "> **Statutory Compliance**: Fla. Stat. Chapters 648 & 903, Fla. R. Crim. P. 3.131.",
        "> **Optimization**: AI Overviews & Perplexity GEO structured, verified high-resolution imagery.",
        "",
        "| Day | Date | County / Topic | Status | Draft / Post ID | Hero Asset |",
        "|---|---|---|---|---|---|",
    ]
    for item in items:
        day = item.get("day", 0)
        d = item.get("date")
        title = item.get("title", "")[:45]
        status = item.get("status", "")
        draft_id = item.get("draft_id", "")
        post_id = item.get("post_id", "")
        id_display = post_id if status == "PUBLISHED_LIVE" else draft_id
        hero = item.get("hero_image", "")[:28]
        status_badge = "🟢 LIVE" if status == "PUBLISHED_LIVE" else "⏳ SCHEDULED" if status == "DRAFT_SCHEDULED" else f"⚠️ {status}"
        lines.append(f"| {day} | {d} | {title} | {status_badge} | `{id_display}` | {hero} |")

    lines.append("")
    total = len(items)
    live = sum(1 for c in items if c.get("status") == "PUBLISHED_LIVE")
    scheduled = sum(1 for c in items if c.get("status") == "DRAFT_SCHEDULED")
    lines.append(f"**Progress**: {live}/{total} Published Live · {scheduled} Scheduled Drafts Remaining")
    lines.append(f"*Last updated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}*")
    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def update_markdown_table(calendar: list[dict], md_path: Path | None = None):
    """Backward-compatible helper for Month 1 markdown table update."""
    if md_path is None:
        md_path = ROOT / "docs" / "blog-posts-ready-to-publish" / "2026-10-october-november-calendar" / "PUBLISH_CALENDAR.md"
    update_month1_markdown(calendar, md_path)


def update_annual_markdown(items: list[dict], md_path: Path):
    lines = [
        "# Shamrock Bail Bonds — 1-Year Florida Statewide Editorial Calendar",
        "**Active Horizon:** November 6, 2026 – October 6, 2027",
        f"**Cadence:** 2 to 3 Posts per Week (~10-12 Posts/Month) · **Total Posts:** {len(items)}",
        "**Compliance:** Fla. Stat. Chapters 648 & 903, Fla. R. Crim. P. 3.131",
        "",
        "| # | Target Date | Topic / Locality | Category | Status | Draft ID | Hero Image |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in items:
        badge = "🟢 LIVE" if r.get("status") == "PUBLISHED_LIVE" else "📅 SCHEDULED" if r.get("status") == "DRAFT_SCHEDULED" else f"⚠️ {r.get('status')}"
        d_id = r.get("post_id") or r.get("draft_id", "N/A")
        hero = r.get("hero_image", "courthouse.jpg")[:24]
        lines.append(f"| {r.get('number', 0):03d} | {r['date']} | {r['title'][:45]} | {r.get('category', 'Bail Bonds')} | {badge} | `{d_id}` | {hero} |")

    lines.append("")
    total = len(items)
    live = sum(1 for c in items if c.get("status") == "PUBLISHED_LIVE")
    scheduled = sum(1 for c in items if c.get("status") == "DRAFT_SCHEDULED")
    lines.append(f"**Progress**: {live}/{total} Published Live · {scheduled} Scheduled Drafts Remaining")
    lines.append(f"*Last updated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}*")
    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def publish_draft(draft_id: str, token: str) -> dict:
    url = f"https://www.wixapis.com/blog/v3/draft-posts/{draft_id}/publish"
    return http_json(url, {}, method="POST", auth=token)


def classify_publish_failure(err: str, draft_id: str) -> str | None:
    """Classify a publish error.

    ``already_published`` is explicit evidence the draft is live. ``missing_draft``
    only means this draft id 404'd. Wix updates an already-published draft with
    HTTP 200, so a 404 is not proof a public post exists and must be checked
    with GET /blog/v3/posts/{id} before the calendar is marked live.
    """
    low = err.lower()
    if "already published" in low or "already_published" in low:
        return "already_published"
    publish_path = f"/blog/v3/draft-posts/{draft_id.lower()}/publish"
    # http_json prefixes "HTTP {code} {url}". Require that publish URL so a
    # 404 from some other call is not mistaken for a missing draft.
    if publish_path in low and ("http 404" in low or "not_found" in low):
        return "missing_draft"
    return None


def live_post_id_from_get_response(res: object) -> str | None:
    """Return a post id only when Get Post returned a published post."""
    if not isinstance(res, dict):
        return None
    post = res.get("post")
    if not isinstance(post, dict):
        return None
    post_id = post.get("id")
    if not isinstance(post_id, str) or not post_id.strip():
        return None
    # Get Post serves published posts and includes firstPublishedDate.
    if not post.get("firstPublishedDate"):
        return None
    return post_id


def lookup_live_post_id(draft_id: str, token: str) -> str | None:
    """Return the published post id for this draft id, or None when Wix has no such post.

    A 404 on the posts endpoint means the id was never published. Any other
    lookup failure is raised so the caller leaves the calendar row scheduled.
    """
    url = f"https://www.wixapis.com/blog/v3/posts/{draft_id}"
    try:
        res = http_json(url, method="GET", auth=token)
    except Exception as e:
        err = str(e).lower()
        posts_path = f"/blog/v3/posts/{draft_id.lower()}"
        if posts_path in err and ("http 404" in err or "not_found" in err):
            return None
        raise
    return live_post_id_from_get_response(res)


def mark_published(post: dict, post_id: str) -> None:
    post["status"] = "PUBLISHED_LIVE"
    post["post_id"] = post_id
    post["published_at"] = datetime.now(timezone.utc).isoformat()
    post.pop("publish_error", None)


def _normalize_post_url(raw_url: object) -> str | None:
    val = str(raw_url or "").strip()
    if not val:
        return None
    if val.startswith(f"{SITE_ORIGIN}/"):
        return val
    if val.startswith("http://") or val.startswith("https://"):
        if SITE_HOST in val:
            return val
        return None
    if val.startswith("/"):
        return f"{SITE_ORIGIN}{val}"
    return f"{SITE_ORIGIN}/post/{val.lstrip('/')}"


def resolve_post_public_url(
    post: dict,
    publish_res: dict | None = None,
    token: str | None = None,
) -> str | None:
    """Resolve the canonical public URL for a newly published Wix blog post."""
    if isinstance(publish_res, dict):
        post_obj = publish_res.get("post") if isinstance(publish_res.get("post"), dict) else {}
        for candidate in (
            post_obj.get("url"),
            post_obj.get("slug"),
            publish_res.get("url"),
            publish_res.get("slug"),
        ):
            normalized = _normalize_post_url(candidate)
            if normalized:
                return normalized

    if isinstance(post, dict):
        for candidate in (post.get("url"), post.get("slug")):
            normalized = _normalize_post_url(candidate)
            if normalized:
                return normalized

        post_id = str(post.get("post_id") or post.get("draft_id") or "").strip()
        if post_id and token:
            try:
                res = http_json(f"https://www.wixapis.com/blog/v3/posts/{post_id}", method="GET", auth=token)
                post_obj = res.get("post") if isinstance(res, dict) and isinstance(res.get("post"), dict) else {}
                for candidate in (post_obj.get("url"), post_obj.get("slug")):
                    normalized = _normalize_post_url(candidate)
                    if normalized:
                        return normalized
            except Exception as exc:
                print(f"  ℹ️ IndexNow slug lookup skipped for {post_id}: {exc}")

    return None


def build_indexnow_urls(post_urls: list[str]) -> list[str]:
    """Deduplicate published post URLs and include blog index + live llms.txt."""
    deduped: list[str] = []
    seen: set[str] = set()
    for raw in post_urls or []:
        url = str(raw or "").strip()
        if not url.startswith(f"{SITE_ORIGIN}/"):
            continue
        if url not in seen:
            seen.add(url)
            deduped.append(url)
    if deduped:
        for hub_url in (f"{SITE_ORIGIN}/blog", f"{SITE_ORIGIN}/_functions/llmsTxt"):
            if hub_url not in seen:
                seen.add(hub_url)
                deduped.append(hub_url)
    return deduped


def ping_indexnow(
    urls: list[str],
    *,
    endpoint: str = INDEXNOW_ENDPOINT,
    timeout: int = 10,
    urlopen_fn=None,
) -> dict:
    """Submit newly published URLs to IndexNow (Bing / ChatGPT Search / Copilot). Soft-fails on errors."""
    clean_urls = [u for u in (urls or []) if isinstance(u, str) and u.startswith(f"{SITE_ORIGIN}/")]
    if not clean_urls:
        return {"ok": False, "skipped": True, "reason": "no_urls"}

    payload = json.dumps({
        "host": SITE_HOST,
        "key": INDEXNOW_KEY,
        "keyLocation": INDEXNOW_KEY_LOCATION,
        "urlList": clean_urls,
    }).encode("utf-8")

    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "ShamrockBailBlogPublisher/1.0",
        },
    )
    opener = urlopen_fn or urllib.request.urlopen
    try:
        with opener(req, timeout=timeout) as resp:
            status = getattr(resp, "status", None)
            if status is None and hasattr(resp, "getcode"):
                status = resp.getcode()
            ok = status in (200, 202)
            return {"ok": ok, "status": status, "urls": len(clean_urls)}
    except urllib.error.HTTPError as http_err:
        print(f"  ⚠️ IndexNow ping warning (HTTP {http_err.code}): {http_err.reason}")
        return {"ok": False, "status": http_err.code, "error": str(http_err)}
    except Exception as exc:
        print(f"  ⚠️ IndexNow ping warning: {exc}")
        return {"ok": False, "status": None, "error": str(exc)}


def main():
    parser = argparse.ArgumentParser(description="Publish due scheduled blog drafts to Wix across all editorial calendars")
    parser.add_argument("--dry-run", action="store_true", help="Preview due posts without making API changes")
    parser.add_argument("--date", type=str, help="Target date YYYY-MM-DD (defaults to today in America/New_York)")
    parser.add_argument("--status", action="store_true", help="Print calendar status summary and exit")
    parser.add_argument("--force-id", type=str, help="Publish specific draft ID regardless of date")
    parser.add_argument("--gate-only", action="store_true",
                        help="Read-only: run the quality gate on due drafts and report; publish nothing, write no manifests")
    parser.add_argument("--gate-override-id", type=str,
                        help="Manual, local use: publish this draft even if similarity/voice/structure checks fail "
                             "(compliance failures can never be overridden)")
    parser.add_argument("--check-links", action="store_true", help="HEAD-check links in each draft (network)")
    args = parser.parse_args()

    calendars = load_all_calendars()
    if not calendars:
        print("❌ No calendar manifests found.")
        sys.exit(1)

    if args.status:
        grand_total = 0
        grand_live = 0
        grand_scheduled = 0

        print(f"\n☘️ Shamrock Bail Bonds — Statewide 1-Year Editorial Publishing Status")
        print("=" * 80)
        for cal in calendars:
            items = cal["items"]
            total = len(items)
            live = sum(1 for c in items if c.get("status") == "PUBLISHED_LIVE")
            scheduled = sum(1 for c in items if c.get("status") == "DRAFT_SCHEDULED")
            grand_total += total
            grand_live += live
            grand_scheduled += scheduled

            print(f"\n📅 {cal['meta']['name']}:")
            print(f"   Total Posts:      {total}")
            print(f"   Published Live:   {live} 🟢")
            print(f"   Scheduled Drafts: {scheduled} ⏳")
            if items:
                print(f"   Active Dates:     {items[0]['date']} to {items[-1]['date']}")
            print("-" * 50)
            for item in items[:5]:
                st = "🟢 LIVE     " if item.get("status") == "PUBLISHED_LIVE" else "⏳ SCHEDULED"
                num = item.get("day") or item.get("number") or 0
                print(f"   [{item['date']}] {st} #{num:02d}: {item['title'][:50]}")
            if len(items) > 5:
                print(f"   ... and {len(items)-5} more posts")

        print("=" * 80)
        print(f"GRAND TOTAL (1-Year Horizon): {grand_total} Posts | {grand_live} Live | {grand_scheduled} Scheduled in Wix")
        print("=" * 80 + "\n")
        return

    today = date.fromisoformat(args.date) if args.date else get_eastern_today()
    print(f"\n☘️ Checking scheduled blog posts for date: {today.isoformat()} (EDT/New York)")

    due_posts = []
    for cal in calendars:
        for item in cal["items"]:
            if args.force_id and item.get("draft_id") == args.force_id:
                item["_cal_ref"] = cal
                due_posts.append(item)
                continue
            item_date = date.fromisoformat(item["date"])
            if item.get("status") == "DRAFT_SCHEDULED" and item_date <= today:
                item["_cal_ref"] = cal
                due_posts.append(item)

    if not due_posts:
        print(f"✓ No posts are currently due for publication (all posts scheduled for {today.isoformat()} or earlier are up to date).")
        return

    print(f"Found {len(due_posts)} post(s) due for publication:")
    for post in due_posts:
        num = post.get("day") or post.get("number") or 0
        print(f"  • [{post.get('_cal_name', 'Calendar')}] #{num:02d} ({post['date']}): {post['title']}")

    if args.dry_run:
        print("\n[DRY RUN] No API requests sent. Use without --dry-run to publish.")
        return

    # Authenticate (read access is needed for the quality gate even in --gate-only)
    print("\nAuthenticating with Wix Blog API...")
    token = load_token()

    # ── Pre-publish quality gate (fails closed) ─────────────────────────────
    gate_cfg = qg.load_config()
    all_items = [it for cal in calendars for it in cal["items"]]
    manifest_ids = {it.get("draft_id") for it in all_items if it.get("draft_id")}
    scheduled_rows = [it for it in all_items if it.get("status") == "DRAFT_SCHEDULED"]
    print("Loading published posts and scheduled drafts for the quality gate (read-only)...")
    try:
        corpus, drafts = qg.build_corpus_from_wix(
            qg.WixReader(token, http_json), scheduled_rows + due_posts, gate_cfg)
    except Exception as exc:
        msg = f"Quality gate could not load the comparison corpus: {str(exc)[:300]}"
        print(f"❌ {msg}\nNothing was published (the gate fails closed).")
        qg.write_step_summary(f"## Blog quality gate\n\n⛔ {msg}\n\nNothing was published.\n")
        sys.exit(1)
    checker = qg.LinkChecker(timeout=gate_cfg["structure"]["link_timeout_seconds"]) if args.check_links else None
    gate = gate_due_posts(
        due_posts, corpus, drafts, gate_cfg, manifest_ids, today,
        link_checker=checker, report_dir=None if args.gate_only else GATE_REPORT_DIR,
        override_id=args.gate_override_id,
    )
    summary = qg.summary_markdown(gate["reports"], heading=f"Blog quality gate — {today.isoformat()}")
    if gate["deferred"]:
        summary += "\n**Deferred by the daily cap** (will be retried next run): " + ", ".join(
            f"{p.get('date')} {p.get('title')}" for p in gate["deferred"]) + "\n"
    qg.write_step_summary(summary)
    print("\n" + summary)
    if args.gate_only:
        print("[GATE ONLY] Nothing was published and no files were written.")
        sys.exit(1 if gate["held"] else 0)

    published_count = 0
    published_post_urls: list[str] = []
    errors = []
    modified_calendars = set(p.get("_cal_name") for p in gate["held"] + gate["deferred"] + gate["publish"])

    def accept(post: dict, post_id: str, detail: str, publish_res: dict | None = None) -> None:
        nonlocal published_count
        mark_published(post, post_id)
        published_count += 1
        modified_calendars.add(post.get("_cal_name"))
        public_url = resolve_post_public_url(post, publish_res=publish_res, token=token)
        if public_url:
            published_post_urls.append(public_url)
        print(detail)

    def record_verified_publish(post: dict, draft_id: str, outcome: str | None) -> bool:
        """Mark the row live only when publication is confirmed.

        Returns True when the failure is fully handled. Returns False when the
        caller should keep the row scheduled and record the publish error.
        """
        if outcome == "already_published":
            accept(
                post,
                draft_id,
                f"  ✅ ALREADY PUBLISHED: draft {draft_id} is already live. "
                "Marked PUBLISHED_LIVE in the calendar.",
            )
            return True
        if outcome != "missing_draft":
            return False
        print(f"  ℹ️ Publish returned not-found for draft {draft_id}. Checking for a live post.")
        try:
            live_id = lookup_live_post_id(draft_id, token)
        except Exception as lookup_err:
            lookup_msg = str(lookup_err)
            print(f"  ❌ Live-post lookup failed: {lookup_msg}")
            post["publish_error"] = lookup_msg[:300]
            errors.append((draft_id, lookup_msg))
            return True
        if not live_id:
            print(f"  ❌ No published post for {draft_id}. Leaving the calendar row scheduled.")
            return False
        accept(
            post,
            live_id,
            f"  ✅ DRAFT MISSING: GET /blog/v3/posts/{live_id} confirmed a published post. "
            "Marked PUBLISHED_LIVE.",
        )
        return True

    for post in gate["already_live"]:
        accept(post, post["draft_id"],
               f"  ✅ ALREADY LIVE: Wix lists {post['draft_id']} as published. Marked PUBLISHED_LIVE.")

    for post in gate["held"]:
        reasons = (post.get("quality_gate") or {}).get("reasons") or []
        print(f"\n⛔ HELD by quality gate: '{post['title']}' (draft: {post['draft_id']}) stays a draft.")
        for r in reasons:
            print(f"     - {r}")

    for post in gate["deferred"]:
        print(f"\n⏸️ DEFERRED (daily cap {gate_cfg['publishing']['max_auto_publishes_per_day']}): '{post['title']}'")

    for post in gate["publish"]:
        draft_id = post["draft_id"]
        title = post["title"]
        num = post.get("day") or post.get("number") or 0
        print(f"\nPublishing #{num:02d}: '{title}' (draft: {draft_id})...")
        try:
            res = publish_draft(draft_id, token)
            api_post_id = res.get("postId")
            post_id = api_post_id or draft_id
            accept(
                post,
                post_id,
                f"  ✅ SUCCESS: publish API postId={api_post_id!r}; recorded post ID {post_id}",
                publish_res=res,
            )
            time.sleep(1.0)
        except Exception as e:
            err_msg = str(e)
            outcome = classify_publish_failure(err_msg, draft_id)
            if record_verified_publish(post, draft_id, outcome):
                continue
            print(f"  ❌ FAILED: {err_msg}")
            # Refresh token once on auth error and retry
            if "401" in err_msg or "403" in err_msg:
                print("  Refreshing auth token and retrying once...")
                token = load_token()
                try:
                    res = publish_draft(draft_id, token)
                    api_post_id = res.get("postId")
                    post_id = api_post_id or draft_id
                    accept(
                        post,
                        post_id,
                        f"  ✅ SUCCESS on retry: publish API postId={api_post_id!r}; recorded post ID {post_id}",
                        publish_res=res,
                    )
                except Exception as retry_err:
                    retry_msg = str(retry_err)
                    retry_outcome = classify_publish_failure(retry_msg, draft_id)
                    if record_verified_publish(post, draft_id, retry_outcome):
                        continue
                    post["publish_error"] = retry_msg[:300]
                    errors.append((draft_id, retry_msg))
            else:
                post["publish_error"] = err_msg[:300]
                errors.append((draft_id, err_msg))

    # Save any modified calendars
    for cal in calendars:
        if cal["meta"]["name"] in modified_calendars:
            save_calendar_manifest(cal)
            print(f"Updated {cal['meta']['json'].name} and {cal['meta']['md'].name}")

    if published_count > 0:
        indexnow_urls = build_indexnow_urls(published_post_urls)
        if not indexnow_urls:
            indexnow_urls = [f"{SITE_ORIGIN}/blog", f"{SITE_ORIGIN}/_functions/llmsTxt"]
        idx_res = ping_indexnow(indexnow_urls)
        if idx_res.get("ok"):
            print(f"IndexNow pinged ({idx_res.get('status')}): {len(indexnow_urls)} URL(s)")
        else:
            print(f"IndexNow ping skipped/failed (non-fatal): {idx_res}")

    print(f"\nSuccessfully published: {published_count}/{len(due_posts)}")
    if gate["held"]:
        print(f"Quality gate held {len(gate['held'])} post(s); see the job summary and {_display_path(GATE_REPORT_DIR)}/.")

    if errors:
        print(f"Encountered {len(errors)} error(s):")
        for draft_id, err in errors:
            print(f"  • {draft_id}: {err}")
        sys.exit(1)
    if gate["held"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
