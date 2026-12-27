<div align="center">

<img src="public/assets/kinavi.webp" alt="Kinavi — AI companion for doctor visits" width="220">

# Kinavi

**Helps older adults remember what their doctor said and keep family updated.**

A mobile-first AI healthcare companion for older adults powered by three collaborating AI companions—**Milo** (before the visit), **Luna** (during the visit), and **Nori** (after the visit)—running on **Google Gemini** (`gemini-3.1-flash-lite`) via the Vercel AI SDK, grounded in official **openFDA** drug labeling references, backed by private audio storage, and paired with account-less read-only family sharing.

[![Track](https://img.shields.io/badge/ForgeHacks_Dec_2026-AI_for_Social_Good-0D9488?style=flat-square)](https://forgehacks-december-2026.devpost.com/)
[![AI Engine](https://img.shields.io/badge/AI_Engine-Google_Gemini_(3_Agents)-2563EB?style=flat-square)](#technical-proof)
[![Grounding](https://img.shields.io/badge/Grounding-Official_openFDA_API-0F766E?style=flat-square)](#technical-proof)
[![Database](https://img.shields.io/badge/Neon_Postgres-25_Tables_%2B_47_APIs-115E59?style=flat-square)](#technical-proof)
[![Tests](https://img.shields.io/badge/Checks-0_TS_Errors_%7C_51_Vitest_Tests-16A34A?style=flat-square)](#testing-and-verification)

[Open Kinavi](https://kinavi.vercel.app) · [Demo video](https://youtu.be/2jc63HXLcv0) · [Dashboard](https://kinavi.vercel.app/dashboard) · [Family mode](https://kinavi.vercel.app/family) · [GitHub](https://github.com/rikokurnia/kinwell) · [Judge walkthrough](#judge-walkthrough) · [Technical proof](#technical-proof) · [Run locally](#run-locally)

</div>

---

## Project overview

### The problem

Older adults managing chronic conditions face a recurring memory and coordination gap between doctor visits:

1. **Immediate information loss:** Research published in the *Journal of the Royal Society of Medicine* shows patients immediately forget **40%–80%** of medical information provided by clinicians, and almost **half of what is remembered is recalled incorrectly** ([Kessels, JRSM / PMC539473](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC539473/)).
2. **Living alone without a second pair of ears:** **26%–28%** (**~16.2 million**) of U.S. adults aged 65+ live alone ([Pew Research Center, Dec 2025](https://www.pewresearch.org/short-reads/2025/12/04/smaller-share-of-older-u-s-adults-live-alone-today-than-in-1990/) · [ACL Profile of Older Americans](https://acl.gov/sites/default/files/profile-of-older-americans/2023/Profile%20of%20Older%20Americans%202023.pdf)).
3. **Fragmented family caregiving:** **63 million** U.S. adults (~1 in 4) act as family caregivers—**51 million** caring for an adult aged 50+—often coordinating from another city without clear visibility into visit plans or upcoming questions ([AARP & NAC, Caregiving in the US 2025](https://www.aarp.org/about-aarp/press-center/info-2025/caregiving-in-the-us-2025.html) · [NAC Hub](https://www.caregiving.org/caregiving-in-the-us-2025/)).

### Our approach

**Kinavi** connects one spoken concern from a daily check-in all the way to the next doctor’s appointment and family update—without acting as a diagnostic chatbot.

| Core module | Role in the patient journey | Implementation & safety boundary |
|---|---|---|
| **Nori (After the visit — Nurse)** | Runs daily voice/text check-ins, tracks routine tasks & vitals, and captures new symptoms or concerns in the patient's own words. | Voice recording + transcription stored privately; feeds structured check-in history into shared patient context. |
| **Luna (During the visit — Scribe & Safety)** | Stores dated consultation recordings with timestamped highlights, AI summaries, follow-up steps, and medication reviews. | Queries official **openFDA `drug/label.json`** for label context with explicit uncertainty flags and non-diagnosis disclaimers. |
| **Milo (Before the visit — Receptionist)** | Manages upcoming appointments, visit checklists, and saved questions so patients walk in prepared. | Links appointment plans directly to saved concerns; patient remains in full control of confirming and asking questions. |
| **Family Mode (Account-less sharing)** | Lets the patient choose exactly which sections to share (daily progress, routine, vitals, appointments, medicines, visit summaries) via one read-only link. | **Zero sign-up required for family.** Enforced via signed HTTP-only cookies, 7-day expiry, section-level filtering, and instant revocation. |

---

## Judge walkthrough

1. **Watch the 2:30 product story & demo:** [https://youtu.be/2jc63HXLcv0](https://youtu.be/2jc63HXLcv0)
2. **Explore the hosted app:** Open [https://kinavi.vercel.app](https://kinavi.vercel.app) and visit `/dashboard` to inspect **Milo**, **Luna**, and **Nori** with the isolated **Alice** demo care profile.
3. **Trace one concern end-to-end:**
   - **Nori:** Review daily check-in history and voice notes.
   - **Luna:** Open a dated consultation, jump to the medication-review audio timestamp, and inspect the official **openFDA** drug label source & non-diagnosis disclaimer.
   - **Milo:** View the upcoming appointment checklist and saved doctor questions.
4. **Verify account-less Family Mode:** Open [https://kinavi.vercel.app/family](https://kinavi.vercel.app/family) or create a read-only family link from the profile menu and open it in an incognito window—no login required, private chats/audio never exposed.

---

## Technical proof

Kinavi is built as a full-stack, schema-validated multi-agent system—not a single-prompt LLM wrapper:

| Layer | Verified implementation in this repository |
|---|---|
| **AI Model & Multi-Agent Engine** | Runs **Google Gemini** (`AI_PROVIDER=google`, configured with `gemini-3.1-flash-lite` for `AI_MODEL_MILO`, `AI_MODEL_LUNA`, and `AI_MODEL_NORI`) via the **Vercel AI SDK (`ai` v7)** with streaming responses, structured extraction, and tool calling across **11 modular agent files** (`src/agents/`). Provider-agnostic abstraction also supports OpenAI and Anthropic. |
| **Official Grounding & Guardrails** | Direct integration with the official **openFDA Drug Labeling API** (`https://api.fda.gov/drug/label.json`) paired with explicit uncertainty disclosures and strict non-diagnosis guardrails—Kinavi surfaces questions for clinicians rather than diagnosing or altering prescriptions. |
| **Database & Shared Contracts** | **25 relational PostgreSQL tables** on **Neon** via **Drizzle ORM** (including a partial unique index enforcing a single active care plan per patient), **47 Next.js App Router API endpoints** (`src/app/api/`), and end-to-end **Zod v4** request/response contracts (`src/contracts/` + `docs/api-contract.md`). |
| **Privacy & Media Security** | Consultation and check-in audio files are stored in **private Vercel Blob storage** behind an owner-verified streaming proxy. Authentication uses **Better Auth** with HTTP-only sessions; Family Mode uses a dedicated HMAC-signed guest cookie (`FAMILY_SESSION_SECRET`) with section filtering, expiration, and instant revocation. |
| **Automated Verification** | TypeScript strict typecheck passes with **0 errors** (`npm run typecheck`). Vitest suite includes **10 test files / 51 tests** covering agent tools, task actions, voice interpretation, openFDA parsing, Zod contracts, ownership boundaries, and family-link security & revocation. |

**Security & key isolation:** **Zero secret keys or `.env` files exist in git.** `.gitignore` excludes all `.env*` files except `.env.example` (which contains placeholders only). Production secrets (`GOOGLE_GENERATIVE_AI_API_KEY`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `FAMILY_SESSION_SECRET`, `BLOB_READ_WRITE_TOKEN`) live strictly as server-side environment variables and are never exposed via `NEXT_PUBLIC_*`.

### Repository structure

```text
src/
  agents/         3-agent orchestration (Milo, Luna, Nori), Gemini/LLM provider, prompts & tools
  app/            Next.js App Router pages (/, /dashboard, /family) & 47 backend API routes
  components/     Mobile-first patient UI, companion chat, audio waveform & family views
  contracts/      Shared Zod v4 schemas for agents, consultations, medications & family links
  db/             Neon PostgreSQL Drizzle schema (25 tables), migrations & isolated Alice demo seed
  hooks/          Client state & React Query hooks
  lib/            API clients, auth helpers, environment & family URL utilities
  server/         openFDA client, private Blob audio proxy, voice interpreter & security tests
docs/             API contract & architecture references
public/           Kinavi wordmark, companion avatars & demo audio assets
```

---

## Run locally

Use **Node.js 20+**. *(The hosted deployment at [kinavi.vercel.app](https://kinavi.vercel.app) is the fastest way to evaluate the app without local setup.)*

```sh
npm ci
cp .env.example .env.local
npm run db:migrate
ENABLE_DEMO_SEED=true npm run db:seed:demo
npm run dev
```

Open `http://localhost:3000`. Configure the required **server-side** environment variables in `.env.local` *(never commit `.env` or `.env.local`)*:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` / `BETTER_AUTH_URL` | Canonical app origin (`http://localhost:3000` locally; `https://kinavi.vercel.app` in production) |
| `DATABASE_URL` | Neon PostgreSQL pooled connection string |
| `BETTER_AUTH_SECRET` | 32+ char random secret for Better Auth HTTP-only sessions |
| `FAMILY_SESSION_SECRET` | Separate 32+ char HMAC secret for signed account-less family guest cookies |
| `BLOB_READ_WRITE_TOKEN` | Private Vercel Blob store token for consultation and voice audio |
| `AI_PROVIDER` | Set to `google` for Gemini (also supports `openai` or `anthropic`) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Server-only Google Gemini API key *(never expose via `NEXT_PUBLIC_*`)* |
| `AI_MODEL_MILO` / `AI_MODEL_LUNA` / `AI_MODEL_NORI` | Per-agent model IDs (production uses `gemini-3.1-flash-lite`) |
| `STT_PROVIDER` / `TTS_PROVIDER` | Optional speech-to-text (`openai` / `deepgram`) and text-to-speech (`openai` / `elevenlabs`) |
| `OPENFDA_API_KEY` | Optional openFDA API key to raise rate limits (works without a key) |
| `ENABLE_DEMO_SEED` | Safety flag (`"true"` only when seeding the isolated Alice demo profile) |

### Testing and verification

```sh
# 1. TypeScript typecheck (0 errors)
npm run typecheck

# 2. Automated Vitest suite (10 files / 51 tests; 46 unit tests run offline, 5 DB security tests require DATABASE_URL)
npm test

# 3. Production build check
npm run build
```

---

## MVP boundaries & transparency

- **Decision support, not medical diagnosis:** Kinavi surfaces official openFDA label excerpts and helps patients organize questions for their clinician. It does not diagnose symptoms, guarantee drug-interaction completeness, or instruct users to stop or alter prescriptions.
- **Guest vs. signed-in AI chat:** Signed-in patient sessions invoke the configured server-side Gemini provider; guest visitors see isolated demo conversations so provider keys remain protected.
- **Isolated demo data:** Demo profile seeding (`demo_alice_primary`, `isDemoData: true`) is strictly gated behind `ENABLE_DEMO_SEED=true` and never overwrites non-demo accounts.
