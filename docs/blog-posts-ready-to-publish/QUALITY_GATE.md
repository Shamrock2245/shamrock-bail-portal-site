# Blog pre-publish quality gate

`scripts/blog/publish_due_posts.py` (the Daily Blog Publisher) runs every due draft through
`scripts/blog/quality_gate.py` before it publishes. Thresholds and phrase lists live in
`scripts/blog/quality_gate_config.json`.

**The gate fails closed.**

- A post that FAILs is not published. It stays a draft, and its calendar row stays `DRAFT_SCHEDULED`.
- The reasons go on the row (`quality_gate`) and into `quality-gate-reports/<draft_id>.json`. They also appear in the GitHub job summary.
- The run exits non-zero, but other due posts that pass still publish.
- If the gate can't read Wix, nothing publishes.

## How a run works

1. Read-only Wix calls: list every published post (rich content, SEO, URL), then GET every `DRAFT_SCHEDULED` draft named in the calendar manifests. No writes.
2. Evaluate each due post, oldest first, against that corpus.
3. The rules for each post:
   - **FAIL**: the post is held.
   - **WARN or PASS**: the post is published, up to `publishing.max_auto_publishes_per_day` calendar posts per America/New_York day. That count comes from Wix's `firstPublishedDate`, so manual re-runs can't go over it.
   - Any other passing posts are **deferred** to the next run.
4. A held post is re-checked on every run. Once it is fixed in Wix, it publishes on the next run.

## Commands

| Command | What it does |
|---|---|
| `python3 scripts/blog/publish_due_posts.py --gate-only` | Read-only. Gates today's due drafts and prints the summary. Publishes nothing and writes nothing. |
| `python3 scripts/blog/quality_gate.py --fetch --all-scheduled` | Read-only. Gates every scheduled draft. |
| `python3 scripts/blog/quality_gate.py --corpus-file corpus.json --all-scheduled` | Offline run against a saved corpus. |
| `python3 scripts/blog/publish_due_posts.py --gate-override-id <draft_id>` | Manual, local use only. Publishes one draft despite similarity, voice or structure failures. **Compliance failures can never be overridden.** |
| `python3 scripts/test_blog_quality_gate.py` | Unit tests. These run in CI. |

## Changing warn vs. fail

Every finding has an id. `severity` in the config maps each id to `fail`, `warn` or `off`.

## Checks and thresholds

### 1. Similarity (`similarity.*`, `metadata.*`)

The body is split into headings, paragraphs and list items. In each post, words from its own title that are rare across all titles (the county, city or facility name) are masked. A block whose masked or raw text appears in **4+ posts** (`template_min_docs`) counts as shared template. The unique-body checks ignore template blocks, so a county guide built on the shared template does not fail for being the template.

| id | Rule | Default |
|---|---|---|
| `similarity.full_copy` | Whole-body word 5-gram Jaccard ≥ **0.97** with any post | fail |
| `similarity.copied_content` | min(share of this post's unique 5-grams found in another post, share of its *facts* found there) ≥ **0.80**. Facts are capitalized names and 3+ digit numbers used by ≤ 3% of posts: jail names, streets, ZIPs, phones. | fail |
| `similarity.copied_content_close` | Same score ≥ 0.60 | warn |
| `similarity.same_subject` | ≥ **90%** of this post's facts are in another post *and* ≥ 90% of that post's facts are here, so both cover the same jail or county. Catches light paraphrases. | fail |
| `similarity.same_subject_overlap` | ≥ 85% one way. Example: a facility guide inside its county guide. | warn |
| `similarity.unique_body` | Unique-body 5-gram Jaccard ≥ 0.90 or pure-Python TF-IDF cosine ≥ 0.95, when both posts have ≥ 40 unique words | fail |
| `similarity.unique_body_close` | Jaccard ≥ 0.70 or cosine ≥ 0.85 | warn |
| `similarity.boilerplate_clone` | Fewer than **40** words of body text are not shared template. The post is the template with only the title changed. | fail |
| `similarity.thin_unique_body` | Fewer than 80 unique words | warn |
| `similarity.boilerplate_share` | More than 85% of the body is template | warn |
| `metadata.duplicate_title` | Title equals another post's title, ignoring case, punctuation and **digits**. So "Complete 2027 Guide" duplicates "Complete 2026 Guide". | fail |
| `metadata.similar_title` | Title similarity ≥ 95% | warn |
| `metadata.duplicate_slug` | The slug, or the slug derived from the title, equals an existing slug or differs only by `-1`, `-2`, and so on. This is the Hillsborough/Lake `-1` case. | fail |
| `metadata.duplicate_seo_title` / `duplicate_meta_description` | Exact match after normalization | fail |
| `metadata.similar_meta_description` | ≥ 97% similar | warn |
| `metadata.hero_reused` | Same hero image as a post dated within **14 days** | warn |

### 2. Humanized voice (`voice.*`)

| id | Rule | Default |
|---|---|---|
| `voice.ai_phrases_heavy` | **4+** strong AI-tell phrases. Examples: delve, "in today's fast-paced world", "navigating the complexities", "it's important to note", "in conclusion", tapestry, unlock, seamless, "a testament to", "furthermore,", "moreover,". | fail |
| `voice.ai_phrases` | 1–3 strong phrases | warn |
| `voice.soft_phrases` | 4+ stacked generic phrases, such as "comprehensive guide", navigating, crucial, robust, landscape or "executive overview" | warn |
| `voice.comprehensive_guide` | "comprehensive guide" used 2+ times | warn |
| `voice.em_dash_heavy` / `voice.em_dash` | ≥ 20 / ≥ 8 em dashes per 1,000 words | fail / warn |
| `voice.flat_rhythm` | Sentence-length coefficient of variation < 0.30 (12+ sentences) | warn |
| `voice.repeated_openers` | More than 30% of sentences start with the same word, or 3 in a row do | warn |
| `voice.uniform_paragraphs` | Paragraph-length CV < 0.25 (6+ paragraphs) | warn |
| `voice.readability_grade` | Flesch-Kincaid grade above 13 or below 4. The target is 6–9. | warn |
| `voice.list_heavy` / `voice.heading_heavy` | More than 60% of words in bullets / more than 4 headings per 100 words | warn |

### 3. Shamrock compliance (`compliance.*`)

All of these are hard fails unless noted otherwise. Sentence-level allow-contexts keep legal usage from tripping marketing or speed rules. For example, "First Appearance within 24 hours (Rule 3.130)", "the Constitution guarantees…", "a bond guarantees the defendant will appear" and Palmetto the city are all allowed.

- `wrong_phone_955`: 239-955-0301 appears anywhere.
- `license_number`: "P139768".
- `spanish_line`: a number labeled Spanish or Español that is not (727) 295-2245.
- `office_line_as_jail`: (239) 332-2245 labeled as a jail, dispatch, booking or sheriff number, such as "Jail phone: (239) 332-2245".
  - `office_line_near_dispatch_label` (**warn**) covers the "24/7 Emergency Dispatch: Call Shamrock… (239) 332-2245" call to action.
- `premium_wording`: "exactly 10%", "flat 10%", "statutory 10%" or "10% flat".
- `premium_missing_minimum`: a sentence with 10% but no $100, or a post that mentions 10% but never says "10% of the bond amount or $100 per charge, whichever is higher".
- `rule_3131`: any "3.131".
  - `first_appearance_without_3130` (**warn**) flags a first appearance discussed without citing 3.130.
- `speed_claim`: "within/in/under N hours or minutes", "N to M hours", "N-minute", fast-track, immediate release, released immediately, or instant bail/release.
- `marketing_claim`:
  - "free" in an offer ("free consultation", "for free")
  - "best bail/bondsman/rates…", "#1" or "number one"
  - "we guarantee", "guaranteed" or "guarantees release"
  - "cheapest", or "lowest rates/price/premium"
- `surety_named`: OSI or Palmetto Surety/Insurance (case-sensitive).
- `transfer_fee`: any transfer-fee amount other than $100.
- `waiver_wording`: a fee waiver without "on most bonds over $25,000, at our discretion".
- `hours_wording`: office or walk-in hours without "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7".
- `legal_review_hold`: any of these:
  - the 15% federal/immigration line (new posts)
  - "bondsman can challenge detention"
  - "33 days"
  - "48 hours" in a first-appearance context
  - "no probable cause"

### 4. Structure, links and provenance (`structure.*`, `links.*`)

These fail when something is missing:

- title
- excerpt
- hero image
- hero alt text
- category

Other structure checks:

| Rule | Default |
|---|---|
| Body under 200 words | fail |
| Body under 400 words | warn |
| Placeholders: `{county}`, TODO, lorem, `[INSERT`, TBD, XXX, `{{` | fail |
| Raw Markdown showing on the page, such as `> [!TIP] >`, `**bold**` or `# ` | warn |
| Meta description over 160 characters | warn |
| SEO title over 60 characters | warn |
| Missing meta description | warn |
| Draft id not in a calendar manifest | fail |
| Wix title differs from the manifest title | fail |
| An internal (shamrockbailbonds.biz) link does not resolve | fail |
| An external link 404s, 410s or fails | warn |

Link checks are opt-in with `--check-links`. Results are cached per run.

## Calibration (12/9/2026, read-only)

The corpus was 105 published posts plus all 116 `DRAFT_SCHEDULED` drafts.

- **62 old-template drafts**: the 44 county guides and 18 facility guides patched on 12/7.
  - **County guides (44): all FAIL on compliance.**
    - Every SEO meta description says "Statutory 10% rates" (`premium_wording`).
    - Every body has "Federal or Immigration Bonds: 15% statutory premium" (`legal_review_hold`).
    - 13 of them also duplicate a county guide that is already live: the "Complete 2027" titles for Hernando, Citrus, Duval, St. Johns, Volusia, Brevard, Leon, Escambia, Alachua, Marion, Indian River, St. Lucie and Martin.
    - Similarity alone would not hold them:
      - copy score max 0.22
      - unique-body Jaccard p50 0.62, max 0.77
      - TF-IDF cosine max 0.77
      - unique words 48–220
  - **Facility guides (18): 16 WARN, 2 FAIL.**
    - The 2 FAILs: "Orient Road Jail Intake" and "Tampa Orient Road Central Booking" cover the same jail (`same_subject`, 100% shared facts both ways).
    - The warnings: short (about 265 words), thin unique body (45–80 words), raw Markdown, and long meta descriptions.
- **54 topic drafts** (Holiday DUI, Nebbia, BUI, …): **all FAIL `boilerplate_clone`**. Each has 10–18 unique words: the same 245-word body with only the title changed.
  - 2 of them also make "Instant Bail" / "Instant Jail Release" speed claims in the title.
- **Simulated duplicates:**

  | Simulation | Result |
  |---|---|
  | Exact copy of the live Hillsborough guide | copy score 1.00, full Jaccard 1.00, plus duplicate title, slug, SEO title and meta |
  | Same body with a new title, SEO and meta | copy score 1.00, full Jaccard 0.97 |
  | New title and 20% of blocks deleted | copy score 1.00; full Jaccard drops to 0.75, so containment is what catches it |
  | Every 6th word changed | caught by `same_subject` (100% shared facts) |
  | Replay of the live Lake `-1` duplicate | caught by `duplicate_title` and `duplicate_slug` |

- **Highest legitimate scores:**
  - Copy score 0.56, for "Theft and Shoplifting" vs "Assault and Battery", both published.
  - Template-sibling full Jaccard up to 0.94, which is why `full_copy` is set at 0.97.
- **Voice:** none of the 116 drafts trip a voice failure. Reading grade runs 9.3–12.6, above the 6–9 target, so only out-of-band scores warn.
