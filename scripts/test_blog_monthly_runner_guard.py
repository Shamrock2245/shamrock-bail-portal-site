#!/usr/bin/env python3
"""Offline tests: generate_and_schedule_monthly_blogs.py is dry-run by default and never publishes.

No network: every Wix entry point is replaced with a recorder before main() runs.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts" / "blog"))

import generate_and_schedule_monthly_blogs as runner  # noqa: E402
import generate_annual_calendar  # noqa: E402

ENV_OK = {runner.LIVE_CONFIRM_ENV: runner.LIVE_CONFIRM_VALUE}


class Recorder:
    def __init__(self):
        self.calls = []

    def http_json(self, url, body=None, **kw):
        self.calls.append((url, body))
        return {"draftPost": {"id": f"draft-{len(self.calls)}"}}


def _articles(n=3):
    key = next(iter(runner.MEDIA))
    return [
        {"day_idx": i, "date": f"2027-01-0{i+1}", "file": f"a{i}.md", "title": f"T{i}",
         "category": next(iter(runner.CATEGORIES)), "image_key": key, "image_alt": "alt",
         "seo_title": f"S{i}", "meta_desc": "m", "body": "Hello"}
        for i in range(n)
    ]


def run_main(argv, env=None):
    rec = Recorder()
    tmp = Path(tempfile.mkdtemp())
    patches = [
        mock.patch.object(sys, "argv", ["generate_and_schedule_monthly_blogs.py", *argv]),
        mock.patch.dict(os.environ, env or {}, clear=False),
        mock.patch.object(runner, "http_json", rec.http_json),
        mock.patch.object(runner, "load_token", lambda: "TEST"),
        mock.patch.object(runner, "md_to_ricos", lambda body: {"nodes": []}),
        mock.patch.object(runner, "generate_local_markdown", lambda d: _articles()),
        mock.patch.object(runner, "CALENDAR_JSON", tmp / "publish-calendar.json"),
        mock.patch.object(runner.publish_due_posts, "update_markdown_table", lambda r: None),
        mock.patch.object(runner.time, "sleep", lambda s: None),
        mock.patch.object(generate_annual_calendar, "generate_full_annual_curriculum", lambda dry_run=False: _articles()),
        mock.patch.object(generate_annual_calendar, "sync_annual_calendar_to_wix",
                          lambda arts, limit=None, dry_run=False: rec.calls.append(("annual", dry_run))),
    ]
    if runner.LIVE_CONFIRM_ENV not in (env or {}):
        patches.append(mock.patch.dict(os.environ, {runner.LIVE_CONFIRM_ENV: ""}))
    for p in patches:
        p.start()
    try:
        runner.main()
    finally:
        for p in reversed(patches):
            p.stop()
    return rec.calls


def test_sync_wix_defaults_to_simulation():
    assert run_main(["--sync-wix"]) == []


def test_sync_wix_live_flag_without_env_is_simulation():
    assert run_main(["--sync-wix", "--live"]) == []


def test_sync_wix_env_without_live_flag_is_simulation():
    assert run_main(["--sync-wix"], ENV_OK) == []


def test_sync_wix_dry_run_beats_live():
    assert run_main(["--sync-wix", "--live", "--dry-run"], ENV_OK) == []


def test_sync_wix_live_creates_drafts_and_never_publishes():
    calls = run_main(["--sync-wix", "--live"], ENV_OK)
    assert len(calls) == 3
    for url, body in calls:
        assert url.endswith("/blog/v3/draft-posts")
        assert body["publish"] is False


def test_annual_sync_needs_both_guards():
    assert run_main(["--annual-sync"]) == []
    assert run_main(["--annual-sync", "--live"]) == []
    assert run_main(["--annual-sync"], ENV_OK) == []
    assert run_main(["--annual-sync", "--live"], ENV_OK) == [("annual", False)]


def test_publish_due_is_always_a_preview():
    seen = []
    with mock.patch.object(runner.publish_due_posts, "main", lambda: seen.append(list(sys.argv))):
        run_main(["--publish-due", "--live"], ENV_OK)
        run_main(["--publish-due"])
    assert seen == [["publish_due_posts.py", "--dry-run"]] * 2


def test_sync_to_wix_defaults_to_dry_run():
    rec = Recorder()
    with mock.patch.object(runner, "http_json", rec.http_json):
        out = runner.sync_to_wix(_articles())
    assert rec.calls == []
    assert all(r["status"] == "DRAFT_SCHEDULED" for r in out)


if __name__ == "__main__":
    import socket

    def _no_net(*a, **k):
        raise RuntimeError("network disabled in offline tests")

    socket.socket.connect = _no_net  # type: ignore[assignment]
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"{len(tests)} passed")
