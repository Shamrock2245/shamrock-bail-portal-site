#!/usr/bin/env python3
"""Offline tests for the blog pre-publish quality gate.

No network: Wix reads, publishing and link checks are all faked.
Run: python3 scripts/test_blog_quality_gate.py
"""
from __future__ import annotations

import copy
import io
import json
import re
import sys
import tempfile
from contextlib import redirect_stdout
from datetime import date
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
BLOG = ROOT / "scripts" / "blog"
FIX = BLOG / "fixtures" / "quality_gate"
sys.path.insert(0, str(BLOG))

import quality_gate as qg  # noqa: E402
import publish_due_posts  # noqa: E402

# Four published posts are a small corpus, so a block counts as template
# once it appears in 3 posts (production uses 4 across ~220 posts).
CFG_OVERRIDES = {"similarity": {"template_min_docs": 3}}


def _load(name: str) -> dict:
    return json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))


def _published() -> list[dict]:
    return [qg.normalize_post(p, "published") for p in _load("corpus_published")["published"]]


def _evaluate(name: str, post: dict | None = None, cfg: dict | None = None) -> dict:
    cfg = cfg or qg.load_config(overrides=CFG_OVERRIDES)
    p = qg.normalize_post(post or _load(name), "draft")
    corpus = qg.Corpus(_published() + [p], cfg)
    return qg.evaluate(p, corpus, cfg, manifest_item={"title": p["title"], "draft_id": p["id"]})


def _checks(report: dict, kind: str = "failures") -> set[str]:
    return {i["check"] for i in report[kind]}


# --------------------------------------------------------------------------- fixtures

def test_clean_post_is_not_held():
    r = _evaluate("clean_post")
    assert r["decision"] in (qg.PASS, qg.WARN), r["failures"]
    assert not r["failures"]
    assert r["scores"]["similarity"]["copy_score"] < 0.3


def test_near_duplicate_is_held():
    r = _evaluate("near_duplicate_post")
    assert r["decision"] == qg.FAIL
    assert "similarity.copied_content" in _checks(r)
    assert r["scores"]["similarity"]["copy_score"] >= 0.95
    assert "pub-collier" in r["failures"][0]["evidence"]


def test_exact_copy_with_same_title_fails_metadata_checks_too():
    pub = _load("corpus_published")["published"][0]
    dup = copy.deepcopy(pub)
    dup.update(id="draft-dup", slug=None, firstPublishedDate=None)
    r = _evaluate("x", post=dup)
    got = _checks(r)
    for check in ("similarity.full_copy", "metadata.duplicate_title", "metadata.duplicate_slug",
                  "metadata.duplicate_seo_title", "metadata.duplicate_meta_description"):
        assert check in got, (check, got)


def test_slug_suffix_collision_is_caught():
    pub = _load("corpus_published")["published"][2]
    dup = copy.deepcopy(_load("clean_post"))
    dup.update(id="draft-slug", slug=pub["slug"] + "-1")
    r = _evaluate("x", post=dup)
    assert "metadata.duplicate_slug" in _checks(r)


def test_ai_tell_post_is_held():
    r = _evaluate("ai_tell_post")
    assert r["decision"] == qg.FAIL
    got = _checks(r)
    assert "voice.ai_phrases_heavy" in got
    assert "voice.em_dash_heavy" in got
    assert r["scores"]["voice"]["ai_phrase_hits"] >= 4


def test_compliance_violations_are_held():
    r = _evaluate("compliance_violation_post")
    assert r["decision"] == qg.FAIL
    got = _checks(r)
    for check in ("compliance.wrong_phone_955", "compliance.rule_3131",
                  "compliance.premium_wording", "compliance.speed_claim"):
        assert check in got, (check, got)
    text = json.dumps(r["failures"])
    assert "within 2 hours" in text and "exactly 10" in text


def test_voice_checks_can_be_downgraded_to_warn():
    cfg = qg.load_config(overrides={**CFG_OVERRIDES, "severity": {
        "voice.ai_phrases_heavy": "warn", "voice.em_dash_heavy": "warn"}})
    r = _evaluate("ai_tell_post", cfg=cfg)
    assert "voice.ai_phrases_heavy" in _checks(r, "warnings")
    assert "voice.ai_phrases_heavy" not in _checks(r)


# --------------------------------------------------------------------------- compliance edge cases

def _compliance(text: str, title: str = "T", meta: str = "") -> qg.Findings:
    cfg = qg.load_config()
    f = qg.Findings(cfg)
    qg.check_compliance({"title": title, "metaDesc": meta, "blocks": [["P", t] for t in text.split("\n")]}, cfg, f)
    return f


def _ids(f: qg.Findings, kind: str = "failures") -> set[str]:
    return {i["check"] for i in getattr(f, kind)}


def test_legal_usage_is_not_a_claim():
    f = _compliance(
        "Defendants get a First Appearance hearing within 24 hours of arrest (Fla. R. Crim. P. 3.130).\n"
        "The Florida Constitution guarantees a presumption of pretrial release.\n"
        "Cosigners guarantee the defendant's appearance in court.\n"
        "We serve Bradenton and Palmetto.\n"
        "Call Shamrock Bail Bonds: (239) 332-2245 · Español: (727) 295-2245 · Text: (239) 955-0178\n"
        "The premium is 10% of the bond amount or $100 per charge, whichever is higher.\n"
        "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7"
    )
    assert not f.failures, f.failures


def test_speed_pattern_does_not_span_two_blocks_and_abbreviations_do_not_split_sentences():
    f = _compliance("Sheriff's Office phone: (772) 569-6700\nHours 0 to 4: Booking")
    assert "compliance.speed_claim" not in _ids(f), f.failures
    f2 = _compliance("We can get them out in 2 hours.")
    assert "compliance.speed_claim" in _ids(f2)
    assert qg._SENT_SPLIT_RE.split("Bail in St. Lucie County. Call us.") == ["Bail in St. Lucie County.", "Call us."]


def test_office_line_as_jail_number_fails_but_cta_warns():
    f = _compliance("Lee County Jail · Jail phone: (239) 332-2245")
    assert "compliance.office_line_as_jail" in _ids(f)
    f2 = _compliance("24/7 Emergency Dispatch: Call Shamrock Bail Bonds at (239) 332-2245 today.")
    assert "compliance.office_line_as_jail" not in _ids(f2)
    assert "compliance.office_line_near_dispatch_label" in _ids(f2, "warnings")


def test_premium_transfer_waiver_hours_surety_and_holds():
    f = _compliance(
        "Statutory 10% rates apply.\n"
        "We charge a 10% premium.\n"
        "The transfer fee is $125.\n"
        "We waive the transfer fee for good clients.\n"
        "Office hours are 8 to 6 weekdays.\n"
        "Bonds are underwritten by Palmetto Surety and OSI.\n"
        "Federal or Immigration Bonds: 15% statutory premium.\n"
        "A bondsman can challenge detention at the hearing.\n"
        "Speedy trial runs 33 days.\n"
        "Free consultation and the cheapest rates, guaranteed.\n"
        "Fast-track release for most clients."
    )
    got = _ids(f)
    for check in ("compliance.premium_wording", "compliance.premium_missing_minimum", "compliance.transfer_fee",
                  "compliance.waiver_wording", "compliance.hours_wording", "compliance.surety_named",
                  "compliance.legal_review_hold", "compliance.marketing_claim", "compliance.speed_claim"):
        assert check in got, (check, got)
    holds = " ".join(i["message"] for i in f.failures if i["check"] == "compliance.legal_review_hold")
    assert "15%" in holds and "challenge detention" in holds and "33 days" in holds


def test_spanish_line_and_license_number():
    f = _compliance("En español: (239) 555-1212\nLicense P139768")
    assert {"compliance.spanish_line", "compliance.license_number"} <= _ids(f)


# --------------------------------------------------------------------------- structure + parsing + links

def test_rich_content_parsing_and_structure():
    raw = _load("raw_wix_draft")
    p = qg.normalize_post(raw, "draft")
    assert p["blocks"][:3] == [["H", "Head"], ["P", "Hello world"], ["LI", "Item one"]]
    assert p["links"] == ["https://www.shamrockbailbonds.biz/how-bail-works"]
    assert p["seoTitle"] == "SEO T" and p["metaDesc"] == "Meta D" and p["hero"]["alt"] == "alt"
    cfg = qg.load_config()
    f = qg.Findings(cfg)
    p["blocks"].append(["P", "Bail in {county} is TODO > [!TIP] > call us"])
    qg.check_structure(p, cfg, f, {}, manifest_item=None)
    got = _ids(f)
    assert {"structure.too_short", "structure.placeholder", "structure.not_in_manifest"} <= got
    assert "structure.markdown_artifact" in _ids(f, "warnings")
    f2 = qg.Findings(cfg)
    qg.check_structure(p, cfg, f2, {}, manifest_item={"title": "A different title"})
    assert "structure.manifest_title_mismatch" in _ids(f2)


class _Resp:
    def __init__(self, status):
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def getcode(self):
        return self.status


def test_links_internal_fail_external_warn():
    import urllib.error

    def opener(req, timeout=10):
        url = req.full_url
        if "good" in url:
            return _Resp(200)
        raise urllib.error.HTTPError(url, 404, "nf", {}, None)

    cfg = qg.load_config()
    post = {"links": ["https://www.shamrockbailbonds.biz/missing", "https://example.org/gone",
                      "https://www.shamrockbailbonds.biz/good"], "blocks": []}
    f = qg.Findings(cfg)
    qg.check_links(post, cfg, f, qg.LinkChecker(opener=opener), {})
    assert _ids(f) == {"links.internal_broken"}
    assert _ids(f, "warnings") == {"links.external_broken"}


# --------------------------------------------------------------------------- publisher integration

def _row(post: dict, d: str) -> dict:
    return {"draft_id": post["id"], "title": post["title"], "date": d, "status": "DRAFT_SCHEDULED",
            "number": 1, "_cal_name": "Annual"}


def _gate_setup():
    cfg = qg.load_config(overrides=CFG_OVERRIDES)
    clean = qg.normalize_post(_load("clean_post"), "draft", target_date="2026-12-11")
    bad = qg.normalize_post(_load("compliance_violation_post"), "draft", target_date="2026-12-10")
    clean2 = copy.deepcopy(clean)
    clean2.update(id="draft-clean-2", title="Bail Bonds in Hardee County: Wauchula Jail Guide", slug=None,
                  seoTitle="Hardee County Bail", metaDesc="Hardee County bail basics for Wauchula families.",
                  target_date="2026-12-12")
    clean2["blocks"] = [[k, t.replace("DeSoto", "Hardee").replace("Arcadia", "Wauchula")
                         .replace("208 E. Cypress Street", "900 E. Summit Street").replace("34266", "33873")
                         .replace("(863) 993-4700", "(863) 773-0304").replace("ranches", "citrus groves")
                         .replace("Old Cemetery Road", "Summit Street").replace("Oak Street", "Main Street")]
                        for k, t in clean["blocks"]]
    corpus = qg.Corpus(_published() + [clean, bad, clean2], cfg)
    drafts = {p["id"]: p for p in (clean, bad, clean2)}
    rows = [_row(bad, "2026-12-10"), _row(clean, "2026-12-11"), _row(clean2, "2026-12-12")]
    return cfg, corpus, drafts, rows


def test_gate_holds_failures_and_caps_daily_publishes():
    cfg, corpus, drafts, rows = _gate_setup()
    with tempfile.TemporaryDirectory() as tmp:
        out = publish_due_posts.gate_due_posts(
            rows, corpus, drafts, cfg, {r["draft_id"] for r in rows}, date(2026, 12, 12), report_dir=Path(tmp))
        assert [p["draft_id"] for p in out["held"]] == ["draft-compliance"]
        assert [p["draft_id"] for p in out["publish"]] == ["draft-clean"]
        assert [p["draft_id"] for p in out["deferred"]] == ["draft-clean-2"]
        held = rows[0]
        assert held["status"] == "DRAFT_SCHEDULED"
        assert held["quality_gate"]["decision"] == "FAIL"
        assert any("compliance.wrong_phone_955" in r for r in held["quality_gate"]["reasons"])
        saved = json.loads((Path(tmp) / "draft-compliance.json").read_text())
        assert saved["decision"] == "FAIL"


def test_gate_cap_counts_calendar_posts_already_live_today():
    cfg, corpus, drafts, rows = _gate_setup()
    live = qg.normalize_post(dict(_load("corpus_published")["published"][0], id="live-today",
                                  firstPublishedDate="2026-12-12T14:00:00Z"), "published")
    corpus.add(live)
    out = publish_due_posts.gate_due_posts(
        rows[1:], corpus, drafts, cfg, {"live-today"} | {r["draft_id"] for r in rows}, date(2026, 12, 12),
        report_dir=None)
    assert not out["publish"] and len(out["deferred"]) == 2


def test_gate_unreadable_draft_is_held_and_override_cannot_skip_compliance():
    cfg, corpus, drafts, rows = _gate_setup()
    missing = {"draft_id": "gone", "title": "Gone", "date": "2026-12-09", "status": "DRAFT_SCHEDULED"}
    out = publish_due_posts.gate_due_posts(
        [missing, rows[0]], corpus, drafts, cfg, {"gone", rows[0]["draft_id"]}, date(2026, 12, 12),
        report_dir=None, override_id="draft-compliance")
    assert {p["draft_id"] for p in out["held"]} == {"gone", "draft-compliance"}


def test_publisher_main_publishes_passing_post_and_exits_nonzero_for_held():
    cfg, corpus, drafts, rows = _gate_setup()
    rows = rows[:2]  # held compliance post + one clean post
    cal = {"meta": {"name": "Annual", "json": Path("/dev/null"), "md": Path("/dev/null")}, "items": rows}
    published = []

    def fake_publish(draft_id, token):
        published.append(draft_id)
        return {"postId": draft_id}

    saved = []
    with tempfile.TemporaryDirectory() as tmp, \
            patch.object(publish_due_posts, "load_all_calendars", return_value=[cal]), \
            patch.object(publish_due_posts, "save_calendar_manifest", side_effect=lambda c: saved.append(c)), \
            patch.object(publish_due_posts, "load_token", return_value="tok"), \
            patch.object(publish_due_posts.qg, "load_config", return_value=cfg), \
            patch.object(publish_due_posts.qg, "build_corpus_from_wix", return_value=(corpus, drafts)), \
            patch.object(publish_due_posts, "GATE_REPORT_DIR", Path(tmp)), \
            patch.object(publish_due_posts, "publish_draft", side_effect=fake_publish), \
            patch.object(publish_due_posts, "resolve_post_public_url", return_value=None), \
            patch.object(publish_due_posts, "ping_indexnow", return_value={"ok": True, "status": 200}), \
            patch.object(publish_due_posts.time, "sleep", return_value=None), \
            patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": str(Path(tmp) / "summary.md")}), \
            patch.object(sys, "argv", ["publish_due_posts.py", "--date", "2026-12-11"]):
        code = None
        buf = io.StringIO()
        try:
            with redirect_stdout(buf):
                publish_due_posts.main()
        except SystemExit as exc:
            code = exc.code
        summary = (Path(tmp) / "summary.md").read_text()
    assert published == ["draft-clean"], published
    assert code == 1
    assert rows[0]["status"] == "DRAFT_SCHEDULED" and rows[0]["quality_gate"]["decision"] == "FAIL"
    assert rows[1]["status"] == "PUBLISHED_LIVE"
    assert saved, "calendar should be saved so held reasons are recorded"
    assert "held (fail)" in summary and "compliance.wrong_phone_955" in summary


def test_gate_only_mode_never_publishes():
    cfg, corpus, drafts, rows = _gate_setup()
    cal = {"meta": {"name": "Annual", "json": Path("/dev/null"), "md": Path("/dev/null")}, "items": rows[1:2]}
    with patch.object(publish_due_posts, "load_all_calendars", return_value=[cal]), \
            patch.object(publish_due_posts, "save_calendar_manifest") as save, \
            patch.object(publish_due_posts, "load_token", return_value="tok"), \
            patch.object(publish_due_posts.qg, "load_config", return_value=cfg), \
            patch.object(publish_due_posts.qg, "build_corpus_from_wix", return_value=(corpus, drafts)), \
            patch.object(publish_due_posts, "publish_draft") as pub, \
            patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": ""}), \
            patch.object(sys, "argv", ["publish_due_posts.py", "--date", "2026-12-11", "--gate-only"]):
        code = None
        try:
            with redirect_stdout(io.StringIO()):
                publish_due_posts.main()
        except SystemExit as exc:
            code = exc.code
    assert code == 0
    pub.assert_not_called()
    save.assert_not_called()


def test_generator_templates_clear_the_compliance_gate():
    """County, facility, and legal templates must not emit a compliance FAIL.

    The publisher converts Markdown with md_to_ricos before the gate runs,
    so this check uses that same text.
    """
    from datetime import date

    from generate_annual_calendar import CURRICULUM, build_article_markdown
    from generate_october_november_calendar import (
        COUNTIES, LEGAL_TOPICS, generate_county_article, generate_legal_article,
    )
    from publish_ready_posts import md_to_ricos

    def node_text(node: dict) -> str:
        parts = []
        if "textData" in node:
            parts.append(node["textData"].get("text") or "")
        for child in node.get("nodes") or []:
            parts.append(node_text(child))
        return "".join(parts)

    def blocks_for(md: str) -> list:
        out = []
        for node in md_to_ricos(md)["nodes"]:
            if node.get("type") in ("BULLETED_LIST", "ORDERED_LIST"):
                for child in node.get("nodes") or []:
                    text = node_text(child).strip()
                    if text:
                        out.append(["LI", text])
                continue
            if node.get("type") == "DIVIDER":
                continue
            text = node_text(node).strip()
            if text:
                out.append(["P", text])
        return out

    cfg = qg.load_config()
    articles = []
    seen_topics = set()
    for item in CURRICULUM:
        lee = item.get("name") == "Lee County" or item.get("county") == "Lee County"
        if item["topic"] in seen_topics and not lee:
            continue
        seen_topics.add(item["topic"])
        articles.append(build_article_markdown(item, date(2027, 3, 3)))
    for county in COUNTIES:
        articles.append(generate_county_article(county, "March 3, 2027"))
    for topic in LEGAL_TOPICS:
        articles.append(generate_legal_article(topic, "March 3, 2027"))

    problems = []
    lee_seen = False
    for art in articles:
        post = {
            "id": art["file"],
            "title": art["title"],
            "excerpt": art["meta_desc"],
            "seoTitle": art["seo_title"],
            "metaDesc": art["meta_desc"],
            "blocks": blocks_for(art["body"]),
            "hero": {"id": "hero", "alt": art.get("image_alt") or "Shamrock Bail Bonds"},
            "categoryIds": ["county"],
        }
        text = qg.all_text(post)
        if "lee county" in art["title"].lower() or "martin luther king" in text.lower():
            lee_seen = True
            if "Dr. Martin Luther King Jr. Blvd" not in text:
                problems.append(art["title"] + " :: Lee booking must name Dr. Martin Luther King Jr. Blvd")
            if "ortiz" in text.lower():
                problems.append(art["title"] + " :: Lee booking must not name the Ortiz site")
        if re.search(r"\bfree\b", text, re.I):
            problems.append(art["title"] + " :: free claim")
        if "3.131" in text or "fast-track" in text.lower() or "fast track" in text.lower():
            problems.append(art["title"] + " :: banned speed or rule wording")
        findings = qg.Findings(cfg)
        qg.check_compliance(post, cfg, findings, is_new_post=True)
        qg.check_voice(post, cfg, findings, {})
        word_count = len(qg.words(qg.body_text(post)))
        if word_count < cfg["structure"]["min_words_fail"]:
            problems.append(f"{art['title']} :: {word_count} words")
        for item in findings.failures:
            if item["check"].startswith("compliance.") or item["check"] in ("voice.em_dash_heavy", "voice.ai_phrases_heavy"):
                problems.append(f"{art['title']} :: {item['check']} :: {item['message']} :: {(item.get('evidence') or '')[:140]}")
    assert lee_seen, "Lee County sample was not generated"
    assert not problems, "\n".join(problems[:30])


def test_wix_reader_is_get_only():
    calls = []

    def fake_http(url, body=None, method=None, auth=""):
        calls.append((method, body))
        if "draft-posts" in url:
            return {"draftPost": {"id": "d"}}
        return {"posts": [], "metaData": {"total": 0}}

    r = qg.WixReader("tok", fake_http)
    r.get_draft("d")
    r.list_published()
    assert calls and all(m == "GET" and b is None for m, b in calls)


if __name__ == "__main__":
    tests = [v for k, v in list(globals().items()) if k.startswith("test_") and callable(v)]
    for fn in tests:
        fn()
        print(f"ok - {fn.__name__}")
    print(f"All {len(tests)} blog quality gate checks passed.")
