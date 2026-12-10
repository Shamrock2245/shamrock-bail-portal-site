# Portal Site — True Status

> **Last verified:** 2026-12-10  
> **Repo:** `Shamrock2245/shamrock-bail-portal-site` · branch `main`  
> **Product URL:** `https://shamrockbailbonds.biz` (Live public site on Wix Studio, `uiVersion` 739 — auto-published from `main` via `.github/workflows/wix-deploy.yml`)  
> **Role:** Brand clipboard + GAS factory — **Shamrock’s Platform** factory layer  
> **Platform prod checklist:** `shamrock-leads/docs/ECOSYSTEM_PROD_CHECKLIST.md`

---

## 1. What this repo is

| Layer | Tech | Role |
|---|---|---|
| **Frontend (Public / Studio Live)** | Wix Studio / Velo (`src/`) | ✅ **Live on Wix Studio** (`shamrockbailbonds.biz`, site `a00e3857-675a-493b-91d8-a1dbc5e7c499`, `uiVersion` 739). |
| **Backend Clipboard Services** | Wix Velo Backend (`src/backend/*.jsw`) | ✅ **Live on Wix Studio** — ID OCR, verbatim case hydrator, drafts, canonical sync, signing launchpad, ServiceAreas, session-bound portal reads, BlueBubbles/SMS controls, UTM attribution intake forwarding, and Contact Form → CRM forwarding (`contact-api.jsw` → `leadsIntake.jsw`). Default surety is OSI. |
| **Backend Factory** | Google Apps Script (`backend-gas/`, 190+ files) | ✅ **Live @518 (`V518`) leads / @519 school** on both stable `/exec` deployments (`…CvP-Z`, `…Qa_DMg`) — webhook processing, aligned staff desk phones (`9365`/`7008`/`0178`), TheCloser dry-run & portal resume URLs, review candidate opt-out/FTA/dedup guards, school unlocks, `test_gas_version_sync.mjs` synced. |
| **Related** | Netlify embeds & Mini-Apps | Netlify paperwork launchpad, Telegram WebApps, Bail School embed, Communication Preferences embed. |

**Not** the student LMS (that is `shamrock-bail-school`).  
**Not** the arrest Super CRM & multi-state brain (that is `shamrock-leads`).

---

## 2. Code on `main` (Implemented & Current)

| Area | Status |
|---|---|
| **Wix Studio Cutover & Public SEO/CRO** | ✅ **Live on `main`** — Studio `uiVersion` 739 live (DOM order & accessibility pass + fail-closed blog quality gate `v2.8.43`); 67-county + city + jail pages, quick facts SSR fix (`#text67`), county SMS button binding (`#smsBondsmanBtn`), WCAG AA button contrast & mobile dark-canvas sweep, dynamic county sitemap & `robots.txt` AI/LLM indexing, Service/FAQ JSON-LD, verbatim charge hydrator. |
| **UTM Attribution & GA4 Pipeline** | ✅ **Live on `main` (2026-12-07)** — Isomorphic capture & PII-free `CustomEvent` tracking (`src/public/attribution.js`, `masterPage.js`), live Wix Marketing Tags (`G-2GR9NGRNRF`, `GTM-M5HK4JZ`, Meta Pixel `878001080070717`), non-`ht` launchpad param forwarding, and CRM webhook persistence (`docs/ANALYTICS_TRACKING_PLAN.md`). |
| **Netlify Embeds Parity & Hardening** | ✅ **Live on `main` (2026-12-03)** — Private/auth embed routes hardened with `noindex/no-store/no-referrer` (`netlify-embeds/_headers`), automated Netlify deploy workflow (`.github/workflows/deploy-netlify-embeds.yml`), byte-parity check (`test_netlify_embeds_parity.mjs`), and 20-endpoint live uptime probe (`check-live-site.mjs`). |
| **Shannon Voice Direct ID Capture** | ✅ **Live on `main` (2026-12-02)** — `request_id_photo` and `check_id_upload` route directly to Hetzner FastAPI (`leads.shamrockbailbonds.biz/api/paperwork/shannon/*`) to eliminate GAS cold-start retries. |
| **Bond Portal, Telegram, Shannon, DocuSeal** | ✅ **Code-enforced:** DocuSeal is sole active signing provider; staff-gated issuance in Super CRM; Wix acts strictly as non-issuing clipboard launchpad. Role-scoped session binding (`portalSessionGuards.js`), cosigner self-invite, live case status & Pay now, and Communication Preferences overlap/save-serialization hardening. |
| **Legacy SignNow Execution** | ✅ **Retired (Live @508+)** — Direct routes, factory senders, MCP packet helpers, and Wix portal send wrappers fail closed. Historical fields remain read-only. |
| **Surety Realignment** | ✅ Active paperwork requires explicit `surety_id`. Only OSI and Palmetto are active sureties (OSI default). Accredited and Bankers removed from active lists; Lexington National, Roche, Universal, Bankers remain inactive/future options. |
| **Bail School Education Management** | ✅ GAS unlock poller, SwipeSimple integration ($199 20hr / $649 120hr / $49 simulator) inside `shamrock-bail-school`; public Wix `/bail-school` displays "Pending course approval" pending FLDFS approval. |
| **Security & Secrets Scrub** | ✅ Hardcoded secrets scrubbed; HMAC webhook signatures fail closed; GAS risk/Mini App/`caller_context` endpoints require `GAS_API_KEY`; BlueBubbles/SMS web methods owner-only. |
| **MongoDB Atlas Event Logging** | ✅ `MongoLogger.gs` + `mongo_writer.py` logging business events to Atlas. |
| **GAS Closer, Staff Alerts & Review Hardening** | ✅ **Live @518 (`V518`):** `Shannon_PaperworkTools.js` staff desk phones aligned to `9365`/`7008`/`0178`; `TheCloser.js` dry-run mode + `/portal-landing` resume links; `NodeRedHandlers.js` review candidate DNC/FTA/dedup guards & limit clamping; VM behavioral test suite in CI. |

---

## 2a. Website Applications → CRM Intake & Hardened Embeds

| Area | Status |
|---|---|
| **Website applications → CRM** | ✅ **Live on `main`** — Wizards submit via `backend/leadsIntake.jsw` → CRM `/api/webhooks/wix-intake` (Mongo `intake_queue` first, including sanitized `attribution`), success only on `success:true`, Pay-by-card on success. See `docs/WIX-TO-CRM-INTAKE.md`. |
| **Sheets Intake Ledger** | ✅ **Live on `main`** — `backend-gas/IntakeLedger.js` (`appendIntakeLedger`), called by the CRM fan-out after Mongo save. |
| **Staff Portal / Lobby Tablet** | ✅ **Retired in code** — Redirects to CRM / fails closed. Wix visual removals: `docs/STAFF-PORTAL-RETIREMENT.md`. |
| **Communication Preferences Hardening** | ✅ **Merged & Live on `main`** — Overlap/save serialization, CMS+GAS consent sync (`src/backend/commPrefs.js`, `backend-gas/CommPrefsGate.js`), and hardened Netlify embed (`shamrock-embeds.netlify.app`). |
| **First Appearance Indexing & Sitemap** | ✅ **Merged & Live on `main`** — County canonicals, dynamic `/_functions/sitemap`, and CI verification (`scripts/test_indexing_sitemap_fa.mjs`). |

---

## 3. Ops Checklist (Runtime Truth)

| Item | Notes |
|---|---|
| **GAS Deployment** | ✅ **@517 (`V517`)** on stable leads `/exec` ID (`…CvP-Z`), school `/exec` (`…Qa_DMg`). Synced with `.gas-config.json` & verified via `test_gas_version_sync.mjs`. |
| **Wix Public Surface & Analytics** | ✅ Live on Wix Studio (`uiVersion` 705) via `wix-deploy.yml` auto-publish on pushes to `src/**`; GA4 `G-2GR9NGRNRF`, GTM `GTM-M5HK4JZ`, Meta Pixel `878001080070717` enabled. |
| **Bail School Pricing** | ✅ Verified live — 120hr course at $649; 20hr course marked "Pending course approval" (#648-FL pending course approval) with no public price. |
| **Netlify Paperwork Host** | Serves role-aware intake launchpad and `communication-preferences.html`; presents DocuSeal only when staff-issued session exists. |
| **SwipeSimple Gmail Poller** | Automated 5-min trigger active for course unlock and payment plan reconciliation. |

---

## 4. Canonical Links & Related Repos

- **Phase 8.5 Gap Report:** [`docs/PHASE_85_GAP_REPORT.md`](docs/PHASE_85_GAP_REPORT.md)
- **Canonical Paperwork Architecture:** [`docs/CURRENT_PAPERWORK_ARCHITECTURE.md`](docs/CURRENT_PAPERWORK_ARCHITECTURE.md)
- **Super CRM & Scraper Fleet:** `shamrock-leads` (Hetzner VPS Docker stack)
- **Ops Hub & Scheduler:** `shamrock-node-red`
- **Bail School LMS:** `shamrock-bail-school`
- **Telegram Mini-Apps:** `shamrock-telegram-app`
- **Bond Tracker (private):** [`Shamrock2245/shamrock-bond-tracker`](https://github.com/Shamrock2245/shamrock-bond-tracker) — GPS/IP check-in geolocation; private repo (not missing)
- **Staff Auto-CRM URL:** `https://leads.shamrockbailbonds.biz` (canonical; not raw Hetzner `:8088`)
