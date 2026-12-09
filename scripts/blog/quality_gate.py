#!/usr/bin/env python3
"""
Pre-publish quality gate for Shamrock Bail Bonds blog drafts.

publish_due_posts.py calls evaluate() for every due draft before it publishes.
The gate fails closed: a FAIL keeps the post as a draft and records the
reasons. A WARN is reported but does not block publishing.

Checks (ids and thresholds live in quality_gate_config.json):
  similarity.*  near-duplicate body text vs published posts + other scheduled drafts
  metadata.*    duplicate titles, slugs, SEO titles, meta descriptions, hero reuse
  voice.*       humanized-voice heuristics (AI-tell phrases, rhythm, readability)
  compliance.*  Shamrock rules (phones, premium wording, Rule 3.130, no speed or
                marketing claims, surety names, fees, hours, legal-review holds)
  structure.*   required fields, placeholders, manifest membership, length
  links.*       internal links must resolve; external 404s warn

Everything here is pure Python with no third-party packages. Only
check_links() touches the network (HEAD/GET), and only when a link
checker is passed in. WixReader only issues GET requests.

CLI (read-only, never publishes):
  python3 scripts/blog/quality_gate.py --corpus-file corpus.json --all-scheduled
  python3 scripts/blog/quality_gate.py --fetch --draft-id <id>
"""
from __future__ import annotations

import argparse
import difflib
import json
import math
import os
import re
import statistics
import sys
import urllib.error
import urllib.request
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_CONFIG_PATH = HERE / "quality_gate_config.json"

PASS, WARN, FAIL = "PASS", "WARN", "FAIL"

_WORD_RE = re.compile(r"[a-z0-9]+(?:['’][a-z]+)?")
# Split after . ! ? unless the period ends a common abbreviation ("St. Lucie", "Fla. Stat.", "U.S.").
_SENT_SPLIT_RE = re.compile(
    r"(?<=[.!?])(?<!\bSt\.)(?<!\bFt\.)(?<!\bMt\.)(?<!\bDr\.)(?<!\bMr\.)(?<!\bMs\.)(?<!\bMrs\.)"
    r"(?<!\bFla\.)(?<!\bStat\.)(?<!\bU\.S\.)(?<!\bNo\.)(?<!\bvs\.)(?<!\bv\.)"
    r"\s+(?=[\"'“(]?[A-Z0-9])"
)
_PHONE_RE = re.compile(r"\(?\b(\d{3})\)?[\s.\-–]*(\d{3})[\s.\-–]*(\d{4})\b")
_DOLLAR_RE = re.compile(r"\$\s?(\d[\d,]*)")
_FACT_RE = re.compile(r"\b(?:[A-Z][a-zA-Z'’]{2,}|\d{3,}[\d,]*)\b")
_URL_RE = re.compile(r"https?://[^\s)\]>\"']+")
_STOP = set(
    "a an the and or of to in on at by for with from as is are was were be been it its this that these those "
    "you your we our they their he she his her them i not no do does did can could will would should may might "
    "if then than so such into over under about after before during while within without per".split()
)


# --------------------------------------------------------------------------- config

def load_config(path: str | Path | None = None, overrides: dict | None = None) -> dict:
    cfg = json.loads(Path(path or DEFAULT_CONFIG_PATH).read_text(encoding="utf-8"))
    if overrides:
        _deep_update(cfg, overrides)
    return cfg


def _deep_update(base: dict, upd: dict) -> None:
    for k, v in upd.items():
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            _deep_update(base[k], v)
        else:
            base[k] = v


# --------------------------------------------------------------------------- post normalization

def _text_of(node: dict) -> str:
    if not isinstance(node, dict):
        return ""
    if node.get("type") == "TEXT":
        return (node.get("textData") or {}).get("text") or ""
    return "".join(_text_of(n) for n in node.get("nodes") or [])


def blocks_from_rich_content(rich: dict | None) -> list[list[str]]:
    """Flatten Wix Ricos rich content into [kind, text] blocks.

    kind: H heading, P paragraph, LI list item, Q quote, TD table cell, IMG image alt.
    Mirrors the compact form used for calibration fixtures.
    """
    out: list[list[str]] = []

    def walk(nodes, in_list: bool) -> None:
        for n in nodes or []:
            t = n.get("type")
            if t == "HEADING":
                out.append(["H", _text_of(n)])
            elif t == "PARAGRAPH":
                txt = _text_of(n)
                if txt.strip():
                    out.append(["LI" if in_list else "P", txt])
            elif t == "LIST_ITEM":
                walk(n.get("nodes"), True)
            elif t == "BLOCKQUOTE":
                txt = _text_of(n)
                if txt.strip():
                    out.append(["Q", txt])
            elif t == "TABLE_CELL":
                txt = _text_of(n)
                if txt.strip():
                    out.append(["TD", txt])
            elif t == "IMAGE":
                out.append(["IMG", ((n.get("imageData") or {}).get("altText")) or ""])
            elif n.get("nodes"):
                walk(n.get("nodes"), in_list)

    walk((rich or {}).get("nodes"), False)
    return out


def links_from_rich_content(rich: dict | None) -> list[str]:
    found: list[str] = []

    def walk(o) -> None:
        if isinstance(o, list):
            for x in o:
                walk(x)
        elif isinstance(o, dict):
            link = o.get("link")
            if isinstance(link, dict) and isinstance(link.get("url"), str):
                found.append(link["url"])
            for v in o.values():
                walk(v)

    walk(rich or {})
    return list(dict.fromkeys(found))


def normalize_post(obj: dict, source: str | None = None, target_date: str | None = None) -> dict:
    """Accept a raw Wix draftPost/post or a compact calibration record."""
    if "blocks" in obj:
        post = dict(obj)
    else:
        rich = obj.get("richContent")
        tags = (obj.get("seoData") or {}).get("tags") or []
        seo_title = next((t.get("children") for t in tags if t.get("type") == "title"), None)
        meta = next(
            ((t.get("props") or {}).get("content") for t in tags
             if t.get("type") == "meta" and (t.get("props") or {}).get("name") == "description"),
            None,
        )
        hero = obj.get("heroImage") or (((obj.get("media") or {}).get("wixMedia") or {}).get("image")) or None
        post = {
            "id": obj.get("id"),
            "status": obj.get("status"),
            "title": obj.get("title"),
            "slug": obj.get("slug") or ((obj.get("slugs") or [None])[0]) or obj.get("seoSlug"),
            "excerpt": obj.get("excerpt"),
            "seoTitle": seo_title,
            "metaDesc": meta,
            "hero": {"id": hero.get("id"), "url": hero.get("url"), "alt": hero.get("altText")} if hero else None,
            "categoryIds": obj.get("categoryIds") or [],
            "createdDate": obj.get("createdDate"),
            "firstPublishedDate": obj.get("firstPublishedDate"),
            "blocks": blocks_from_rich_content(rich),
            "links": links_from_rich_content(rich),
        }
    post["source"] = source or post.get("source") or ("published" if post.get("firstPublishedDate") else "draft")
    if target_date:
        post["target_date"] = target_date
    return post


def slugify(title: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (title or "").lower().replace("&", " "))
    return s.strip("-")


def body_text(post: dict) -> str:
    return "\n".join(b[1] for b in post.get("blocks") or [] if b[0] != "IMG")


def all_text(post: dict) -> str:
    parts = [post.get("title") or "", post.get("excerpt") or "", post.get("seoTitle") or "", post.get("metaDesc") or ""]
    return "\n".join(parts + [body_text(post)])


def words(text: str) -> list[str]:
    return _WORD_RE.findall((text or "").lower())


def sentences(text: str) -> list[str]:
    out = []
    for line in (text or "").split("\n"):
        line = line.strip()
        if not line:
            continue
        out.extend(s.strip() for s in _SENT_SPLIT_RE.split(line) if s.strip())
    return out


def post_date(post: dict) -> date | None:
    raw = post.get("target_date") or post.get("firstPublishedDate")
    if not raw:
        return None
    try:
        return date.fromisoformat(str(raw)[:10])
    except ValueError:
        return None


# --------------------------------------------------------------------------- findings

class Findings:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.items: list[dict] = []

    def add(self, check: str, message: str, evidence: str | None = None) -> None:
        sev = self.cfg.get("severity", {}).get(check, "fail")
        if sev == "off":
            return
        item = {"check": check, "severity": sev, "message": message}
        if evidence:
            item["evidence"] = evidence[:240]
        key = (check, message, item.get("evidence"))
        if any((i["check"], i["message"], i.get("evidence")) == key for i in self.items):
            return
        self.items.append(item)

    @property
    def failures(self):
        return [i for i in self.items if i["severity"] == "fail"]

    @property
    def warnings(self):
        return [i for i in self.items if i["severity"] == "warn"]


def _snippet(text: str, m: re.Match, pad: int = 60) -> str:
    return text[max(0, m.start() - pad): m.end() + pad].replace("\n", " ").strip()


# --------------------------------------------------------------------------- corpus + similarity

class Corpus:
    """Published posts + scheduled drafts, prepared once per run."""

    def __init__(self, posts: list[dict], cfg: dict):
        self.cfg = cfg
        scfg = cfg["similarity"]
        self.k = int(scfg["shingle_size"])
        self.posts: dict[str, dict] = {}
        for p in posts:
            if p.get("id"):
                self.posts[p["id"]] = p
        self._prepare()

    def add(self, post: dict) -> None:
        """Add/replace one post (e.g. the freshly fetched draft) and re-prepare."""
        self.posts[post["id"]] = post
        self._prepare()

    def _prepare(self) -> None:
        scfg = self.cfg["similarity"]
        stop = set(scfg.get("title_stopwords") or [])
        self.title_df = Counter()
        for p in self.posts.values():
            self.title_df.update(set(words(p.get("title") or "")))
        df_max = int(scfg["entity_title_df_max"])
        self.block_df = Counter()
        self.raw_block_df = Counter()
        for p in self.posts.values():
            p["_entities"] = {
                t for t in words(p.get("title") or "")
                if t not in stop and not t.isdigit() and self.title_df[t] <= df_max
            }
            body = [b[1] for b in p.get("blocks") or [] if b[0] != "IMG"]
            p["_nblocks"] = [self._mask(t, p["_entities"]) for t in body]
            p["_rblocks"] = [" ".join(words(t)) for t in body]
            self.block_df.update(set(nb for nb in p["_nblocks"] if nb))
            self.raw_block_df.update(set(rb for rb in p["_rblocks"] if rb))
        tmin = int(scfg["template_min_docs"])
        doc_tokens = {}
        for pid, p in self.posts.items():
            full = " ".join(p["_nblocks"]).split()
            # A block is template when its masked OR unmasked text recurs in >= tmin posts.
            keep = [
                (nb, rb) for nb, rb in zip(p["_nblocks"], p["_rblocks"])
                if self.block_df[nb] < tmin and self.raw_block_df[rb] < tmin
            ]
            uniq = " ".join(nb for nb, _ in keep).split()
            # Unmasked unique text: a copy keeps the original's names, so
            # containment on raw tokens is the sharper copy signal.
            p["_uniq_raw_sh"] = self._block_shingles([rb for _, rb in keep])
            p["_full_sh"] = self._shingles(full)
            p["_raw_sh"] = self._block_shingles(p["_rblocks"])
            p["_uniq_sh"] = self._shingles(uniq)
            p["_n_full"] = len(full)
            p["_n_uniq"] = len(uniq)
            doc_tokens[pid] = [t for t in uniq if t not in _STOP and t != "<e>"]
        # "Facts": capitalized words and numbers that are rare across the corpus
        # (jail names, streets, ZIPs, cities). Template siblings share wording
        # but not facts; a copied post shares both.
        fact_df = Counter()
        for p in self.posts.values():
            p["_facts_all"] = set(
                t.lower() for t in _FACT_RE.findall(body_text(p))
            )
            fact_df.update(p["_facts_all"])
        fmax = max(3, int(len(self.posts) * float(scfg.get("fact_df_max_share", 0.03))))
        for p in self.posts.values():
            p["_facts"] = {t for t in p["_facts_all"] if fact_df[t] <= fmax}
        n = len(doc_tokens) or 1
        df = Counter()
        for toks in doc_tokens.values():
            df.update(set(toks))
        self.idf = {t: math.log((n + 1) / (c + 1)) + 1.0 for t, c in df.items()}
        for pid, toks in doc_tokens.items():
            tf = Counter(toks)
            vec = {t: c * self.idf.get(t, 1.0) for t, c in tf.items()}
            norm = math.sqrt(sum(v * v for v in vec.values())) or 1.0
            self.posts[pid]["_tfidf"] = {t: v / norm for t, v in vec.items()}

    @staticmethod
    def _mask(text: str, entities: set[str]) -> str:
        return " ".join("<e>" if t in entities else t for t in words(text))

    def _shingles(self, toks: list[str]) -> set:
        k = self.k
        if len(toks) < k:
            return {tuple(toks)} if toks else set()
        return {tuple(toks[i:i + k]) for i in range(len(toks) - k + 1)}

    def _block_shingles(self, blocks: list[str]) -> set:
        """Shingles inside each block only, so removed blocks leave no seams."""
        out: set = set()
        for b in blocks:
            out |= self._shingles(b.split())
        return out

    def others(self, post_id: str):
        return [p for pid, p in self.posts.items() if pid != post_id]


def jaccard(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def containment(a: set, b: set) -> float:
    """Share of a's items that also appear in b."""
    if not a or not b:
        return 0.0
    return len(a & b) / len(a)


def cosine(a: dict, b: dict) -> float:
    if not a or not b:
        return 0.0
    if len(a) > len(b):
        a, b = b, a
    return sum(v * b.get(t, 0.0) for t, v in a.items())


def _label(p: dict) -> str:
    return f"{(p.get('title') or '')[:80]} [{p.get('source')}:{p.get('id')}]"


def check_similarity(post: dict, corpus: Corpus, cfg: dict, f: Findings, scores: dict) -> None:
    s = cfg["similarity"]
    me = corpus.posts[post["id"]]
    best_full = (0.0, None)
    best_uj = (0.0, None)
    best_uc = (0.0, None)
    best_copy = (0.0, None, 0.0, 0.0)
    best_subject = (0.0, None, 0.0)
    min_cmp = int(s["unique_min_words_to_compare"])
    min_facts = int(s["copy_min_facts"])
    for o in corpus.others(post["id"]):
        if me["_n_uniq"] >= min_cmp and len(me["_facts"]) >= min_facts:
            uc = containment(me["_uniq_raw_sh"], o["_raw_sh"])
            fc = containment(me["_facts"], o["_facts"])
            score = min(uc, fc)
            if score > best_copy[0]:
                best_copy = (score, o, uc, fc)
            if len(o["_facts"]) >= min_facts and fc >= best_subject[0]:
                back = containment(o["_facts"], me["_facts"])
                if (fc, back) > (best_subject[0], best_subject[2]):
                    best_subject = (fc, o, back)
        jf = jaccard(me["_full_sh"], o["_full_sh"])
        if jf > best_full[0]:
            best_full = (jf, o)
        if me["_n_uniq"] >= min_cmp and o["_n_uniq"] >= min_cmp:
            ju = jaccard(me["_uniq_sh"], o["_uniq_sh"])
            if ju > best_uj[0]:
                best_uj = (ju, o)
            cu = cosine(me["_tfidf"], o["_tfidf"])
            if cu > best_uc[0]:
                best_uc = (cu, o)
    n_full = me["_n_full"] or 1
    share = 1.0 - (me["_n_uniq"] / n_full)
    scores["similarity"] = {
        "max_full_jaccard": round(best_full[0], 3),
        "max_full_match": _label(best_full[1]) if best_full[1] else None,
        "max_unique_jaccard": round(best_uj[0], 3),
        "max_unique_jaccard_match": _label(best_uj[1]) if best_uj[1] else None,
        "max_unique_cosine": round(best_uc[0], 3),
        "max_unique_cosine_match": _label(best_uc[1]) if best_uc[1] else None,
        "copy_score": round(best_copy[0], 3),
        "copy_unique_containment": round(best_copy[2], 3),
        "copy_fact_containment": round(best_copy[3], 3),
        "copy_match": _label(best_copy[1]) if best_copy[1] else None,
        "unique_words": me["_n_uniq"],
        "facts": len(me["_facts"]),
        "same_subject_fact_overlap": round(best_subject[0], 3),
        "same_subject_reverse_overlap": round(best_subject[2], 3),
        "same_subject_match": _label(best_subject[1]) if best_subject[1] else None,
        "body_words": me["_n_full"],
        "boilerplate_share": round(share, 3),
    }
    if best_full[0] >= s["full_jaccard_fail"]:
        f.add("similarity.full_copy",
              f"body is a near-copy of another post (5-gram Jaccard {best_full[0]:.2f} >= {s['full_jaccard_fail']})",
              _label(best_full[1]))
    if best_copy[0] >= s["copy_score_fail"]:
        f.add("similarity.copied_content",
              f"{best_copy[2]:.0%} of this post's specific text and {best_copy[3]:.0%} of its facts (names, addresses, "
              f"numbers) already appear in another post (copy score {best_copy[0]:.2f} >= {s['copy_score_fail']})",
              _label(best_copy[1]))
    elif best_copy[0] >= s["copy_score_warn"]:
        f.add("similarity.copied_content_close",
              f"copy score {best_copy[0]:.2f} (specific text {best_copy[2]:.0%}, facts {best_copy[3]:.0%} shared)",
              _label(best_copy[1]))
    if best_subject[1] is not None and min(best_subject[0], best_subject[2]) >= s["same_subject_mutual_fail"]:
        f.add("similarity.same_subject",
              f"covers the same subject as another post: {best_subject[0]:.0%} of its facts appear there and "
              f"{best_subject[2]:.0%} of that post's facts appear here",
              _label(best_subject[1]))
    elif best_subject[0] >= s["same_subject_warn"]:
        f.add("similarity.same_subject_overlap",
              f"{best_subject[0]:.0%} of this post's facts (names, addresses, numbers) already appear in another post",
              _label(best_subject[1]))
    if best_uj[0] >= s["unique_jaccard_fail"] or best_uc[0] >= s["unique_cosine_fail"]:
        o = best_uj[1] if best_uj[0] >= s["unique_jaccard_fail"] else best_uc[1]
        f.add("similarity.unique_body",
              f"post-specific text duplicates another post (unique Jaccard {best_uj[0]:.2f}, TF-IDF cosine {best_uc[0]:.2f})",
              _label(o))
    elif best_uj[0] >= s["unique_jaccard_warn"] or best_uc[0] >= s["unique_cosine_warn"]:
        o = best_uj[1] if best_uj[0] >= s["unique_jaccard_warn"] else best_uc[1]
        f.add("similarity.unique_body_close",
              f"post-specific text is close to another post (unique Jaccard {best_uj[0]:.2f}, TF-IDF cosine {best_uc[0]:.2f})",
              _label(o))
    if me["_n_uniq"] < s["unique_words_fail_below"]:
        f.add("similarity.boilerplate_clone",
              f"only {me['_n_uniq']} words of body text are not shared template (< {s['unique_words_fail_below']}); "
              "the post is the template with the title swapped")
    elif me["_n_uniq"] < s["unique_words_warn_below"]:
        f.add("similarity.thin_unique_body",
              f"only {me['_n_uniq']} words of body text are post-specific (< {s['unique_words_warn_below']})")
    if share > s["boilerplate_share_warn"] and me["_n_uniq"] >= s["unique_words_fail_below"]:
        f.add("similarity.boilerplate_share",
              f"{share:.0%} of the body is shared template text (> {s['boilerplate_share_warn']:.0%})")


def _norm_title(t: str | None) -> str:
    t = (t or "").lower().replace("&", " and ")
    t = re.sub(r"\d+", "#", t)
    return " ".join(re.findall(r"[a-z#]+", t))


def _norm_meta(t: str | None) -> str:
    return " ".join(re.findall(r"[a-z]+", (t or "").lower()))


def check_metadata(post: dict, corpus: Corpus, cfg: dict, f: Findings) -> None:
    s = cfg["similarity"]
    title_n = _norm_title(post.get("title"))
    seo_n = _norm_title(post.get("seoTitle"))
    meta_n = _norm_meta(post.get("metaDesc") or post.get("excerpt"))
    slug = post.get("slug") or slugify(post.get("title") or "")
    base_slug = re.sub(r"-\d+$", "", slug)
    hero_id = (post.get("hero") or {}).get("id")
    pdate = post_date(post)
    best_ratio = (0.0, None)
    best_meta = (0.0, None)
    for o in corpus.others(post["id"]):
        o_title = _norm_title(o.get("title"))
        if title_n and title_n == o_title:
            f.add("metadata.duplicate_title", "title duplicates another post (ignoring case, punctuation and digits)", _label(o))
        elif title_n and o_title:
            r = difflib.SequenceMatcher(None, title_n, o_title).ratio()
            if r > best_ratio[0]:
                best_ratio = (r, o)
        o_slug = o.get("slug") or slugify(o.get("title") or "")
        if slug and o_slug and (slug == o_slug or re.sub(r"-\d+$", "", o_slug) == base_slug):
            f.add("metadata.duplicate_slug",
                  f"slug '{slug}' collides with '{o_slug}' (Wix would publish it as a -1 copy)", _label(o))
        if seo_n and seo_n == _norm_title(o.get("seoTitle")):
            f.add("metadata.duplicate_seo_title", "SEO title duplicates another post", _label(o))
        o_meta = _norm_meta(o.get("metaDesc") or o.get("excerpt"))
        if meta_n and o_meta:
            if meta_n == o_meta:
                f.add("metadata.duplicate_meta_description", "meta description duplicates another post", _label(o))
            else:
                r = difflib.SequenceMatcher(None, meta_n, o_meta).ratio()
                if r > best_meta[0]:
                    best_meta = (r, o)
        o_hero = (o.get("hero") or {}).get("id")
        od = post_date(o)
        if hero_id and o_hero == hero_id and pdate and od and abs((pdate - od).days) <= s["hero_reuse_days"]:
            f.add("metadata.hero_reused",
                  f"hero image also used by a post dated {od.isoformat()} (within {s['hero_reuse_days']} days)", _label(o))
    if best_ratio[0] >= s["title_similar_warn"]:
        f.add("metadata.similar_title", f"title is {best_ratio[0]:.0%} similar to another post", _label(best_ratio[1]))
    if best_meta[0] >= s["meta_similar_warn"]:
        f.add("metadata.similar_meta_description", f"meta description is {best_meta[0]:.0%} similar to another post",
              _label(best_meta[1]))
    # Collapse repeated hero findings into one line per check to keep reports readable.
    _collapse(f, "metadata.hero_reused")


def _collapse(f: Findings, check: str) -> None:
    hits = [i for i in f.items if i["check"] == check]
    if len(hits) <= 1:
        return
    first = hits[0]
    first["message"] += f" (+{len(hits) - 1} more)"
    f.items = [i for i in f.items if i["check"] != check or i is first]


# --------------------------------------------------------------------------- voice

def _syllables(word: str) -> int:
    w = word.lower().strip("'’")
    if len(w) <= 3:
        return 1
    w = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", w)
    w = re.sub(r"^y", "", w)
    return max(1, len(re.findall(r"[aeiouy]{1,2}", w)))


def fk_grade(text: str) -> float | None:
    sents = [s for s in sentences(text) if len(words(s)) >= 3]
    ws = words(text)
    if len(sents) < 3 or len(ws) < 50:
        return None
    syl = sum(_syllables(w) for w in ws if not w.isdigit())
    return round(0.39 * (len(ws) / len(sents)) + 11.8 * (syl / len(ws)) - 15.59, 1)


def _cv(vals: list[int]) -> float:
    if len(vals) < 2:
        return 1.0
    m = statistics.mean(vals)
    return statistics.pstdev(vals) / m if m else 0.0


def check_voice(post: dict, cfg: dict, f: Findings, scores: dict) -> None:
    v = cfg["voice"]
    blocks = [b for b in post.get("blocks") or [] if b[0] != "IMG"]
    text = body_text(post)
    low = (post.get("title") or "").lower() + "\n" + text.lower()
    n_words = len(words(text)) or 1

    strong = [p for p in v["strong_phrases"] if p.lower() in low]
    strong_hits = sum(low.count(p.lower()) for p in strong)
    soft_hits = {p: low.count(p.lower()) for p in v["soft_phrases"] if p.lower() in low}
    cg = low.count("comprehensive guide")
    em = text.count("—") + len(re.findall(r"\s–\s", text)) + text.count("--")
    em_per_k = em * 1000.0 / n_words

    prose = [b[1] for b in blocks if b[0] in ("P", "Q")]
    sents = [s for s in sentences("\n".join(prose)) if len(words(s)) >= 2]
    slen = [len(words(s)) for s in sents]
    openers = [words(s)[0] for s in sents if words(s)]
    top_opener = Counter(openers).most_common(1)[0] if openers else (None, 0)
    run, max_run, prev = 0, 0, None
    for o in openers:
        run = run + 1 if o == prev else 1
        prev = o
        max_run = max(max_run, run)
    plen = [len(words(b[1])) for b in blocks if b[0] == "P" and len(words(b[1])) >= 8]
    li_words = sum(len(words(b[1])) for b in blocks if b[0] == "LI")
    n_head = sum(1 for b in blocks if b[0] == "H")
    grade = fk_grade("\n".join(prose + [b[1] for b in blocks if b[0] == "LI"]))

    scores["voice"] = {
        "ai_phrases": strong, "ai_phrase_hits": strong_hits, "soft_phrases": soft_hits,
        "em_dash_per_1000": round(em_per_k, 1), "sentences": len(sents),
        "sentence_length_cv": round(_cv(slen), 2) if slen else None,
        "top_opener": top_opener[0], "top_opener_share": round(top_opener[1] / len(openers), 2) if openers else None,
        "max_consecutive_opener": max_run, "paragraph_length_cv": round(_cv(plen), 2) if plen else None,
        "fk_grade": grade, "list_word_share": round(li_words / n_words, 2),
        "headings_per_100_words": round(n_head * 100.0 / n_words, 2),
    }

    if strong_hits >= v["strong_phrase_fail_at"]:
        f.add("voice.ai_phrases_heavy", f"{strong_hits} AI-tell phrases (>= {v['strong_phrase_fail_at']}): {', '.join(strong)}")
    elif strong_hits >= v["strong_phrase_warn_at"]:
        f.add("voice.ai_phrases", f"AI-tell phrases: {', '.join(strong)}")
    if sum(soft_hits.values()) >= v["soft_phrase_warn_at"]:
        f.add("voice.soft_phrases", f"stacked generic phrasing: {', '.join(f'{k} x{c}' for k, c in soft_hits.items())}")
    if cg >= v["comprehensive_guide_warn_at"]:
        f.add("voice.comprehensive_guide", f"'comprehensive guide' used {cg} times")
    if em_per_k >= v["em_dash_per_1000_fail"]:
        f.add("voice.em_dash_heavy", f"{em_per_k:.1f} em dashes per 1,000 words (>= {v['em_dash_per_1000_fail']})")
    elif em_per_k >= v["em_dash_per_1000_warn"]:
        f.add("voice.em_dash", f"{em_per_k:.1f} em dashes per 1,000 words (>= {v['em_dash_per_1000_warn']})")
    if len(sents) >= v["min_sentences_for_rhythm"]:
        cv = _cv(slen)
        if cv < v["sentence_length_cv_warn_below"]:
            f.add("voice.flat_rhythm", f"sentence lengths barely vary (CV {cv:.2f} < {v['sentence_length_cv_warn_below']})")
        share = top_opener[1] / len(openers) if openers else 0
        if share > v["opener_share_warn"]:
            f.add("voice.repeated_openers", f"{share:.0%} of sentences start with '{top_opener[0]}'")
    if max_run >= v["consecutive_opener_warn"]:
        f.add("voice.repeated_openers", f"{max_run} sentences in a row start with the same word")
    if len(plen) >= v["min_paragraphs_for_uniformity"] and _cv(plen) < v["paragraph_length_cv_warn_below"]:
        f.add("voice.uniform_paragraphs", f"paragraph lengths are uniform (CV {_cv(plen):.2f})")
    if grade is not None and (grade > v["grade_warn_above"] or grade < v["grade_warn_below"]):
        f.add("voice.readability_grade",
              f"reading grade {grade} (target {v['grade_target_min']}-{v['grade_target_max']}, warn outside "
              f"{v['grade_warn_below']}-{v['grade_warn_above']})")
    if li_words / n_words > v["list_word_share_warn"]:
        f.add("voice.list_heavy", f"{li_words / n_words:.0%} of words are in bullet lists")
    if n_head * 100.0 / n_words > v["headings_per_100_words_warn"]:
        f.add("voice.heading_heavy", f"{n_head} headings for {n_words} words")


# --------------------------------------------------------------------------- compliance

def _sentence_at_safe(text: str, m: re.Match) -> str:
    """Sentence around a match, not split on decimals like 3.130 or $25,000."""
    start = m.start()
    i = start
    while i > 0:
        ch = text[i - 1]
        if ch == "\n" or (ch in ".?!" and (i >= len(text) or text[i:i + 1].isspace())):
            break
        i -= 1
    j = m.end()
    while j < len(text):
        ch = text[j]
        if ch == "\n" or (ch in ".?!" and (j + 1 >= len(text) or text[j + 1].isspace())):
            break
        j += 1
    return text[i:j]


def check_compliance(post: dict, cfg: dict, f: Findings, is_new_post: bool = True) -> None:
    c = cfg["compliance"]
    text = all_text(post)
    flat = re.sub(r"[‐‑‒–—]", "-", text)

    for m in _PHONE_RE.finditer(text):
        digits = "".join(m.groups())
        if digits in c["forbidden_phone_digits"]:
            f.add("compliance.wrong_phone_955", "retired number 239-955-0301 must never appear", _snippet(text, m))
        before = text[max(0, m.start() - 60): m.start()]
        if re.search(r"(?:spanish|español|espanol)[^\d\n·|]{0,25}$", before, re.I) and digits != c["spanish_line_digits"]:
            f.add("compliance.spanish_line", "the Spanish line is (727) 295-2245", _snippet(text, m))
        if digits == c["office_line_digits"]:
            # Hard fail: a jail/dispatch label sits directly on the number,
            # e.g. "Jail phone: (239) 332-2245" or "24/7 Dispatch: 239-332-2245".
            label = re.search(
                r"(jail|dispatch|detention(?: center)?|sheriff(?:'s office)?|booking|inmate(?: info(?:rmation)?)?)"
                r"(?:\s+(?:phone|line|number|desk|tel))?\s*[:#\-–]?\s*\(?$",
                before, re.I,
            )
            jail_at = re.search(r"call\s+(?:the\s+)?(?:\w+\s+){0,3}(?:jail|detention center|sheriff)\s+at\s*\(?$", before, re.I)
            sentence_before = re.split(r"[.!?\n]\s", before)[-1]
            near = re.search(r"jail phone|dispatch|detention center|sheriff", sentence_before, re.I)
            if label or jail_at:
                f.add("compliance.office_line_as_jail",
                      "(239) 332-2245 is Shamrock's office line; it must not be presented as a jail/dispatch number",
                      _snippet(text, m))
            elif near:
                f.add("compliance.office_line_near_dispatch_label",
                      f"office line (239) 332-2245 shares a sentence with '{near.group(0)}'; make sure it reads as Shamrock's line",
                      _snippet(text, m))
    for pat in c["license_patterns"]:
        for m in re.finditer(re.escape(pat), text):
            f.add("compliance.license_number", f"'{pat}' must not appear", _snippet(text, m))

    canonical = c["canonical_premium"].lower()
    for pat in c["premium_bad_patterns"]:
        for m in re.finditer(pat, text, re.I):
            f.add("compliance.premium_wording",
                  f"premium must read '{c['canonical_premium']}' (found '{m.group(0)}')", _snippet(text, m))
    for m in re.finditer(r"\b10\s?%", text):
        sent = _sentence_at_safe(text, m)
        if "$100" not in sent and not re.search(r"(?:exactly|flat|statutory)\s+10\s?%|10\s?%\s+(?:flat|statutory)", sent, re.I):
            f.add("compliance.premium_missing_minimum",
                  "10% is mentioned without the '$100 per charge, whichever is higher' minimum", sent.strip())
    if re.search(r"\b10\s?%", text) and canonical not in flat.lower().replace("  ", " "):
        f.add("compliance.premium_missing_minimum",
              f"post mentions 10% but never states '{c['canonical_premium']}'")

    for m in re.finditer(r"3\.131\b", text):
        f.add("compliance.rule_3131", "cite Fla. R. Crim. P. 3.130 (first appearance), never 3.131", _snippet(text, m))
    if re.search(r"first appearance", text, re.I) and "3.130" not in text:
        f.add("compliance.first_appearance_without_3130", "first appearance is discussed without citing Rule 3.130")

    allow_speed = [re.compile(p, re.I) for p in c["speed_allow_if_sentence"]]
    for pat in c["speed_patterns"]:
        for m in re.finditer(pat, text, re.I):
            if "\n" in m.group(0):
                continue  # spans two blocks (e.g. a phone number line, then an "Hours ..." heading)
            sent = _sentence_at_safe(text, m)
            if any(a.search(sent) for a in allow_speed):
                continue
            f.add("compliance.speed_claim", f"speed/release-time claim '{m.group(0)}'", sent.strip())

    allow_mk = [re.compile(p, re.I) for p in c["marketing_allow_if_sentence"]]
    for pat in c["marketing_patterns"]:
        for m in re.finditer(pat, text, re.I):
            sent = _sentence_at_safe(text, m)
            if any(a.search(sent) for a in allow_mk):
                continue
            f.add("compliance.marketing_claim", f"prohibited claim '{m.group(0)}'", sent.strip())

    flags = 0 if c.get("surety_patterns_case_sensitive") else re.I
    for pat in c["surety_patterns"]:
        for m in re.finditer(pat, text, flags):
            f.add("compliance.surety_named", f"surety/carrier name '{m.group(0)}' must not appear", _snippet(text, m))

    for m in re.finditer(r"\btransfer\b", text, re.I):
        sent = _sentence_at_safe(text, m)
        if not re.search(r"\bfee", sent, re.I):
            continue
        for dm in _DOLLAR_RE.finditer(sent):
            amt = int(dm.group(1).replace(",", ""))
            if amt < 1000 and amt != 100:
                f.add("compliance.transfer_fee", f"transfer fee is $100 (found ${amt})", sent.strip())
    for m in re.finditer(r"\bwaiv(?:e|ed|er|es|ing)\b", text, re.I):
        sent = _sentence_at_safe(text, m)
        if re.search(r"\btransfer fee|\bfees?\b", sent, re.I) and c["canonical_waiver"].lower() not in sent.lower():
            f.add("compliance.waiver_wording", f"waiver must read '{c['canonical_waiver']}'", sent.strip())

    if re.search(r"walk-in|office hours|business hours|open (?:mon|monday)", flat, re.I):
        canon = re.sub(r"[‐‑‒–—]", "-", c["canonical_hours"]).lower()
        if canon not in flat.lower():
            f.add("compliance.hours_wording", f"hours must read '{c['canonical_hours']}'")

    for rule in c["legal_review_patterns"]:
        if rule["id"] == "fed_immigration_15" and not is_new_post:
            continue
        for m in re.finditer(rule["pattern"], text, re.I):
            f.add("compliance.legal_review_hold", rule["message"], _snippet(text, m))


# --------------------------------------------------------------------------- structure + links

def check_structure(post: dict, cfg: dict, f: Findings, scores: dict, manifest_item: dict | None) -> None:
    st = cfg["structure"]
    c = cfg["compliance"]
    if not (post.get("title") or "").strip():
        f.add("structure.missing_title", "title is empty")
    if not (post.get("excerpt") or "").strip():
        f.add("structure.missing_excerpt", "excerpt is empty")
    if not (post.get("metaDesc") or "").strip():
        f.add("structure.missing_meta_description", "SEO meta description is empty (Wix will fall back to the excerpt)")
    hero = post.get("hero") or {}
    if not hero.get("id") and not hero.get("url"):
        f.add("structure.missing_hero", "hero image is missing")
    elif not (hero.get("alt") or "").strip():
        f.add("structure.missing_hero_alt", "hero image has no alt text")
    if not post.get("categoryIds"):
        f.add("structure.missing_category", "no category assigned")
    n = len(words(body_text(post)))
    scores["word_count"] = n
    if n < st["min_words_fail"]:
        f.add("structure.too_short", f"{n} words (< {st['min_words_fail']})")
    elif n < st["min_words_warn"]:
        f.add("structure.short", f"{n} words (< {st['min_words_warn']})")
    text = all_text(post)
    for pat in c["placeholder_patterns"]:
        for m in re.finditer(pat, text):
            f.add("structure.placeholder", f"placeholder text '{m.group(0)}'", _snippet(text, m))
    md_hits = []
    for b in post.get("blocks") or []:
        for pat in c["markdown_artifact_patterns"]:
            mm = re.search(pat, b[1], re.M)
            if mm:
                md_hits.append(mm.group(0))
    if md_hits:
        f.add("structure.markdown_artifact",
              f"raw Markdown shows as literal text on the page ({len(md_hits)}x, e.g. '{md_hits[0].strip()}')")
    if len(post.get("metaDesc") or "") > st["meta_description_max_chars"]:
        f.add("structure.meta_too_long", f"meta description is {len(post['metaDesc'])} chars (> {st['meta_description_max_chars']})")
    if len(post.get("seoTitle") or "") > st["seo_title_max_chars"]:
        f.add("structure.seo_title_too_long", f"SEO title is {len(post['seoTitle'])} chars (> {st['seo_title_max_chars']})")
    if cfg["publishing"].get("require_calendar_manifest", True):
        if not manifest_item:
            f.add("structure.not_in_manifest", "draft id is not in any editorial calendar manifest")
        elif _norm_title(manifest_item.get("title")) != _norm_title(post.get("title")):
            f.add("structure.manifest_title_mismatch",
                  "Wix draft title does not match the calendar manifest title",
                  f"manifest: {manifest_item.get('title')!r} / wix: {post.get('title')!r}")


def extract_links(post: dict) -> list[str]:
    links = list(post.get("links") or [])
    for m in _URL_RE.finditer(body_text(post)):
        links.append(m.group(0).rstrip(".,;"))
    return list(dict.fromkeys(links))


class LinkChecker:
    """HEAD (falling back to GET) with a JSON file cache. Network use is explicit."""

    def __init__(self, cache_path: str | Path | None = None, timeout: int = 10, opener=None):
        self.cache_path = Path(cache_path) if cache_path else None
        self.timeout = timeout
        self.opener = opener or urllib.request.urlopen
        self.cache: dict[str, int | None] = {}
        if self.cache_path and self.cache_path.exists():
            try:
                self.cache = json.loads(self.cache_path.read_text())
            except ValueError:
                self.cache = {}

    def status(self, url: str) -> int | None:
        if url in self.cache:
            return self.cache[url]
        code = None
        for method in ("HEAD", "GET"):
            try:
                req = urllib.request.Request(url, method=method, headers={"User-Agent": "ShamrockBlogQualityGate/1.0"})
                with self.opener(req, timeout=self.timeout) as r:
                    code = getattr(r, "status", None) or r.getcode()
                if code and code < 400:
                    break
            except urllib.error.HTTPError as e:
                code = e.code
                if method == "HEAD" and e.code in (403, 405, 501):
                    continue
                break
            except Exception:
                code = None
        self.cache[url] = code
        return code

    def save(self) -> None:
        if self.cache_path:
            self.cache_path.parent.mkdir(parents=True, exist_ok=True)
            self.cache_path.write_text(json.dumps(self.cache, indent=1, sort_keys=True))


def check_links(post: dict, cfg: dict, f: Findings, checker: LinkChecker | None, scores: dict) -> None:
    own = set(cfg["structure"]["own_domains"])
    links = extract_links(post)
    scores["links"] = {"count": len(links), "checked": bool(checker)}
    if not checker:
        return
    for url in links:
        full = url
        if url.startswith("/"):
            full = f"https://www.shamrockbailbonds.biz{url}"
        if not full.startswith("http"):
            continue
        host = re.sub(r"^https?://", "", full).split("/")[0].lower()
        code = checker.status(full)
        ok = code is not None and code < 400
        if ok:
            continue
        if host in own:
            f.add("links.internal_broken", f"internal link does not resolve (HTTP {code})", full)
        elif code in (404, 410) or code is None:
            f.add("links.external_broken", f"external link failed (HTTP {code})", full)


# --------------------------------------------------------------------------- evaluate

def evaluate(post: dict, corpus: Corpus, cfg: dict, manifest_item: dict | None = None,
             link_checker: LinkChecker | None = None, is_new_post: bool = True) -> dict:
    """Run every check for one post. The post must already be in the corpus."""
    if post["id"] not in corpus.posts:
        corpus.add(post)
    f = Findings(cfg)
    scores: dict = {}
    check_similarity(post, corpus, cfg, f, scores)
    check_metadata(post, corpus, cfg, f)
    check_voice(post, cfg, f, scores)
    check_compliance(post, cfg, f, is_new_post=is_new_post)
    check_structure(post, cfg, f, scores, manifest_item)
    check_links(post, cfg, f, link_checker, scores)
    decision = FAIL if f.failures else (WARN if f.warnings else PASS)
    return {
        "post_id": post["id"],
        "title": post.get("title"),
        "target_date": post.get("target_date"),
        "decision": decision,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "failures": f.failures,
        "warnings": f.warnings,
        "scores": scores,
    }


def summary_markdown(reports: list[dict], heading: str = "Blog quality gate") -> str:
    counts = Counter(r["decision"] for r in reports)
    lines = [f"## {heading}", "",
             f"**{counts.get(PASS, 0)} pass · {counts.get(WARN, 0)} warn · {counts.get(FAIL, 0)} held (fail)**", ""]
    lines += ["| Date | Post | Decision | Reasons |", "|---|---|---|---|"]
    for r in reports:
        reasons = r["failures"] or r["warnings"]
        uniq = list(dict.fromkeys(i["check"] for i in reasons))
        txt = "; ".join(uniq[:6]) + (" …" if len(uniq) > 6 else "")
        icon = {"PASS": "✅", "WARN": "⚠️", "FAIL": "⛔"}[r["decision"]]
        lines.append(f"| {r.get('target_date') or ''} | {(r.get('title') or '')[:70].replace('|', '/')} | {icon} {r['decision']} | {txt} |")
    held = [r for r in reports if r["decision"] == FAIL]
    if held:
        lines += ["", "### Why posts were held", ""]
        for r in held:
            lines.append(f"**{r.get('title')}** (`{r['post_id']}`)")
            seen = set()
            for i in r["failures"]:
                key = (i["check"], i["message"])
                if key in seen:
                    continue
                seen.add(key)
                ev = f" — _{i['evidence'][:140]}_" if i.get("evidence") else ""
                lines.append(f"- `{i['check']}`: {i['message']}{ev}")
            lines.append("")
    return "\n".join(lines) + "\n"


def write_step_summary(markdown: str) -> None:
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(markdown)


# --------------------------------------------------------------------------- read-only Wix access

class WixReader:
    """GET-only access to the Wix Blog API for the gate."""

    def __init__(self, token: str, http_json):
        self.token = token
        self._http_json = http_json

    def _get(self, url: str) -> dict:
        return self._http_json(url, None, method="GET", auth=self.token)

    def get_draft(self, draft_id: str) -> dict:
        res = self._get(f"https://www.wixapis.com/blog/v3/draft-posts/{draft_id}?fieldsets=RICH_CONTENT")
        return res.get("draftPost") or {}

    def list_published(self, page_size: int = 50) -> list[dict]:
        out, offset = [], 0
        while True:
            res = self._get(
                "https://www.wixapis.com/blog/v3/posts?"
                f"paging.limit={page_size}&paging.offset={offset}&fieldsets=RICH_CONTENT&fieldsets=SEO&fieldsets=URL"
            )
            posts = res.get("posts") or []
            out.extend(posts)
            total = ((res.get("metaData") or {}).get("total")) or 0
            offset += len(posts)
            if not posts or offset >= total:
                break
        return out


def build_corpus_from_wix(reader: WixReader, scheduled: list[dict], cfg: dict, log=print) -> tuple[Corpus, dict]:
    """Published posts + every DRAFT_SCHEDULED manifest draft. Returns (corpus, drafts_by_id)."""
    posts = [normalize_post(p, "published") for p in reader.list_published()]
    published_ids = {p["id"] for p in posts}
    drafts: dict[str, dict] = {}
    for item in scheduled:
        did = item.get("draft_id")
        if not did or did in published_ids or did in drafts:
            continue
        try:
            raw = reader.get_draft(did)
        except Exception as exc:  # missing draft etc. is reported per post later
            log(f"  ⚠️ quality gate: could not read draft {did}: {str(exc)[:160]}")
            continue
        if raw:
            drafts[did] = normalize_post(raw, "draft", target_date=item.get("date"))
    return Corpus(posts + list(drafts.values()), cfg), drafts


# --------------------------------------------------------------------------- CLI

def _load_manifests() -> list[dict]:
    sys.path.insert(0, str(HERE))
    from publish_due_posts import load_all_calendars  # noqa: E402
    items = []
    for cal in load_all_calendars():
        items.extend(cal["items"])
    return items


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Read-only blog quality gate (never publishes)")
    ap.add_argument("--config", default=str(DEFAULT_CONFIG_PATH))
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--corpus-file", help="JSON with 'published' and 'drafts' lists (compact or raw Wix objects)")
    src.add_argument("--fetch", action="store_true", help="Read published posts + scheduled drafts from Wix (GET only)")
    ap.add_argument("--draft-id", action="append", help="Evaluate this draft (repeatable)")
    ap.add_argument("--all-scheduled", action="store_true", help="Evaluate every DRAFT_SCHEDULED manifest row")
    ap.add_argument("--check-links", action="store_true", help="HEAD-check links (network)")
    ap.add_argument("--report-dir", help="Write one JSON report per post here")
    ap.add_argument("--summary", help="Write the markdown summary here")
    args = ap.parse_args(argv)

    cfg = load_config(args.config)
    manifest = _load_manifests()
    by_id = {m.get("draft_id"): m for m in manifest if m.get("draft_id")}
    scheduled = [m for m in manifest if m.get("status") == "DRAFT_SCHEDULED"]

    if args.fetch:
        sys.path.insert(0, str(HERE))
        from publish_ready_posts import load_token, http_json  # noqa: E402
        corpus, drafts = build_corpus_from_wix(WixReader(load_token(), http_json), scheduled, cfg)
    else:
        data = json.loads(Path(args.corpus_file).read_text())
        posts = [normalize_post(p, "published") for p in data.get("published", [])]
        drafts = {}
        for group in ("drafts", "extra_drafts"):
            for p in data.get(group, []):
                item = by_id.get(p.get("id")) or {}
                drafts[p["id"]] = normalize_post(p, "draft", target_date=item.get("date"))
        corpus = Corpus(posts + list(drafts.values()), cfg)

    ids = list(args.draft_id or [])
    if args.all_scheduled:
        ids += [m["draft_id"] for m in sorted(scheduled, key=lambda m: m["date"]) if m["draft_id"] not in ids]
    checker = LinkChecker(timeout=cfg["structure"]["link_timeout_seconds"]) if args.check_links else None
    reports = []
    for did in ids:
        post = drafts.get(did) or corpus.posts.get(did)
        if not post:
            reports.append({"post_id": did, "title": (by_id.get(did) or {}).get("title"), "decision": FAIL,
                            "target_date": (by_id.get(did) or {}).get("date"),
                            "failures": [{"check": "structure.draft_unreadable", "severity": "fail",
                                          "message": "draft could not be read from Wix"}],
                            "warnings": [], "scores": {}})
            continue
        reports.append(evaluate(post, corpus, cfg, manifest_item=by_id.get(did), link_checker=checker))
    if args.report_dir:
        Path(args.report_dir).mkdir(parents=True, exist_ok=True)
        for r in reports:
            Path(args.report_dir, f"{r['post_id']}.json").write_text(json.dumps(r, indent=2, ensure_ascii=False))
    md = summary_markdown(reports)
    if args.summary:
        Path(args.summary).write_text(md)
    write_step_summary(md)
    print(md)
    return 1 if any(r["decision"] == FAIL for r in reports) else 0


if __name__ == "__main__":
    sys.exit(main())
