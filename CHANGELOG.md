# CHANGELOG.md

## Overview
This changelog tracks major changes to the Shamrock Bail Bonds Portal.  
Format: **[Date] — [Version] — [Category] — [Change]**

---

### 2026-12-11 — v2.8.47 — County Pulse on Florida county pages

- **County Pulse (`src/public/countyPulse.js`, `src/pages/Florida Counties (Item).ygoim.js`):** The Florida county item page now reads `GET https://leads.shamrockbailbonds.biz/api/public/county-pulse/{slug}` in the browser. A 4 second timeout, HTTP 404, network failure, bad JSON, or `unavailable: true` leaves the page on its CMS copy. Booking counts render only as a positive whole number, so a suppressed or empty count is omitted instead of showing 0 or null. A bond range renders only when the payload has a real median or typical min and max. Verified CMS jail, courthouse, and first-appearance text stays in place; the API fills a field only when that CMS field is empty. The Lee API address that labels the Downtown MLK Blvd jail as Core is not written over the verified Downtown / Ortiz split, and that swapped label is corrected when the API string is the only address we have. `typical_release_window` is not rendered. First appearance cites Fla. R. Crim. P. 3.130. The office line stays on the optional Shamrock office slot with `Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7`.
- **Tests:** `scripts/test_county_pulse.mjs` covers slug normalization, the Lee, Collier, and Miami-Dade payload shapes, unavailable, 404, timeout, and the facility fallback. It runs in `npm test` and in PR CI.
- **Quick facts:** A CMS jail or courthouse row that has a name and no address keeps that name and gains the API address on the same row. A verified address already on the row is not replaced.

### 2026-12-10 — v2.8.46 — Harden the 12/10 persona, blog templates, and contact forward

- **Voice persona:** `scripts/push_shannon_agent.py` now reads `firstMessage` from `ElevenLabs_AfterHoursAgent.js` and the greet node says Brendan. Simulated-test greetings match. The spoken office number stays 239-332-2245. The prompt and the 727 guardrail tell Brendan not to say 239-955-0301. The four-line transfer ring is unchanged.
- **Blog templates:** County, facility, and legal generators no longer emit release-time ranges, a bare "10%" sentence, the bondsman-challenge-detention hold, a "free" pretrial meta line, or the Lee County Ortiz booking name. Lee County booking copy names the Downtown jail on Dr. Martin Luther King Jr. Blvd. `test_blog_quality_gate.py` runs those templates through the compliance gate.
- **Contact form:** If the CRM, the GAS notification, and the IntakeQueue write all fail, the page gets a fixed office-phone error and no CRM body. A saved queue row still succeeds with `notification_failed_but_queued`. CRM error text is redacted before it is logged and is not returned to the browser.

### 2026-12-10 — v2.8.45 — Blog Generator Compliance Alignment & Voice Persona Sync

- **Blog generator & calendar templates (`scripts/blog/generate_annual_calendar.py`, `scripts/blog/generate_october_november_calendar.py`, `scripts/blog/publish_due_posts.py`):** Removed banned quality-gate compliance triggers (`"Statutory 10% rates"` in SEO meta, `"15% statutory"` federal/immigration hold line, `"3 and 7 hours"` / `"2 to 4 hours"` speed claims, and `Rule 3.131` → `Rule 3.130`) so newly generated county/monthly blog posts pass the fail-closed compliance gate cleanly.
- **GAS ElevenLabs voice persona (`backend-gas/ElevenLabs_AfterHoursAgent.js`, `backend-gas/ElevenLabs_WebhookHandler.js`, `scripts/test_gas_transfer_ring.mjs`):** Aligned all voice prompts and tests to **"Brendan"** (never `"Brendan's assistant"`).

### 2026-12-09 — v2.8.44 — Contact Form CRM Forwarding, Wix Studio uiVersion 739 & GAS V518

- **Website Contact Form → Super CRM (`src/backend/leadsIntake.jsw`, `src/backend/contact-api.jsw`):** Added `submitContactToLeads()` and wired `submitContactForm()` to forward contact inquiries to `/api/webhooks/wix-intake` (`source: 'wix_contact'`, `form_type: 'contact_inquiry'`) in parallel with legacy GAS notifications, triggering Sheets ledger + Slack + immediate BlueBubbles/SMS staff alerts (`9365`, `7008`, `0178`).
- **GAS `V518` & Staff Alert Alignment (`backend-gas/Shannon_PaperworkTools.js`, `backend-gas/Code.js`, `.gas-config.json`):** Aligned `SHANNON_STAFF_DESK_PHONES` to `+12397849365`, `+12393197008`, and `+12399550178`, bumped health version constant to `V518`, and redeployed onto both existing stable `/exec` deployment IDs (`@518` leads `…CvP-Z`, `@519` school `…Qa_DMg`).
- **Wix Studio Sync (`wix.config.json`):** Synced and published Wix Studio `uiVersion` `739` (`Deploy to Wix` workflow green).

### 2026-12-09 — v2.8.43 — Blog auto-publisher: fail-closed pre-publish quality gate

**Blog publisher (`scripts/blog/publish_due_posts.py`, `scripts/blog/quality_gate.py`, `scripts/blog/quality_gate_config.json`):**
- Every due draft is re-read from Wix (GET only) and checked before it publishes. A FAIL keeps the post a draft and leaves the calendar row `DRAFT_SCHEDULED` with a `quality_gate` record of the reasons. A per-post JSON report goes to `docs/blog-posts-ready-to-publish/quality-gate-reports/`, and a table goes to the job summary. The run exits non-zero, but other passing posts still publish. If the gate can't read Wix, nothing publishes.
- The checks:
  - Similarity against all published posts and every scheduled draft. Shared template blocks are stripped, then the gate scores 5-gram Jaccard, containment, pure-Python TF-IDF cosine, and shared facts such as jail names, addresses and ZIPs.
  - Duplicate titles, slugs (including the `-1` case), SEO titles and meta descriptions. Hero-image reuse.
  - Humanized-voice heuristics.
  - Shamrock compliance rules: phones, premium wording, Rule 3.130, no speed or marketing claims, no surety names, the $100 transfer fee, waiver and hours wording, and legal-review holds.
  - Required fields, placeholders, raw Markdown, manifest membership, and optional link checks.
- At most one calendar post goes live per America/New_York day (`max_auto_publishes_per_day`, counted from Wix `firstPublishedDate`). Extra passing posts are deferred to the next run.
- New flags:
  - `--gate-only`: read-only report.
  - `--gate-override-id`: manual, local. It can't override compliance failures.
  - `--check-links`.
- Sentence splitting no longer breaks on abbreviations such as "St.", "Ft." or "Fla.", and a speed-claim match can't span two blocks (a phone line followed by an "Hours 0 to 4" heading was a false positive). Test added.
- Calibration (12/9) is in `docs/blog-posts-ready-to-publish/QUALITY_GATE.md`. With today's drafts the gate would hold all 44 county guides on compliance: "Statutory 10% rates" in the SEO meta and the 15% federal/immigration line. 13 of those also repeat a county guide that is already live. It would also hold the two Orient Road facility guides (same jail), and all 54 topic drafts, which are one 245-word body with the title swapped. 16 facility guides pass with warnings.

**Scheduled drafts (Wix draft updates, mirrored in `docs/blog-posts-ready-to-publish/annual-editorial-calendar-2026-2027/*.md`; approved by Brendan on 12/9):**
- All 44 scheduled county guides: "Statutory 10% rates" is gone from the SEO description and the excerpt (now "Clear bail costs and digital intake."). The 15% federal/immigration line is deleted. The raw `> [!IMPORTANT]` Markdown and the "24/7 Emergency Dispatch" label next to (239) 332-2245 are now "Need help now? Call Shamrock Bail Bonds 24/7 at (239) 332-2245". Live posts were not changed.
- Drafts rewritten as original posts, in schedule order (new body, SEO title, description and excerpt; hero alt text filled; no new images). 67 in all: the 13 repeat county guides, each with a new angle and title, and 54 topic drafts that copied earlier posts. Titles that made speed claims or cited the wrong statute were retitled. The calendar manifest and `ANNUAL_EDITORIAL_CALENDAR.md` carry every new title: #19 (2026-12-20) "Holiday DUI Bail Bonds in Florida: Breathalyzer Refusals & Jail Release"; #20 (2026-12-25) "New Year's Eve Booking Surges: How to Bail Out a Loved One Overnight"; #25 (2027-01-05) "Proving Source of Funds in Florida: Step-by-Step Nebbia Packet Guide"; #26 (2027-01-08) "Drug Trafficking Bail in Florida: Mandatory Minimums & High-Stakes Bonds"; #27 (2027-01-10) "Federal vs State Bail Bonds in Florida: Critical Differences Explained"; #28 (2027-01-12) "Surrendering Collateral in Florida: Real Estate vs Cash vs Vehicles"; #29 (2027-01-17) "Can a Bondsman Revoke Your Bail in Florida? Cosigner Rights and Risks"; #33 (2027-01-26) "Bail Bonds in Hernando County: Complete 2027 Jail & Release Guide" → "Hernando County Arrest? A Family Checklist for the Brooksville Jail"; #34 (2027-01-29) "Bail Bonds in Citrus County: Complete 2027 Jail & Release Guide" → "Citrus County Bail: What Families Should Know About the Lecanto Jail"; #35 (2027-01-31) "Domestic Violence Mandatory 24-Hour Hold in Florida: What Families Must Know"; #36 (2027-02-02) "Gun Charges and Bail in Florida: Understanding 10-20-Life Statute Restrictions"; #37 (2027-02-05) "What to Do When Bail is Set at 'No Bond' in Florida: Motion for Bond Reduction"; #38 (2027-02-07) "Smartphone ID Scanning for Instant Bail: How Digital Paperwork Speeds Release" → "Signing for Bail From Your Phone: How Digital Bond Paperwork Works in Florida"; #39 (2027-02-12) "Bail Bonds in Duval County: Complete 2027 Jail & Release Guide" → "Jacksonville Arrests: Bail at the John E. Goode Pretrial Detention Facility"; #40 (2027-02-14) "Bail Bonds in St. Johns County: Complete 2027 Jail & Release Guide" → "St. Johns County Bail: How to Spot a Bail Bond Scam After an Arrest"; #41 (2027-02-16) "Bail Bonds in Volusia County: Complete 2027 Jail & Release Guide" → "Volusia County Jail Rules Every Family Should Know Before Posting Bail"; #42 (2027-02-19) "Bail Bonds in Brevard County: Complete 2027 Jail & Release Guide" → "Brevard County Bail: Watching First Appearance and Finding the Bond Amount"; #43 (2027-02-21) "Spring Break Arrests in Daytona Beach, Miami & Panama City: Emergency Bail"; #44 (2027-02-23) "Out-of-State Visitors Arrested in Florida: Remote Cosigning & Release Steps"; #45 (2027-02-26) "Underage Drinking & Disorderly Conduct Bail Bonds in Florida College Towns"; #46 (2027-02-28) "How Fast Can a Bail Bondsman Post Bond at Night in Florida?" → "Posting Bail at Night in Florida: What Happens After Hours"; #47 (2027-03-02) "Cash Bail vs Surety Bail Bonds in Florida: The Real Math and Return Timeline"; #48 (2027-03-07) "Bail Bonds in Leon County: Complete 2027 Jail & Release Guide" → "Tallahassee Arrests: Bail at the Leon County Detention Facility"; #49 (2027-03-09) "Bail Bonds in Escambia County: Complete 2027 Jail & Release Guide" → "Pensacola Arrests: Bail Questions Escambia County Families Ask Most"; #56 (2027-03-26) "Military Personnel Arrested in Florida: Coordinating Bail and Command Notification"; #57 (2027-03-30) "Interstate Warrants on I-10 and I-95: Extradition Bonds and Out-of-County Holds"; #58 (2027-04-02) "Bail Bonds in Alachua County: Complete 2027 Jail & Release Guide" → "Gainesville Arrest? Bail at the Alachua County Jail, Step by Step"; #59 (2027-04-04) "Bail Bonds in Marion County: Complete 2027 Jail & Release Guide" → "Ocala and Marion County Arrests: A Cosigner's Guide to the Marion County Jail"; #66 (2027-04-23) "Memorial Day Weekend Arrests in Florida: Pretrial Release and Bondsman Hours"; #67 (2027-04-25) "Boating Under the Influence (BUI) in Florida: Jail Booking, Bond, and License Rules"; #71 (2027-05-04) "Bail Bonds in Indian River County: Complete 2027 Jail & Release Guide" → "Vero Beach Arrests: The First 24 Hours at the Indian River County Jail"; #72 (2027-05-07) "Bail Bonds in St. Lucie County: Complete 2027 Jail & Release Guide" → "Port St. Lucie Arrest? How Bail Works at the St. Lucie County Jail in Fort Pierce"; #73 (2027-05-09) "Bail Bonds in Martin County: Complete 2027 Jail & Release Guide" → "Martin County Bail: Questions to Ask Before You Pay Anyone"; #74 (2027-05-11) "How Bail Bondsmen Help Clients Clear Active Arrest Warrants in Florida"; #75 (2027-05-14) "What Happens if You Miss Court on a Bail Bond in Florida? Forfeiture & Surrender"; #76 (2027-05-18) "Payment Plans for Bail Bonds in Florida: Statutory Premium Financing Options" → "Payment Plans for Bail Bonds in Florida: How Premium Financing Works"; #77 (2027-05-21) "Collateral Return Timelines: When Does Shamrock Return Your Property?"; #84 (2027-06-06) "Fourth of July DUI & Boating Checkpoints in Florida: Instant Jail Release Protocols" → "Fourth of July DUI & Boating Checkpoints in Florida: What Families Should Know"; #85 (2027-06-11) "GPS Ankle Monitoring as a Condition of Bail in Florida: Rules and Costs"; #86 (2027-06-13) "Can You Travel Out of State While on Bail in Florida? Permitted Exceptions"; #87 (2027-06-15) "Fugitive Recovery & Bounty Hunting in Florida: F.S. Chapter 648 Regulations"; #94 (2027-07-04) "Juvenile Detention vs Adult Jail in Florida: When Can Parents Post Bail?"; #95 (2027-07-06) "Violation of Probation (VOP) Bonds in Florida: When Is Bail Allowed?"; #96 (2027-07-09) "Back-to-School College Town Arrests: Tallahassee, Gainesville & Orlando Bail Guide"; #97 (2027-07-11) "How Criminal Background Checks Affect Florida Bail Underwriting"; #98 (2027-07-13) "Florida Statutes Chapter 903 Explained: Complete Guide to Florida Bail Procedure"; #99 (2027-07-16) "Florida Statutes Chapter 648 Explained: How Licensed Bail Agents Are Regulated"; #100 (2027-07-18) "How to File a Motion to Remit Bail Forfeiture in Florida: F.S. § 903.26 Standards" → "How to File a Motion to Remit Bail Forfeiture in Florida: F.S. § 903.28 Explained"; #101 (2027-07-20) "Cosigner Financial Liability in Florida: What Every Family Member Must Know"; #102 (2027-07-23) "Pretrial Services vs Private Bail Bonds in Florida: Who Gets Released Faster?" → "Pretrial Services vs Private Bail Bonds in Florida: How They Differ"; #103 (2027-07-25) "Walk-Through Bonds in Florida: Clearing Active Warrants Without Jail Booking" → "Walk-Through Bonds in Florida: Clearing Active Warrants Without a Surprise Arrest"; #104 (2027-07-30) "Transfer Bonds in Florida: Posting Bail for an Arrest in Another County"; #105 (2027-08-01) "The Complete 2027 Guide to Florida Jail Release: Timeline, Costs, and Rules" → "Florida Jail Release Explained: The Steps, Costs, and Rules for 2027"; #117 (2027-08-31) "Labor Day Weekend Arrests in Florida: Fast Jail Release Protocols" → "Labor Day Weekend Arrests in Florida: What Families Should Do"; #118 (2027-09-03) "Bail Bond Surrender Laws in Florida: When Can a Bondsman Return an Accused Person?"; #119 (2027-09-05) "Appearance Bonds vs Supersedeas Bonds in Florida: Appellate Bail Explained"; #120 (2027-09-07) "How to Obtain a Bail Bond Discharge Certificate from Florida Clerks of Court"; #121 (2027-09-10) "Florida Extradition Warrants: Bond Hearings for Fugitives from Justice"; #122 (2027-09-14) "Understanding Florida Bail Bond Lien Releases on Titled Vehicles and Real Estate"; #123 (2027-09-17) "What Happens During Florida Booking Fingerprint Delays? How to Avoid Holding Time" → "What Happens During Florida Booking: Fingerprints, Records Checks and Delays"; #124 (2027-09-19) "How Florida Judges Set Bond Amounts at First Appearance Hearings"; #125 (2027-09-21) "Can a Cosigner Cancel a Florida Bail Bond After Posting? F.S. § 903.22 Guide"; #126 (2027-09-24) "Florida Cash Bond Forfeitures: What Happens If You Fail to Appear?"; #127 (2027-09-26) "Out-of-State Indemnitors: How to Cosign a Florida Bail Bond from Another State"; #128 (2027-09-28) "Common Mistakes Families Make When Bailing Someone Out of Jail in Florida"; #129 (2027-10-01) "Florida Jail Commissary and Phone Account Setup Following Bail Release"; #130 (2027-10-03) "The Full 2027 Florida Bail Bonds Statute Directory: F.S. 648 & F.S. 903 Reference".
- Still held: the two Orient Road facility guides (#30, 2027-01-19, and #113, 2027-08-22). They cover the same jail and the approval did not include them.

**Workflows (minimal):**
- `daily-blog-publisher.yml`: the "Commit and push calendar updates" step now runs `if: !cancelled() && dry_run != 'true'`. A held post makes the publish step exit 1, so without this change the held reasons, and the calendar row of any post that did publish, would not be committed.
- `ci.yml`: runs `python3 scripts/test_blog_quality_gate.py`. The tests use fixtures (clean, near-duplicate, AI-tell-heavy, compliance violation) and make no network calls.

### 2026-12-09 — v2.8.42 — Guard the blog generators so they are dry-run by default

**Blog generators (`scripts/blog/generate_october_november_calendar.py`, `scripts/blog/generate_annual_calendar.py`, `scripts/blog/generate_and_schedule_monthly_blogs.py`):**
- On 12/7 at 2:30 PM ET, `generate_october_november_calendar.py --help` ran the whole script and created 30 Wix drafts, publishing the first one (a duplicate Hillsborough guide) live. The script had no argument parsing.
- `generate_october_november_calendar.py` now uses argparse, so `--help` only prints help. Its default is a dry run: it makes no Wix calls and writes no files. `--write-local` lets a dry run write the 30 local markdown files.
- Creating Wix drafts now needs both `--live` and the environment variable `SHAMROCK_BLOG_LIVE=I_UNDERSTAND_THIS_WRITES_TO_WIX`. With only one of them, the run stays a dry run.
- In a live run the generator no longer publishes the first article on creation. Every article is created as an unpublished draft, and the daily publisher publishes existing drafts on their calendar date.
- `generate_annual_calendar.py`: `--sync-wix` now also needs `--live` and the same environment variable. Without both it is a simulation and makes no Wix calls. Its default run never called Wix and is unchanged, but it still rewrites the local markdown and manifest files.
- `generate_and_schedule_monthly_blogs.py` (the monthly runner) has the same guard. `--sync-wix` and `--annual-sync` are simulations unless both `--live` and `SHAMROCK_BLOG_LIVE=I_UNDERSTAND_THIS_WRITES_TO_WIX` are set; `--dry-run` always wins.
- The monthly runner never publishes. `--sync-wix --live` creates every article as an unpublished draft (it used to publish Day 1 on creation), and `--publish-due` now only previews by calling the publisher with `--dry-run`. Publishing happens only in the daily-blog-publisher workflow.
- New offline test `scripts/test_blog_monthly_runner_guard.py` (no network; Wix calls are recorded, not made) runs in CI. Still unchanged: `--sync-wix`, `--annual-sync`, `--generate-markdown-only` and `--annual-markdown` rewrite local markdown files even in a simulation.

### 2026-12-07 — v2.8.41 — Blog county-guide template: Rule 3.130, premium wording, no dispatch phone in the jail row

**Blog generator and ready-to-publish drafts (`scripts/blog/generate_annual_calendar.py`, `docs/blog-posts-ready-to-publish/annual-editorial-calendar-2026-2027/*.md`):**
- The county-guide template cited Fla. R. Crim. P. 3.131 for the 24-hour first appearance. It now cites 3.130.
- The premium section said "Flat statutory minimum of $100 per charge" and "Exactly 10%". It now says "10% of the bond amount or $100 per charge, whichever is higher." The facility-guide "Statutory Costs" line uses the same wording. The 15% federal/immigration line is untouched and stays held for legal review.
- The jail row put Shamrock's (239) 332-2245 under "24/7 Dispatch" with no jail address. The Primary Phone column is gone from the facility table until each jail's phone and address are verified from its sheriff's site.
- Scope: this changes the repo copies only. The scheduled Wix drafts were created from the old template and still have to be updated in Wix before their publish dates.
- Follow-up (same PR): `scripts/blog/generate_october_november_calendar.py` and its ready-to-publish markdown now cite Rule 3.130 for the first appearance and use the premium wording in the "Statutory Fee" line, so regenerating the October/November guides cannot bring the old text back. `publish_due_posts.py` publishes existing Wix draft ids only and never rewrites post bodies, so it needed no change; its calendar-header "Compliance" line (3.131) is not post content and was left alone.

### 2026-12-02 — v2.8.40 — Dedicated FAQ text stays readable on mobile

**Wix Velo (`src/public/visibleFaq.js`):**
- The empty Studio Text elements scale their type with the viewport and `!important`, so Contact questions and answers rendered at about 5.57px, and First Appearance and Bail School answers at about 4.875px. The generated HTML now sets the heading to 24px, questions to 18px bold, and answers to 16px, with line-height 1.5. Color is inherited. The sizes are the same on desktop and mobile.
- Test: `scripts/test_visible_faq.mjs`.

### 2026-12-02 — v2.8.39 — Contact, First Appearance, and Bail School FAQs use a dedicated text element

**Wix Velo (`src/public/visibleFaq.js`, `src/pages/Contact.rvjs8.js`, `src/pages/First Appearance.eo050.js`, `src/pages/Bail School.i7eev.js`):**
- The live Studio pages did not expose the paragraph wording the anchor scan looked for, so no FAQ items rendered and no FAQPage JSON-LD was emitted. The scan is gone.
- Each page fills one dedicated Text element by id: Contact `#contactFaq`, First Appearance `#faFaq`, Bail School `#bsFaq`. A missing id is a no-op and does not emit FAQPage. The element has to be added in Studio before the answers show.
- First Appearance premium wording in the high-bond answer is “10% of the bond amount or $100 per charge, whichever is higher.” The probable-cause answer stays out.
- Test: `scripts/test_visible_faq.mjs` (runs in `npm test` / PR CI).

### 2026-11-23 — v2.8.19 — Branch consolidation, repo cleanup, and documentation refresh

**Branch Consolidation (merged to `main`):**
- **PR #123:** County, city, and jail quick facts rendered cleanly via `buildQuickFactsListHtml` in `#text67` (preserving CMS `localAngle` above local links).
- **PR #120:** County hero `#smsBondsmanBtn` bound to `sms:+12399550178` (`scripts/test_county_sms_button.mjs`).
- **PR #121:** WCAG AA contrast update (`#007A51` / hover `#006644`) for white-on-green Studio buttons (`src/styles/global.css`).
- **PR #119:** Communication Preferences embed hardening (`#0B1118` opaque canvas, single H1, 20s save watchdog, `saveInFlight` request serialization, `scripts/test_comm_prefs_save_overlap.mjs`).
- **GAS `@515` (2026-11-22):** `TheCloser.js` dry-run support and `/portal-landing` resume URLs; `NodeRedHandlers.js` review candidate DNC/FTA/dedup guards and limit clamping; VM behavioral tests (`scripts/test_gas_closer_and_review.mjs`).

**Repository & Documentation Cleanup:**
- Removed duplicate test file (`scripts/test_gas_closer_and_review 2.mjs`), tracked `.DS_Store`, 0-byte `downloaded_files/dashboard.lock`, and obsolete root scratch files (`get_mcp_tools.py`, `get_tools.js`, `tmp_scripts/`); added `downloaded_files/` and `tmp_scripts/` to `.gitignore`.
- Updated `README.md`, `STATUS.md`, `ROADMAP.md`, `TASKS.md`, and `docs/INDEX.md` to reflect live Wix Studio (`uiVersion` 673), GAS `@515`, and held PR status (#114, #122).

### 2026-11-17 — v2.8.38 — Communication preferences: private GAS consent writers; GAS-committed saves are not reported as failures

**GAS (`backend-gas/Code.js`, `backend-gas/CommPrefsGate.js`) — requires a GAS redeploy by Brendan (not deployed here):**
- `saveCommPrefs` → `saveCommPrefs_` and `handleUpdateCommPrefs` → `handleUpdateCommPrefs_`. Apps Script hides functions whose names end in an underscore from `google.script.run`, so a dashboard visitor can no longer call the consent writers directly.
- `updateCommPrefs` is dispatched only by `doPost` after the WIX/GAS API key check (new private `dispatchCommPrefsUpdate_`). The public `handleAction` (also reachable through `google.script.run`) now refuses `updateCommPrefs` / `saveCommPrefs`, and `doPostFromClient` still blocks them.
- The consent read is private too: `handleGetCommPreferences` → `handleGetCommPreferences_`, dispatched only by `doPost` after the key check (`dispatchGetCommPreferences_`). The public `handleAction` refuses `getCommPreferences`, so a dashboard visitor cannot enumerate which phones have CommPrefs rows (`found`) or read their flags. Wix and Node-RED already call it through `doPost` with the API key.

**Wix Velo (`src/backend/commPrefs.js`):**
- An ID-bound signed link is valid only for the resolved row's CURRENT phone. If staff replaces or clears the phone after mint, the old link stops working (behavior change: previously it kept working with the corrected number); mint a new link for the new number. Tokens with no resolved row still check the hash against their own sealed phone.
- Minting a link by `contactId` / `personId` now fails closed (`unverifiable_phone`) when the referenced row has no valid phone, instead of sealing a caller-supplied, unverified phone onto that row's identity.
- Once a Portal Users row is resolved, its current email wins over a stale session/token email on load and save (same rule as phone), so a staff email correction is not overwritten by a long-lived session.
- Conflict check is now atomic with the GAS write (compare-and-swap). The save sends `expected` (the GAS values it was checked against, for the channels it writes; all-unknown when GAS has no row) to `updateCommPrefs`. `saveCommPrefs_` re-checks them under the same `LockService` script lock that performs the write, and returns `conflict: true` without writing if another save got there first. Wix maps that to the existing `conflict` result, with no CMS write. Two overlapping saves can no longer let the later one restore an opt-in over an opt-out. Legacy GAS reads without a `found` marker send no `expected`. Until GAS is redeployed, the gate ignores `expected` (last-writer-wins as before).
- A client-entered email (only used when the server has none, and then locked) is validated server-side; a malformed non-empty address returns `invalid_email` before any GAS or CMS write.
- Legacy GAS reads (no `found` marker) now keep explicit opt-outs (`false` only comes from a stored opt-out; `true` may be fail-open and is still ignored). A GAS opt-out whose CMS mirror write failed can no longer show, or be resent, as the stale CMS opt-in before GAS is redeployed.
- Phone matching normalizes every Portal Users phone to its last 10 digits (`collectRowsByPhone`, paging rows that have a phone) instead of querying four exact string formats, so a household duplicate stored as `239-555-0100`, `239.555.0100`, `+1 (239) 555-0100`, etc. is seen and an ambiguous phone fails closed.
- A consent save on a bound Portal Users row writes ONLY the channel flags plus `prefsUpdatedAt` / `updatedAt`. Names, phone, email, case number and all other fields stay as stored (the GAS payload also uses the bound row's names). Contact fields are recorded only on a first-save insert. Behavior change: a client-entered email on a bound row with no email is sent to GAS but not written into the CMS row. The save no longer reports it as saved or locked (`emailRequestOnly: true`). The embed leaves it editable and shows "This email is used for this request only. Our staff will update your contact record." An email stored by a first-save insert is still shown masked and locked.
- A stable-ID (`personId` / `contactId`) Portal Users lookup that errors for a signed-in session or Wix member now fails closed with the retryable `lookup_failed` error. It is no longer treated as "no row", and load/save never fall back to the phone cached in the session.
- Email matching is case-insensitive. Wix Data `eq()` is case-sensitive, so `listUsersByEmail` now pages through Portal Users rows that have an email and compares trimmed lowercase values (`collectRowsByEmail`, sharing the paging/fail-closed logic with phone). A mixed-case stored email is found, and a duplicate that differs only by case makes the email ambiguous. Errors and the page limit fail closed (`lookup_failed`).
- Contact lookup errors fail closed. A Portal Users phone or email enumeration that throws (including the `collectRowsByPhone` page-limit error) or returns a non-array is treated as unknown, never as "no contact". Load, save and link minting return `{ ok: false, code: 'lookup_failed', retryable: true }` with a try-again / call-the-office message, insert no row, mint no link, and make no GAS write.
- The case number is server-owned: a consent save on an existing Portal Users row never overwrites its `caseNumber` (the portal caseId). Only a first-save insert takes it from the request.
- Save order stays GAS consent gate first, then the CMS mirror. If GAS commits and the CMS update/insert then throws, the save returns `ok: true` with `cmsSynced: false` and `warning: 'cms_sync_failed'` (logged), instead of telling the user nothing was saved while the gate already enforces the new choice. If GAS fails, nothing is written and the save still reports failure.
**Embed (`netlify-embeds/communication-preferences.html`, identical copy `src/custom-embeds/communication-preferences-embed.html`) — Brendan's decision on the opt-in/opt-out design:**
- Each channel (SMS Text Messages, WhatsApp, Telegram, Email) now has two buttons, **Yes** and **No**, instead of a checkbox toggle. A channel with no saved choice has neither pressed and shows "Not set"; a saved choice shows its button pressed.
- Only channels the visitor actually picked (and changed from the saved value) are sent. Unpicked channels are omitted, i.e. stay not set; they are never sent as an opt-in or an opt-out. Out-of-scope (signed-link scope) and locked channels are disabled.
- Accessibility: `aria-pressed` buttons in a `role="group"` labelled by the channel name, each with an accessible name such as "Yes, Email"; 44px minimum height (64px wide); visible `:focus-visible` ring. Contrast (AA): unselected `#E2E8F0` on `#0F172A` 14.5:1; selected Yes white on `#007A51` 5.4:1 (the Studio green); selected No white on `#475569` 7.6:1.
**Phone-call consent channel (`callOptIn`) — Brendan's request:**
- Embed (both copies): new **Phone calls** card with the same Yes/No `aria-pressed` buttons (accessible names "Yes, Phone calls" / "No, Phone calls", 44px, same AA colors). Nothing is preselected. It is sent only when the visitor picks Yes or No. The consent disclaimer now also covers phone calls when Yes is chosen; Brendan should review that wording.
- Wix (`commPrefs.js`, `comm-prefs-sync.jsw`, page code): `call` / `callOptIn` were added to the channel lists, so they go through the load/save, GAS payload, compare-and-swap `expected`, signed-link scope (`channels: ['call']`; `all` now includes call; existing links that list explicit channels are unchanged), conflict check and legacy-GAS opt-out-only fallback paths. An unknown or missing call value is `null` (not set) everywhere and never defaults to opt-in. A save that records a call choice also writes CMS `callOptInUpdatedAt`.
- The gate must say it supports calls. GAS `getCommPreferences` now returns `supportsCall: true`. Until GAS is redeployed, a save that includes a call choice returns `call_unsupported` ("Phone-call preferences can't be saved yet…") and writes nothing. It is never partly saved. A legacy gate does not block saves for other channels because of an unknown call value.
- GAS (`CommPrefsGate.js`, `NodeRedHandlers_RepeatOffender.js`): CommPrefs sheet columns **J `CallOptIn`** and **K `CallOptInUpdatedAt`** (appended after `UpdatedAt` so existing columns keep their positions). `saveCommPrefs_` writes J/K only when the header row has them. A call write or call `expected` against a sheet without them returns `call_column_missing` with no write; other saves are unchanged. Omitted call keeps the stored J/K (new row: blank, never TRUE). `callOptIn` is checked under the lock. `checkCommPrefsAllowed(phone, 'call')` is strict: only an explicit TRUE allows a call. No row, a blank cell or a missing column means not set, so no call (no current sender checks `'call'`).
- Live schema additions needed BEFORE the GAS redeploy (not made here): Wix CMS Portal Users fields `callOptIn` (Boolean) and `callOptInUpdatedAt` (Date and time); CommPrefs sheet header J1 `CallOptIn`, K1 `CallOptInUpdatedAt`.
- Tests: `scripts/test_gas_dopost_from_client_comm_prefs.mjs`, `scripts/test_gas_comm_prefs_gate.mjs`, `scripts/test_comm_prefs_save.mjs` (run in `npm test` / PR CI). No clasp push, no GAS URL, deployment config, or secrets changes.

### 2026-11-16 — v2.8.37 — Communication preferences: reject ambiguous email lookups; prefer the resolved row phone

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`):**
- Email-only link minting enumerates Portal Users matches (query limit 2) and fails closed with `ambiguous_contact` when more than one row shares the email, the same way a phone-only mint already rejects a shared number. The same unique-or-none check is applied to every email or phone fallback that previously used `.limit(1)`, so a session or member without a stable ID cannot bind the arbitrary first household row.
- Once a Portal Users row is resolved, load, save, the GAS upsert key, and CMS writes use that row's current phone rather than a stale session or token phone. Identity checks stay intact: a hashed phone claim must still match the current row phone or the token's own sealed/legacy phone, so an unverified-id token cannot expose a contact whose number never matched the mint request.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-15 — v2.8.36 — Communication preferences: reject conflicting IDs before shared-contact fallbacks

**Wix Velo (`src/backend/commPrefs.js`):**
- When a signed-in session (or Wix member) and a personal signed link are both present, and both resolve to a `contactId` or `personId`, compatibility requires a stable-ID match. A shared household phone or email is no longer enough, so a session for contact A plus a link for contact B cannot merge onto A's Portal Users row or apply B's channel scope to it.
- An explicit `personId` or `contactId` in the request payload that does not match the authenticated identity is rejected. Client-supplied phone and email are still ignored for identity. Matching payload IDs remain accepted.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.35 — Communication preferences: unresolved IDs never fall back to a shared phone

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`):**
- When a session, member, or signed-link token supplies a `contactId` or `personId` that does not resolve to a Portal Users row, lookup does not fall through to a first-match phone or email query and does not adopt another household member's ID, name, or preferences. The request proceeds with no CMS row: no row PII is shown, GAS is updated only (keyed by the server-derived phone), and CMS is not written. If there is no server-derived phone, the request fails closed.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.34 — Communication preferences: fail unverified mint IDs; lock a newly saved email

**Wix Velo (`src/backend/commPrefs.js`, `src/pages/Communication Preferences.zc3fn.js`):**
- Minting a preferences link fails with a clear error when a supplied `contactId` or `personId` cannot be verified against a Portal Users row. Unverified IDs are not signed onto a phone- or email-scoped token, including when a lookup returns null after a query error.
- On redeem, a hashed phone claim (`ph`) is always checked against the resolved row's phone, even when a row is found by id. A mismatch is rejected.
- After a save that stores an email, the backend returns the stored address masked with `emailLocked: true`. The page updates `loadedEmail` and pushes the locked state to the embed so a later save cannot silently discard a typed correction.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.33 — Communication preferences: preserve legacy found marker; reject empty saves

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, both communication-preferences HTML copies):**
- The GAS consent read keeps `found` as a tri-state value: `true` (row exists), `false` (confirmed missing), or `undefined` (legacy response with no marker). Only explicit `false` takes the missing-row path (CMS flags ignored for display; CMS-only opt-outs carried on the next save). A missing marker uses the legacy path: explicit CMS flags are still applied, and a one-toggle save is allowed when every other channel has a known baseline. It is blocked with the existing unsafe-omit protection only when omitted unknowns would not be safe on live GAS.
- A save with no explicit channel choice is rejected with “Choose at least one option before saving.” The backend does not write GAS or CMS in that case. Both identical HTML embeds disable Save until at least one in-scope toggle has been set to an explicit opt-in or opt-out, and they never show a success toast without posting a real choice.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side and embed change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.32 — Communication preferences: block consent writes on the dashboard client bridge

**Google Apps Script (`backend-gas/Code.js`):**
- `doPostFromClient` now denies `updateCommPrefs` and `saveCommPrefs` with an explicit denylist and returns an error. Those actions are not called from any dashboard HTML via `google.script.run`; they must go through the authenticated `doPost` API-key check. Other client-bridge actions are unchanged.
- This GAS change is in the repo only. It needs a **manual GAS redeploy** (by Brendan) to take effect, using a new version of the **existing** web app deployment so the GAS URL does not change. This PR does not clasp-push or change the GAS URL, deployment config, or secrets.
- Test: `scripts/test_gas_dopost_from_client_comm_prefs.mjs` (vm + stubbed Apps Script services; runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.31 — Communication preferences: unique or phone-only mint; no first-match phone bind

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`):**
- A phone-only mint (no `contactId` or `personId`) lists every matching Portal Users row. More than one match is rejected as `ambiguous_contact, supply contactId or personId`. A unique match is bound to that row. Zero matches mint a phone-only token with no contact or person id, so redeem exposes no row PII and save updates GAS without inserting or updating a CMS row.
- When `contactId` or `personId` is supplied, mint resolves that row and checks that a supplied phone equals that row's phone. It does not run a separate first-match phone query, so a household member who shares the number cannot be bound or cause a false mismatch.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.30 — Communication preferences: missing GAS row ignores CMS display; mint uses row identity

**Wix Velo (`src/backend/commPrefs.js`):**
- When the GAS consent read returns `found: false` (no CommPrefs row), CMS flags are ignored for the effective / displayed state. Every channel is shown as unknown (“Not set”), not as a CMS-only opt-out. A CMS-only explicit opt-out is still carried to GAS as `false` on the next save so it becomes enforced. CMS-only opt-ins are not displayed and are not written to GAS. Legacy reads without a `found` marker still use explicit CMS flags, as before.
- Minting a preferences link treats `personId` and `contactId` as the same contact only when they resolve to the same Portal Users row (`_id`, `personId`, or `contactId` / `wixContactId`). A shared phone is not enough; distinct household members who share a number are rejected with the existing mismatch error.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI). This is a Wix-side change only. It does not clasp-push or change the GAS URL, deployment config, or secrets.

### 2026-11-11 — v2.8.29 — Communication preferences: serialize GAS consent upserts

**Google Apps Script (`backend-gas/CommPrefsGate.js`):**
- `saveCommPrefs` / `updateCommPrefs` now wrap the CommPrefs sheet read-modify-write in `LockService.getScriptLock()` with a 10-second `tryLock`. If the lock cannot be acquired, the write fails closed with an error (nothing is written) so concurrent scoped updates cannot restore a stale channel. The lock is always released in `finally`.
- This GAS change is in the repo only. Together with the v2.8.23 `found` marker, v2.8.26 omitted-flag preservation, and v2.8.28 `preservesOmitted` read flag, it needs a **manual GAS redeploy** (by Brendan) to take effect, using a new version of the **existing** web app deployment so the GAS URL does not change. This PR does not clasp-push or change the GAS URL, deployment config, or secrets.
- Test: `scripts/test_gas_comm_prefs_gate.mjs` (vm + stubbed SpreadsheetApp and LockService; runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.28 — Communication preferences: safe live-GAS writes, opaque links, unknown UI

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- Minting a preferences link verifies that a supplied phone belongs to the referenced `contactId` or `personId` and rejects a mismatch. Signed `cpt` tokens no longer carry raw phone or email: claims are `contactId` / `personId`, a hashed phone reference, channel scope, and expiry. Phone and email are resolved server-side on redeem (legacy tokens that still contain a phone remain valid).
- After a successful save, returned `prefs` are merged with the loaded baseline so omitted keys stay at their previous boolean value instead of becoming `undefined`/`null`. The page applies only explicit true/false values to the session baseline.
- Both identical HTML embeds show unknown (`null`) consent as “Not set”, visually distinct from an explicit opt-out.
- Until the GAS read advertises `preservesOmitted: true`, a save resends known baseline values for unchanged channels so the currently live fail-open upsert cannot flip them to opted in. Unknown channels are omitted only when that capability is present; otherwise the save is blocked with a request to call (239) 332-2245 rather than recording false consent.

**Google Apps Script (`backend-gas/NodeRedHandlers_RepeatOffender.js`):**
- `handleGetCommPreferences` now also returns `preservesOmitted: true`. This is a repo-only change and still needs a **manual GAS redeploy** (by Brendan) to take effect. This PR does not clasp-push or change the GAS URL, deployment config, or secrets.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.27 — Communication preferences: fail closed on GAS load; exact postMessage origins

**Wix Velo (`src/backend/commPrefs.js`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- `getCommunicationPreferences` fails closed when the GAS consent read fails or no phone is available: it returns `load_failed` with “We couldn't load your preferences, please try again or call (239) 332-2245.” The page and both identical HTML embeds show that state and disable every toggle (and Save) until a successful reload.
- A save sends only the channels the user actually changed compared with the values loaded in this session, plus that loaded baseline. If a fresh GAS read at save time differs from the loaded baseline for a changed or sent channel, the backend returns `conflict` and asks the visitor to reload instead of overwriting. Unchanged and out-of-scope flags are omitted from the gate update. Omitting is only fully safe after Brendan manually redeploys the GAS gate from v2.8.23 / v2.8.26; this PR still does not clasp-push or change the GAS URL, deployment config, or secrets.
- `postMessage` in both embeds (and the receive-side origin check) is restricted to an exact allowlist: `https://www.shamrockbailbonds.biz`, `https://shamrockbailbonds.biz`, this site’s wixsite.com address and the matching filesusr.com HTML-component wrappers, and `https://editor.wix.com` (Editor / preview). There are no wildcard shared Wix domains.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.26 — Communication preferences: GAS upsert preserves omitted channels

**Google Apps Script (`backend-gas/CommPrefsGate.js`):**
- `saveCommPrefs` / `updateCommPrefs` now writes a channel flag only when the payload has an explicit `true` or `false`. On an existing CommPrefs row, omitted flags keep the stored value (including blank). On a new row, omitted flags are stored as blank/unknown, never `TRUE`. Affirmative consent is recorded only when the user chose it.
- `checkCommPrefsAllowed` is unchanged at send time: a missing row or a blank/unknown flag still fail-opens so court and check-in reminders behave the same. That fail-open is not stored as `TRUE`.
- This GAS change is in the repo only. Together with the v2.8.23 `handleGetCommPreferences` `found` marker, it needs a **manual GAS redeploy** (by Brendan) to take effect. This PR does not clasp-push or change the GAS URL, deployment config, or secrets.
- Test: `scripts/test_gas_comm_prefs_gate.mjs` (vm + stubbed SpreadsheetApp; runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.25 — Communication preferences: scoped first opt-out; distinct token namespaces

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, both communication-preferences HTML copies):**
- Both identical HTML embeds omit disabled or out-of-scope toggles from `getFormData()`. The backend ignores (does not reject) out-of-scope keys that match the baseline or whose baseline is unknown/`null`. `scope_mismatch` is returned only when a request tries to change an out-of-scope channel away from a known value. A single-channel link can therefore opt out even when there is no GAS or CMS row.
- Out-of-scope unknown flags are omitted from the GAS update and from Portal Users writes, never persisted as `true`. Known out-of-scope values are sent through unchanged. (`updateCommPrefs` still treats omitted flags as opted in once a GAS row is written; that is unchanged and is not addressed by this deploy.)
- Signed preference-link tokens keep distinct `contactId` and `personId` claims. Each is restored only into its own namespace, lookup uses the matching field only, and a contact ID is never inserted as `personId`.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.24 — Communication preferences: lock known email; mint by contactId

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/backend/http-functions.js`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- When the session, signed link, or Portal Users row already has an email, both identical HTML embeds show it masked and read-only, with a note to call (239) 332-2245 to change it. The page passes `emailLocked` and does not forward a client-entered email. Visitors may type an email only when the server has none; the backend still prefers a server email when one exists.
- Minting a preferences link by `contactId` queries Portal Users `contactId` and `wixContactId` explicitly and no longer treats a contact ID as a `personId`. `POST /_functions/commPrefsLink` passes `contactId` and `personId` as distinct fields. A portal person ID that happens to equal the requested contact ID is not a match.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.23 — Communication preferences: missing GAS row stays unknown; phone is read-only

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- The Wix GAS reader trusts stored consent flags only when the response explicitly sets `found === true`. Any successful read without that marker is treated as unknown/`null` for every channel, so a missing CommPrefs row cannot pre-check toggles as opted in. This is safe even before the GAS change below is redeployed: until then, Wix treats every GAS read as unknown and will not persist fail-open `true` values.
- The authenticated mobile number (from the session or signed link) is shown masked and read-only in both identical HTML embeds. A short note tells the visitor to call (239) 332-2245 to change it. The page does not forward a client-entered phone; the backend continues to use the server-derived number only.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

**Google Apps Script (`backend-gas/NodeRedHandlers_RepeatOffender.js`, dispatch comment in `backend-gas/Code.js`):**
- `handleGetCommPreferences` now returns `found: true/false` and `null` channel flags when no CommPrefs row exists. It looks up the row with `getCommPrefsForPhone_()` and no longer uses `checkCommPrefsAllowed`, whose fail-open-to-true behavior for other outbound callers is unchanged.
- This GAS change is in the repo only. It needs a **manual GAS redeploy** to take effect. Do not clasp-push or change the GAS URL, deployment config, or secrets as part of this PR. Until that redeploy, the Wix side treats all GAS reads as unknown, as noted above.

### 2026-11-11 — v2.8.22 — Communication preferences: production GAS read, legacy flags, scoped UI

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- Production `usersDeps()` now provides `getGasPrefs`, which calls the existing GAS doPost action `getCommPreferences` through `getGasWebAppUrl()` and `GAS_API_KEY`. The GAS URL, GAS code, and secrets are unchanged.
- Before a save, the current GAS consent is read and used as the baseline for out-of-scope channels (GAS values win, then an explicit CMS value). If that read fails, the save fails closed: nothing is written, the gate is not updated, and the user sees an error. Missing values are never defaulted to opted in or opted out.
- Legacy Portal Users rows that omit preference fields treat those flags as unknown and resolve them from the GAS read, never via `!== false`.
- Get responses include the authorized `channels` scope. Both identical HTML embeds disable out-of-scope toggles with a short note. The backend rejects out-of-scope changes with a clear error instead of silently dropping them and reporting success.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.21 — Communication preferences: unknown channels stay unset, mint requires a phone

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/http-functions.js`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- When there is no Portal Users row and no GAS consent read, `getCommunicationPreferences` returns channel flags as `null` (unknown) instead of pre-filling them as opted in. The page and both identical HTML embeds show those channels as not set.
- On save, explicitly known or user-set flags are sent to the gate. The current GAS `updateCommPrefs` path treats omitted flags as opted in, so untouched unknown channels are sent as explicit `false`, never `true`, so existing GAS opt-outs cannot be re-enabled. A GAS read is still used when one is available.
- `mintCommunicationPreferencesLink` / `POST /_functions/commPrefsLink` requires a resolvable phone (supplied, or looked up from contact id or email). If no phone can be resolved, it returns a clear error and does not issue a token.
- Documented the mint route as `POST /_functions/commPrefsLink` (Wix strips the `post_` prefix).
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.20 — Communication preferences: scoped-link safety, mint HTTP path, member load

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/http-functions.js`, `src/pages/Communication Preferences.zc3fn.js`):**
- A channel-scoped personal link with no Portal Users row no longer defaults other channels to opted in. If a GAS consent read is available it is preserved; otherwise unknown out-of-scope channels are sent as explicit `false` so an SMS-only unsubscribe cannot re-enable WhatsApp, Telegram, or email at the gate.
- Added `POST /_functions/commPrefsLink` for Node-RED / leads to mint a personal `cpt` token. It uses the existing `requireAuth` / `authenticateGasRequest` pattern and is protected by `GAS_API_KEY` (header, query, or body `apiKey`, constant-time compare). It fails closed if the key is missing or wrong, and it does not send texts or emails. Signing still uses `COMM_PREFS_LINK_SECRET`.
- The Communication Preferences page always calls `getCommunicationPreferences` on load so a signed-in Wix member without a portal session or `cpt` token can be authorized through the backend `currentMember` path, instead of short-circuiting to `authRequired` in page code.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-11 — v2.8.19 — Communication preferences: require a session or personal signed link

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/pages/Communication Preferences.zc3fn.js`, both communication-preferences HTML copies):**
- `saveCommunicationPreferences` and `getCommunicationPreferences` now change or return consent only when the caller has a validated Wix member or portal session whose server-derived phone/email is used, or a valid personal signed link token. Client-supplied `personId` and phone are ignored for identity and for the GAS upsert key.
- The signed link is an HMAC-SHA256 token over contact id or phone, channel scope, and expiry, verified with a constant-time compare and an expiry check. It uses the existing `auth-utils.jsw` signing algorithm against the named secret `COMM_PREFS_LINK_SECRET` via `wix-secrets-backend`. This PR does not create that secret.
- `mintCommunicationPreferencesLink` mints tokens for leads / Node-RED and is not client-invokable. It does not send texts or emails. Channel scope is honored so a single-channel link cannot change other channels.
- Anonymous requests with neither a session nor a valid link receive `auth_required`, nothing is written, and GAS is not called. The page and both identical HTML embeds tell the visitor to use the link from their text or sign in.
- Prior behavior is unchanged: all-channels-off is stored as explicit `false`, the existing `syncCommPrefsToGas` / `getGasWebAppUrl()` helper is awaited before success, and contact `postMessage` stays origin-allowlisted.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-11-13 — v2.8.18 — Do not reuse a portal session for a different contact

**Wix Velo (`src/backend/portal-auth.jsw`, `src/backend/portalSessionGuards.js`):**
- `createCustomSession` reused an active session by person ID and role only. Two second cosigners on the same case share that person ID, so a later sign-in within 24 hours could receive the earlier session and see that person's identity and linked cases.
- Reuse now also requires the same email, or the same phone when neither side has an email. A shared household phone is not enough when the emails differ.
- Test: `scripts/test_portal_session_case.mjs` (`sessionContactMatches`).

### 2026-11-11 — v2.8.18 — Communication preferences: backend persist and await GAS consent gate

**Wix Velo (`src/backend/commPrefs.js`, `src/backend/comm-prefs-sync.jsw`, `src/pages/Communication Preferences.zc3fn.js`):**
- Moved Portal Users preference writes out of page code and into a backend web method. `suppressAuth` only works in backend code, and the collection allows insert/update only for admins, so page-level `wixData.update`/`insert` could not succeed for portal visitors.
- `saveCommunicationPreferences` validates input server-side (name and phone required; all-channels-off is stored as explicit `false` opt-outs). `personId` comes from a validated session token, never from the client body.
- The page now awaits the existing `syncCommPrefsToGas` helper (same `getGasWebAppUrl()`; the GAS URL is unchanged) and only confirms success after the consent gate returns `{ success: true }`. On timeout, HTTP failure, or a JSON `{ success: false }` body, the user sees an error and no success toast.
- `syncCommPrefsToGas` is not client-invokable. `saveCommunicationPreferences` and `getCommunicationPreferences` may be called by site visitors because the form also serves anonymous users.
- Test: `scripts/test_comm_prefs_save.mjs` (runs in `npm test` / PR CI).

### 2026-10-29 — v2.8.17 — Portal landing role selection, conditional Co-Indemnitor, and Bail School separation

**Wix Velo (`src/pages/portal-landing.bagfn.js`, `docs/studio-velo/portal-landing.js`):**
- Made `Indemnitor` the default active role on `/portal-landing`.
- Added conditional `Co-Indemnitor` role and flow (`#tabCoIndemnitor`, `#btnRoleCoIndemnitor`, `#cardRoleCoIndemnitor`), expanded only when a bond requires a co-indemnitor (`?role=coindemnitor` / `?coindemnitor=true`) and collapsed by default on standard single-indemnitor bonds.
- Preserved the Florida F.S. § 648 invariant that a defendant still signs on every bond (`#textDefendantMustSignNotice`).
- Enforced strict separation between client portal login and Bail School student login (`/bail-school`), redirecting student query traffic and rejecting `@bailschool` / `student@` sign-in attempts on `/portal-landing`.
- Test: `scripts/test_portal_landing_roles.mjs` wired into `.github/workflows/ci.yml`.

### 2026-10-08 — v2.8.16 — GAS Telegram Mini App actions require the API key

**Google Apps Script (`backend-gas/`):**
- The 8 Telegram Mini App `doPost` actions are added to `GAS_KEYED_DOPOST_ACTIONS_`: `telegram_mini_app_intake`, `telegram_mini_app_upload`, `telegram_payment_log`, `telegram_payment_lookup`, `telegram_checkin_log`, `telegram_client_update`, `telegram_status_lookup`, `telegram_document_lookup`. A missing or wrong key returns `Unauthorized: Invalid API Key`, logs `UNAUTHORIZED_API_ACCESS`, and touches no sheet, Drive folder, Slack channel or Mongo log.
- Before this change, anyone with the /exec URL could look up any client's case status, payments or documents by phone number, and could write intakes, uploads, check-ins and payment logs.
- Caller: shamrock-telegram-app moves the Mini App pages onto `/api/miniapp`. That proxy verifies Telegram initData, requires a Telegram-verified phone for lookups, and adds `GAS_API_KEY` server-side.
- `bail_school_upload` shares the upload route but is a separate action and is unchanged.
- Test: `scripts/test_gas_miniapp_actions_auth.mjs` runs `doPost` in a vm with spy Sheets, Drive, Slack, Mongo and UrlFetch. It runs in PR CI. `scripts/test_gas_dopost_risk_actions_auth.mjs` no longer expects the Mini App intake to work without a key.

### 2026-10-08 — v2.8.15 — Mask client name and phone in Mini App Slack alerts

**Google Apps Script (`backend-gas/`):**
- `telegram_payment_log` and `telegram_checkin_log` Slack messages now show a masked name (first name + last initial, e.g. `Jane D.`) and masked phone (last 4 digits, e.g. `…0001`). The full client-typed values stay in the PaymentLog / CheckInLog sheets for staff.
- Helpers: `slackMaskName_`, `slackMaskPhone_` in `Code.js`.
- Test: `scripts/test_telegram_slack_mask.mjs` (vm sandbox doPost with a spy Slack), in PR CI.

### 2026-10-08 — v2.8.14 — GAS `caller_context` requires the API key

**Google Apps Script (`backend-gas/`):**
- `doPost ?source=caller_context&phone=` returned the caller's name, defendant name and court date for any phone with no auth. It now requires `GAS_API_KEY` as `?apiKey=` (`requireGasApiKey_`, fails closed when the Script Property is unset). A missing or wrong key returns `{"success":false,"message":"Unauthorized"}`, logs `UNAUTHORIZED_API_ACCESS`, and reads no cache or sheet.
- Callers: none today. The only caller was the Netlify edge function `elevenlabs-init.js` in shamrock-telegram-app, which dropped this call on 2026-08-26 (`aff4d85`, "one Mem0 path at ring via Super CRM"). No repo, ElevenLabs agent config (Brendan Paperwork Assistant, Eric, Sofia) or Node-RED flow references it. If it is ever revived, the server caller must send `apiKey` = `GAS_API_KEY` (the edge functions already have that env name).
- Test: `scripts/test_gas_caller_context_auth.mjs` (vm sandbox doPost), in PR CI.

### 2026-10-08 — v2.8.12 — GAS doPost risk actions require the API key

**Google Apps Script (`backend-gas/`):**
- `doPost` now requires the GAS API key on every server-called action that sends messages or returns client PII. The key is `data.apiKey` or `?apiKey=`, checked with `requireGasApiKey_` before any handler runs. The list is `GAS_KEYED_DOPOST_ACTIONS_` in `Code.js`:
  - Risk mitigation: `send_court_reminders`, `escalate_to_cosigner`, `get_recent_client_messages`, `get_upcoming_court_dates`, `get_unacknowledged_reminders`, `get_forfeiture_cases`, `get_daily_stats`, `flag_high_stress_case`, `post_slack_message`.
  - Telegram sends and signing data: `schedule_court_date`, `send_signing_link`, `telegram_get_signing_url`, `telegram_document_status`, `get_packet_manifest`.
  - Check-in relay: `twilio_check_in`.
  - Before this change, anyone with the /exec URL could text any number, text co-signers, send Telegram messages, or read client messages, court dates and forfeiture cases. A missing or wrong key now returns `Unauthorized: Invalid API Key` and logs `UNAUTHORIZED_API_ACCESS`. Nothing is sent, read or written.
- Callers: the scheduled Netlify functions in `shamrock-telegram-app` (`court-reminder`, `engagement-watchdog`, `sentiment-watchdog`, `daily-briefing`) send `GAS_API_KEY` as of shamrock-telegram-app #15. That change must deploy **before** this ships with `clasp push`. The other listed actions have no caller in any Shamrock2245 repo. Time-based triggers call functions directly and are unaffected.
- Not gated yet: the browser mini-app actions (`telegram_mini_app_intake`, `telegram_mini_app_upload`, `telegram_payment_log`, `telegram_payment_lookup`, `telegram_checkin_log`, `telegram_client_update`, `telegram_status_lookup`, `telegram_document_lookup`), because a browser cannot hold the key. They need Telegram initData verification first.
- Test: `scripts/test_gas_dopost_risk_actions_auth.mjs` runs `doPost` in a vm with spy SMS, Slack, Telegram, Sheets and UrlFetch. For each action it checks that a missing, wrong or unconfigured key is rejected with zero side effects and that a valid key reaches the handler. It runs in PR CI.

### 2026-10-08 — v2.8.11 — GAS `post_slack_message` requires the API key

**Google Apps Script (`backend-gas/`):**
- `doPost` action `post_slack_message` now requires the GAS API key: `data.apiKey`, or `?apiKey=`, checked with `requireGasApiKey_` against the `GAS_API_KEY` script property. It used to run before any key check, so anyone with the /exec URL could post text into Shamrock's Slack. A missing or wrong key now returns `Unauthorized: Invalid API Key` and logs `UNAUTHORIZED_API_ACCESS`; nothing is posted.
- The only callers are four Netlify functions in `shamrock-telegram-app` (`checkin-geo-alert`, `sentiment-watchdog`, `daily-briefing`, `compliance-digest`). They send `GAS_API_KEY` as of shamrock-telegram-app #14. That change must deploy **before** this ships with `clasp push`.
- Test: `scripts/test_gas_post_slack_message_auth.mjs`, which runs `doPost` in a vm with stubbed Apps Script services. It runs in PR CI.

### 2026-10-08 — v2.8.10 — Shannon notify and repeat-save fixes

**Google Apps Script (`backend-gas/`):**
- `notify_bondsman` always schedules the callback and texts the staff desk. Slack runs only when the CRM submit misses. The CRM payload reuses the call's case reference instead of minting a second intake.
- `save_paperwork_answers` writes the ShannonPaperwork row first, then makes one CRM submit. `create_intake` no longer does the id-status lookup on the voice turn.
- Drafts that store `indemnitor` and `defendant` objects are read for name, phone, and email. A flat stated field still wins.
- The Telegram mini-app Slack post runs only when `saveTelegramIntakeToQueue` did not land the lead in the CRM.

### 2026-10-07 — v2.8.9 — CRM intake for Telegram and Shannon

**Google Apps Script (`backend-gas/`):**
- Telegram bot intakes (`saveTelegramIntakeToQueue`) and Shannon voice (`create_intake`, `save_paperwork_answers`, `notify_bondsman`) now open the lead with `POST /api/intake/submit`. Source tags are `telegram`, `telegram_miniapp`, and `shannon_voice`.
- An ID scan, when one is already on the case or uploaded in the bot, seeds the identity. The stated name, address, phone, and best email then fill it. Bond amounts and booking keys are sent only when the person gave a real one.
- The IntakeQueue sheet, Wix copy, Slack ping, and Shannon staff-desk text run only when that CRM call fails. The ShannonPaperwork sheet still stores the in-call draft later tools read. Failures are logged as `CRM INTAKE FAILED`.
- Auth uses the existing script properties `GAS_API_KEY` or `LEADS_INTERNAL_TOKEN`. The base URL is the existing `LEADS_API_URL` or `SHANNON_LEADS_URL`.

### 2026-09-30 — v2.8.8 — GAS deduplication audit, documentation synchronization, zero code gaps

**Google Apps Script (`backend-gas/`):**
- Resolved 25 duplicate global function and variable declarations across 162 backend files. Because Google Apps Script executes with a single flat global scope, top-level functions with matching names in separate files silently overwrite each other, and duplicate `const`/`let` statements cause runtime initialization errors.
- Consolidated `getConfig`: removed duplicate fallback stub in `Code.js:37` and centralized in `CONFIG.js:301` with script properties caching via `_CONFIG_CACHE`.
- Disambiguated duplicate handlers and helpers:
  - `handleSendForSignature`: API mock in `API.js:56` renamed to `handleSendForSignature_APIMock`, preserving strict security boundary in `Code.js`.
  - `mapIntakeDataToDefendantApplication`: basic mapping in `AdobePDFService.js:264` renamed to `mapIntakeDataToDefendantApplication_Basic` and delegated to `AdobeDataMapping.js`.
  - `getExistingBookingNumbers`: renamed to `getExistingQualifiedBookingKeys` in `QualifiedArrestsSync.js:238`.
  - `safeString_`: renamed to `safeCharlotteString_` in `ArrestScraper_CharlotteCounty.js:468`.
  - `runCollierArrestsNow`: removed redundant wrapper in `Code.js:1366`; canonical function preserved in `ArrestScraper_CollierCounty.js:22`.
  - `formatDate_`: renamed file-scoped helpers in `ArrestScraper_LeeCounty.js` (`formatLeeDate_`), `MCPHelpers.js` (`formatMCPDate_`), and `MenuHelpers.js` (`formatMenuDate_`), keeping canonical general-purpose helper in `Utilities.js:66`.
  - `sendSlackMessage`: renamed direct sender in `SlackIntegration.js:13` to `sendSlackDirect_`; canonical entry point remains in `Code.js:2689` delegating to `NotificationService`.
  - `saveBookingData`: renamed internal storage in `FormDataHandler.js:74` to `FDH_saveBookingData`; canonical `saveBookingData` for Dashboard.html remains in `Code.js:3268`.
  - `handleNewIntake`: renamed in `WixPortalIntegration.js:571` to `handleWixPortalNewIntake`; canonical routing remains in `Code.js:3373`.
  - `generateAndSendWithWixPortal_Safe`: scoped in `Code_Helpers.js` and `ComplianceControls.js`; canonical entry remains in `Code.js`.
  - `extractTextFromPDF`: renamed in `EmailParser.js:185` to `extractTextFromPDF_EmailParser`; canonical Drive v3 OCR remains in `CourtEmailProcessor.js:618`.
  - `postToSlack`: renamed in `SlackNotifier.js:17` to `postCourtSlackMessage` and in `MCPHelpers.js:297` to `postToSlackWebhook`; canonical remains in `CourtEmailProcessor.js:850`.
  - `_getVal`, `_formatMoney`, `_getConfigSafe`: scoped in `DailyOpsReport.js` (`_dor*`) and `TheCloser.js` (`_closer*`).
  - `extractDefendantName`: renamed in `DriveFilingService.js:157` to `extractDefendantName_DriveService`; canonical remains in `WebhookHandler.js:197`.
  - `calculatePremium`: renamed basic single-charge calculator in `FormController.js:86` to `calculateBasicChargePremium`; full statutory multi-charge calculator remains in `Telegram_InlineQuote.js:36`.
  - `getOrCreateSheet_`: scoped in `LeadScoringSystem.js`, `QualifiedTabRouter.js`, and `SheetsManager.js`; canonical array helper remains in `Utilities.js:126`.
  - `mapSheetDataToForm_` & `parseChargesFromSheet_`: scoped in `MCPHelpers.js` and `MenuHelpers.js`; canonical array mappers remain in `Utilities.js`.
  - `getExistingKeys_`: scoped in `QualifiedTabRouter.js` and `SheetsManager.js`.
  - `logProcessingEvent`: renamed in `SecurityLogger.js:28` to `logSecurityProcessingEvent`; canonical remains in `Utilities.js:420`.
  - `runSystemDiagnostics`: scoped in `SetupUtilities.js` and `SystemHealthCheck.js`; canonical remains in `Utilities.js:348`.
  - `getFileExtension`: renamed in `WebhookHandler.js:223` to `getWebhookFileExtension`; canonical dot-prefixed version remains in `Utilities.js:32`.
- Deduplicated object mapping keys in `PDF_Mappings.js`: eliminated duplicate `"shamrock-premium-finance-notice.pdf"` entry that was shadowing signatures (`Defendant Signature`, `Indemnitor Signature`) and payment schedule fields.
- Confirmed exactly 0 duplicate functions, 0 duplicate variables, and 0 duplicate object keys across all 162 backend files.

**Runtime Truth & Documentation Audit:**
- Updated `STATUS.md`, `TASKS.md`, `OPERATIONS.md`, `README.md`, and `COUNTY_STATUS.md` to reflect runtime truth:
  - Active GAS deployment version: `@508` (Dual OpenAI/Grok failover, trigger resilience, full 16-trigger registry per `.gas-config.json`).
  - Wix Editor UI version: `2775`, including statewide Florida Bail Bonds landing page (`/florida-bail-bonds`).
  - DocuSeal is sole active signing provider; staff-gated issuance strictly inside Super CRM (`shamrock-leads`).
  - BlueBubbles iMessage bridge (`239-955-0178`) is active messaging provider; Twilio retained for voice and SMS inbound fallback.

**Test & Verification Suite:**
- Node syntax / `vm.Script` check across all 162 GAS files: 0 errors.
- ESLint lint check across `src/`: 0 errors.
- 29 Python pytest test suites in `scripts/`: 29 passed.
- City hero H1 check: 33 cities, 4 jails passed.

---

### 2026-09-25 — v2.8.7 — County pages SEO: verified jail data, CMS-first copy, clean structured data

**Heads-up:** merging to `main` auto-publishes the live site via `.github/workflows/wix-deploy.yml`.

**Data (`src/backend/data`):**
- Collier: Naples Jail Center, 3347 Tamiami Trail E. (was 3301), plus Immokalee Jail Center, 302 Stockade Road, Immokalee, FL 34142 (`jails` / `jailSites`).
- Lee: two jail sites, Downtown Jail (2115 Dr Martin Luther King Jr Blvd) and Core (2501 Ortiz Ave). Fort Myers landing no longer names FMPD as the holding facility.
- Corrected addresses that conflicted with verified county data: Escambia (2935 North L Street), Orange (Booking and Release Center, 3855 South John Young Parkway), Volusia (1300 Red John Drive), Hendry (101 S Bridge St), plus verified facility names (Hillsborough, Leon, Manatee, Duval, Alachua and others). TBD/unverified values were left as-is.

**County page code:**
- Meta description uses CMS `seoDescription` (falls back to generated copy). City/jail landings prefer their own CMS item (`seoTitle`, `seoDescription`, `h1Headline`, `serviceAreaCopy`, `jailName`) unless it contains a known-wrong address.
- Fixed the doubled "held at X and then booked at X" sentence; multi-site counties list every jail.
- New optional facts block, set only when the element exists and the value is verified (never empty/TBD): `#factsBox`, `#factCountySeat`, `#factCircuit`, `#factJailName`, `#factJailAddress`, `#factCourthouse`, `#factFirstAppearance`, `#factMajorCities`, `#factsLastVerified`, `#factInmateSearchBtn` / `#findSomeoneInJailBtn` ("Find someone in jail"), `#countyHubBtn`, `#cityPagesText`, `#jailPageBtn`. Nearby counties use CMS `neighborCounties` first.
- Sheriff/Clerk rows show CMS names only; the "Sheriff's Office" / "Clerk of Court" placeholders are gone (rows collapse when empty).
- Structured data is now one BreadcrumbList, one LocalBusiness (Fort Myers office, The Colquitt Building, 1528 Broadway) and one FAQPage built from the visible FAQs. HowTo/Service/Organization/Place blocks removed; no rating markup.
- Removed release-time claims ("2-8 hours", "fast release" in jail meta descriptions). Transfer fee copy is $100 (was $125).

**Lists / sync:**
- Sitemap, county directory and tier lists skip `active=false` items.
- `syncCountiesToCms` / `seedCityAndJailLandings` now fill empty fields only and never re-activate items, so they cannot overwrite the verified CMS data.

**Still Editor-only:** single H1 bound to `h1Headline`, facts block layout (create the IDs above), qx7lv SEO title pattern, noindex for the r1yb8/becrn/bh0r4 pages.

### 2026-08-28 — v2.8.6 — Staff prompt lightbox

- Added `StaffPromptLightbox` Velo file, `<shamrock-staff-prompt>` custom element, and an in-iframe modal in `staff-portal.html`.
- `/portal-staff` finalize / power / case / custody prompts use the iframe modal first (works without a new Editor lightbox), then `StaffPromptLightbox`, then the custom element.
- Editor bind (optional): create lightbox named `StaffPromptLightbox` with `#promptTitle`, `#promptHint`, `#promptInput`, `#promptSelect`, `#promptConfirmBtn`, `#promptCancelBtn`. Keep `#staffPortal` on the staff page.

### 2026-08-28 — v2.8.5 — Staff launchpad boundary + production docs

**Wix clipboard:**
- Staff Defendant Details (page + lightbox) no longer calls retired `initiateSigningWorkflow` packet-create. Email/SMS/kiosk now look up a staff-issued DocuSeal URL, open `SigningLightbox`, or text that URL. Missing sessions tell staff to issue in Super CRM.
- Staff finalize no longer depends on a missing `#lightbox1`; unsigned cases confirm via the existing select prompt.
- Added `SUPER_CRM_URL` on `portal-config.js`.

**Docs (portal + Super CRM):**
- `USER.md` / `TASKS.md` / `STATUS.md`: Editor is the live production surface; Studio canvas is deferred. Next gates are B3/B5/D2 in `shamrock-leads`.
- Retired SignNow MCP help skills removed from `.agent/skills`.

**Not in this release:** Wix Studio canvas, human-gated B3/B5/D2 smokes, secret rotation (C3).

### 2026-08-25 — v2.8.4 — Clipboard factory harmony (Editor live, no Studio cutover)

**Doctrine:** Website is the clipboard. Super CRM is the brain. DocuSeal is staff-gated. OSI preferred.

**GAS (existing `/exec` IDs only):**
- Pushed factory and redeployed portal `…CvP-Z` and school `…Qa_DMg` as **@468**. Health identifier is `V468`.
- Added `ClipboardBridge.js` so Wix clipboard actions (`syncCanonicalIntake`, `lookupDefendant`, `processIdOcr`, walk-in/kiosk, signing completion) persist and notify without issuing packets.
- Remaining SignNow send wrappers (`sendForSignature`, portal signing sessions, MCP packet create, `generateAndSendWithWixPortal*`) fail closed.
- Shannon factory prompt Path B creates intake only; it does not promise a signing packet.

**Wix Editor (published local Velo):**
- `callGasAction` allowlist includes clipboard actions and drops retired `submitIndemnitorPhase1`.
- Staff dashboard opens the canonical factory URL, not the dead `R6fSFQ` 404.
- Signing launchpad accepts only `sign.shamrockbailbonds.biz` / DocuSeal hosts.
- Booking lookup no longer invents mock defendants.
- Staff portal magic-link / stealth-poke imports and county hero `tel:+12393322245` restored so publish validation passes.

**Not in this release:** Wix Studio canvas, Prompt 19 device QA, human-gated B3/B5/D2 smokes, BlueBubbles tunnel restore, ElevenLabs UI prompt resync.

### 2026-08-21 — v2.8.3 — Public HTTP and factory surface hardening

**Wix HTTP functions:**
- Retired unauthenticated diagnostics (`testAuth`, `testTwilio`, `testGasConnection`, `debugCounties`).
- Fail-closed, timing-safe `GAS_API_KEY` checks on admin/sync/intake/SMS/secrets endpoints.
- Removed spoofable `x-gas-caller` bootstrap that returned `GAS_API_KEY`. Secrets dump is now allowlisted and never returns `GAS_API_KEY`.
- Twilio status/inbound signatures fail closed; inbound TwiML XML-escapes caller content.
- Telegram webhook verifies `X-Telegram-Bot-Api-Secret-Token` when `TELEGRAM_WEBHOOK_SECRET` is set.
- Intake webhook, county sync, and setup routes no longer run without a key.
- Public responses no longer echo `error.message` / stacks.

**Other portal hardening:**
- `callGasAction` allowlists GAS actions so anonymous web-method callers cannot fire arbitrary factory actions.
- Locked dangerous `.jsw` web methods (secrets, admin provisioning, cron, debug/test modules) away from anonymous invoke.
- Staff portal HTML-escapes roster fields and restricts iframe `postMessage` origin.

**GAS factory:**
- Unauthenticated `?test=connection` no longer returns masked keys or script URLs.
- `?testDoc`, `?format=json` scrape/test/setup, and all GET `action=` routes except `ping`/`health` now require `apiKey`.

**Follow-up hardening:**
- Locked unauthenticated `integrations.web.js` routes (`documentsAdd/Batch/Status`, arrest leads, Slack notify, sheets sync). Contact form stays public with field-length limits.
- GAS doPost API-key compare is fail-closed and timing-safe; client error bodies no longer include stack traces.
- Mini-app Drive uploads are MIME/size/filename constrained and rate-limited.

**Ops:** Wix publish + `clasp deploy -i <existing ID>` (no new `/exec` URL). Node-RED jobs now send `apiKey` in the GAS JSON body (headers are ignored by Apps Script). Re-run Telegram webhook setup after `TELEGRAM_WEBHOOK_SECRET` is set so Telegram sends the secret token. Sync `shamrock-node-red` flows to the VPS after pull.

### 2026-08-16 — v2.8.2 — Legacy e-sign retirement and DocuSeal binding gate

**Production release:**
- Promoted portal commit `6fae72c` and factory-load follow-up `90f0aac` to `main`; Wix release workflow `31976250717` completed successfully.
- Updated the **existing** stable Apps Script deployment to **@464** (`V464 - fix retired legacy export`) without changing its `/exec` URL.

**Retirement and safety controls:**
- Removed active legacy e-sign provider modules, direct webhooks, factory senders, provider network calls, embedded-signing lightboxes, Node-RED tracker flows, and unverified signing-link delivery routes.
- Retained historical packet fields as read-only compatibility data; no signed packet is mutated in place.
- Hardened active DocuSeal packet creation to require validated Match, bound BondCase, explicit OSI/Palmetto surety, assigned POA tier, canonical recipient email, and a fresh packet ID. Packet-time identity, recipient, case, POA, and financial overrides now fail closed.

**Verification:**
- Focused DocuSeal service suite passed (**19 tests**); deployment workflows for the portal, Auto-CRM, and Node-RED completed successfully.
- Stable factory health returned `success:true`; leads, DocuSeal, Bail School, paperwork portal, and Postiz `/auth` returned `200`.
- This release does **not** complete the staff-gated write-bond → DocuSeal → payment → active-bond smoke, staff-approved outbound iMessage smoke, or historical secret rotation.

### 2026-08-16 — v2.8.1 — Direct paperwork safety guard

**Production release:**
- Promoted `ff28e9e` to `main`; Wix release workflow `31973032502` completed successfully.
- Pushed the portal factory and redeployed the **existing** stable Apps Script deployment as **@462** (`V462 - fail closed retired direct paperwork routes`). The stable `/exec` URL did not change.

**Fail-closed paperwork control:**
- Retired direct SignNow routes for Shannon, staff packet generation, Phase 1, and Phase 2 now return a non-mutating block before any packet, signing link, payment request, client contact, or record mutation.
- Active paperwork remains **Super CRM DocuSeal-only**, following validated Match → BondCase → explicit surety → assigned POA → staff approval.

**Verification:**
- Stable factory health returned `success:true` (`V409` health identifier); leads `/health`, DocuSeal, Bail School, paperwork portal, and Postiz `/auth` returned `200`.
- This release does **not** complete the staff-gated write-bond → DocuSeal paperwork or outbound iMessage smokes, and does not replace historical secret rotation.

### 2026-08-06 — v2.8.0 — Bail School catalog alignment + embed harden

**Bail School (public marketing):**
- Replaced retired offerings (*Indemnitor Basics*, *The Agent Path*, *30-Hour Correspondence*, *Masterclass*, etc.) with the live LMS catalog from `shamrock-bail-school/lib/courses.ts`:
  - **20-Hour Correspondence** — $199 (list $299), SwipeSimple 20hr link, dashboard `/dashboard/correspondence`
  - **120-Hour Pre-Licensing** — $649 (list $1,200), SwipeSimple 120hr link + schedule CTA, dashboard `/dashboard/120hr`
  - **Simulator pass** — $49 (list $99; included free with 120hr)
- Updated `netlify-embeds/bail-school.html` + mirror `src/custom-embeds/bail-school-embed.html` (meta, JSON-LD, FAQ, hero, CTAs).
- Rewrote `src/backend/data/bailSchoolCourses.json` and Wix `Bail School.sftg6.js` SEO FAQ/Course schema.
- Updated `content/pages/become-bondsman.md`, Telegram hub school banner, curriculum docs.

**Hardening:**
- Embed: HTML escape for FAQ/cards, payment URL host allowlist, dual postMessage types (`setHeight`/`RESIZE`, `SUBSCRIBE_EMAIL`/`bailSchoolNotify`), parent ACK for subscribe success/error, email validation.
- Wix page: cache-busted embed URL (`?v=`), dual message listeners, height clamp, safer email handling.
- Netlify local link for embeds folder points at site **`shamrock-embeds`** (not telegram).

**Ops:** Netlify `shamrock-embeds` prod redeployed; **Wix publish still required** for Velo page code.

---

### 2026-07-08 — v2.7.0 — Security scrub, school price alignment, ecosystem docs

**Security:**
- Removed hardcoded API secrets / token dumpers from GAS setup & tests; fail closed without `GAS_API_KEY` where applicable.
- Expanded `.gitignore` / `.claspignore`; documented rotation in `SECRETS_ROTATION_GUIDE.md`.
- `location-tracker.jsw` no longer uses a hardcoded fallback key.

**Bail School (marketing + payments):**
- Public Agent Path / 120hr price set to **$649** across embeds, FAQ, and Course schema (was $699).
- Removed incorrect $249 “pay” CTA that reused the $649 SwipeSimple link.
- SwipeSimple unlock mapping remains `$199`→20hr, `$649`→120hr in `BailSchoolPayments.js`.

**Docs / tooling:**
- Added `STATUS.md` (true git vs ops state).
- Added `scripts/check_ecosystem_secrets.py` wrapper (delegates to `shamrock-leads`).

**Ops still required:** rotate leaked secrets; redeploy GAS; republish Wix; redeploy Netlify bail-school embed host.

---

### 2026-04-24 — v2.6.0 — Infrastructure Sync & Documentation Overhaul

**Added:**
- `backend-gas/Code.js` — Twilio webhook forward in `twilio_check_in` action: fire-and-forget relay of SMS check-in data to Bond Tracker VPS (`178.156.179.237:8001/webhook/sms`) for IP geolocation tagging.

**Changed:**
- **GAS V368 @432 deployed** — Includes Twilio webhook forward integration.
- All active documentation migrated from `swfl-arrest-scrapers` to `shamrock-leads` repo references.
- Added `shamrock-bond-tracker` to repo listings (GPS/geolocation tracker microservice).
- County count updated from 19 → 20 across all docs (added Broward, Duval, Escambia, Pasco, Volusia).
- GAS version corrected from "v415+" → "V368 @432" across all docs.
- Repo count updated from 5 → 7 (added `shamrock-leads`, `shamrock-bond-tracker`).
- `COUNTY_STATUS.md` — Full rewrite: intervals now match `main.py` APScheduler config, counties alphabetized, expansion targets updated.
- `docs/hetzner.md` — All clone URLs, systemctl commands, and runner registration updated to `shamrock-leads`.
- `docs/ARCHITECTURE.md` — Mermaid diagram and scraper section updated.

---

### 2026-04-16 — v2.5.0 — Site Health & Documentation Refresh

**Fixed:**
- `src/pages/masterPage.js` — Added `setupFooterDynamic()` to `initCriticalUI()`. Dynamically sets copyright year via `new Date().getFullYear()` and overrides broken footer links at runtime.
- `src/public/siteFooter.js` — Corrected footer link paths: Counties → `/#counties`, Directory → `/#counties`, Become a Bondsman → `/how-to-become-a-bondsman`. Removed incorrect `-county` suffix from popular county slugs.
- `src/pages/Testimonials (List).bv3hz.js` — Schema fallback date changed from hardcoded `2025-01-01` to dynamic `${new Date().getFullYear()}-01-01`.

**Changed:**
- All 14 root documentation files updated to current project state (April 16, 2026).
- Node-RED stats corrected across all docs: 21 flow tabs, 836 nodes, 64 crons, 10 dashboard pages.
- `USER.md` priorities updated: MongoDB, CommPrefs, Hetzner runners marked as completed; Review Harvester and The Closer wiring added as immediate priorities.
- `ONBOARDING.md` fixed: replaced references to archived `LOGBOOK.md` and `STANDARD_OPERATING_PROCEDURES.md` with current workflows.
- `TOOLS.md` expanded: added SSH/Wix MCP servers, reorganized skills into categories, removed stale Mem0 reference.
- `COUNTY_STATUS.md` enriched: added cron schedules, accurate stacks from scraper repo, expanded Wave 1 SmartCOP details.
- `TASKS.md` — Added Phase 7.7 (Site Health & SEO Maintenance) as completed.

---

### 2026-04-07 — v2.4.0 — Wix Deploy Pipeline Repair (Crypto ESM + Auth)

**Fixed:**
- `src/backend/http-functions.js`, `auth-utils.jsw`, `auth-utils.js`, `portal-auth.jsw`, `signnow-webhooks.jsw` — Replaced all default `import crypto from 'crypto'` with named imports (`import { createHmac, createHash } from 'crypto'`). Wix Velo's ESM environment forbids CommonJS default imports of Node.js built-ins.
- Stripped all `crypto.` prefixes from call sites (e.g., `crypto.createHmac(...)` → `createHmac(...)`), including multiline chained patterns.
- Resolved naming conflict in `auth-utils.jsw` where local exported `createHash` collided with the import — aliased as `_cryptoCreateHash`.
- `GitHub Secrets / WIX_CLI_API_KEY` — Expired key regenerated from `manage.wix.com/account/api-keys`.

**Result:**
- GitHub Actions Run #25 — ✅ Succeeded (32 seconds)
- Auto-deploy on every push to `main` is fully operational

---

### 2026-04-02 — v2.3.0 — Site-Wide SEO Hardening & Documentation Cleanup

**Added:**
- Unified `Organization`, `LocalBusiness`, `BreadcrumbList`, and `SpeakableSpecification` schema markup on all 9 public pages.
- `FAQPage` schema on Homepage (5 Q&As), About (4 Q&As), and Contact (4 Q&As) pages — 13 total FAQ pairs targeting AI search queries.
- Canonical URLs, Open Graph, and Twitter Card meta tags standardized across all pages.

**Fixed:**
- Standardized phone number format (`+1-239-332-2245`) across all schema markup.
- Added missing Telegram `sameAs` links to Blog, Post, and Testimonials page schemas.
- Corrected placeholder phone number `(239) 555-BAIL` → `(239) 332-2245` in Contact page error handler.

**Changed:**
- Reorganized `.gitignore` — added `*.csv` and `**/service_account*.json` patterns, grouped by category.
- Moved 6 stale root docs to `docs/archive/2026-04/`.
- Moved 11 root Python scripts to `scripts/data-tools/`.
- Moved 12 root JS/MJS test scripts to `scripts/testing/` and `scripts/utilities/`.
- Moved 6 root shell scripts to `scripts/utilities/`.
- Moved 15 root CSV/JSON data files to `data_imports/`.

---

### 2026-03-08 — v2.2.1 — Phase 5: Automated Reporting & Agency Management

**Added:**
- `backend-gas/BondReportingEngine.js` — Automated weekly liability tracking, Agent Commissions (1099), and Void/Discharge Reconciliation.
- `backend-gas/CourtReminderSystem.js` — Automated SMS/WhatsApp court reminders (7, 3, 1 day prior).
- `backend-gas/ClientCheckInSystem.js` — Weekly SMS check-ins for active clients.
- `backend-gas/PaymentPlanReconciliation.js` — SwipeSimple integration for delinquent payment plans (>30 days).

---

### 2026-02-28 — v2.2.0 — Telegram Mini App Intake Hardening

**Fixed:**
- `shared/brand.js` — Changed global Telegram SDK declarations from `const` to `var` to fix `SyntaxError`.
- `intake/app.js` — Complete rewrite: removed duplicate Telegram SDK declarations, wired all `brand.js` shared utilities.
- `intake/index.html` — Removed duplicate `theme.css` include, ensured correct script load order.
- `Telegram_IntakeQueue.js` — Consent field mapping: `consent` → `consentGiven` + `consentTimestamp`.

**Added:**
- `intake/app.js` — `captureLocationTiered()` (4-tier GPS cascade), `gasPost()` (real response handling), session persistence.
- `Telegram_IntakeQueue.js` — 7 new columns in `TelegramIntakeData` sheet.

**Cleaned:**
- Deleted 17 stale GAS deployments (was at 20/20 limit, now 4/20).

---

### 2026-02-27 — v2.1.0 — Automation Factory Gap-Fill

**Fixed:**
- `accessCodes.jsw` — Syntax bug in `generateRandomCode()`: `});` inside `for` loop body.

**Added:**
- `backend/intakeQueue.jsw` — Full IntakeQueue CMS bridge.
- `backend/pendingDocuments.jsw` — Full PendingDocuments CMS module.
- `backend/http-functions.js` — Wix HTTP Functions: `POST /signNowWebhook`, `POST /createPendingDoc`, `POST /submitIntake`, `GET /healthCheck`.
- Member dashboard pages: Defendant, Indemnitor, Staff.

---

### 2025-10-01 — v0.1.0 (MVP Draft)
- **Added**: Initial documentation scaffold: API_SPEC.md, SCHEMAS.md, PDF_TEMPLATES.md, FLOW.md, SECURITY.md, TASKS.md, AGENTS.md, OPS.md, DEPLOYMENT.md, STYLEGUIDE.md, ROADMAP.md, CONTRIBUTING.md, TESTING.md, METRICS.md.

---

### Template for Future Entries
`YYYY-MM-DD — vX.Y.Z`
- **Added**: new feature
- **Changed**: updated behavior
- **Fixed**: bug or issue
- **Removed**: deprecated feature
