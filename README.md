# Kinwell

Mobile-first AI healthcare companion for elderly users powered by three collaborating AI agents — **Milo** (Receptionist), **Luna** (Scribe & Safety), and **Nori** (Nurse) — with private audio storage, official openFDA drug labeling references, and guest-mode family monitoring.

## Architecture

- **Framework:** Next.js App Router + TypeScript
- **Database:** Neon PostgreSQL + Drizzle ORM (25 relational tables + partial unique index enforcing a single active care plan per patient)
- **Authentication:** Better Auth (email/password, HTTP-only sessions, personal patient accounts only)
- **Validation & Shared Contracts:** Zod (`src/contracts/` + `docs/api-contract.md`)
- **AI Multi-Agent Engine:** Vercel AI SDK (`ai` + configurable OpenAI / Google / Anthropic providers) with streaming responses, structured extraction, and tool calling
- **Voice & Private Media:** Private Vercel Blob storage with owner-verified streaming playback proxy, configurable STT (OpenAI Whisper / Deepgram), and configurable TTS (OpenAI / ElevenLabs)
- **Drug Label References:** Official openFDA `drug/label.json` API with explicit uncertainty statements and non-guarantee safety disclaimers
- **Family Monitoring:** Account-less guest sessions via signed HTTP-only cookies, preview-safe invite links, multi-patient `/family` aggregation, section-level filtering, expiration, and instant revocation

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   - `DATABASE_URL` — Neon PostgreSQL connection string
   - `BETTER_AUTH_SECRET` & `FAMILY_SESSION_SECRET` — 32+ char random secrets
   - `BLOB_READ_WRITE_TOKEN` — Private Vercel Blob store token
   - `AI_PROVIDER` (`openai` | `google` | `anthropic`) and its matching API key
   - Optional `STT_PROVIDER`, `TTS_PROVIDER`, `OPENFDA_API_KEY`

3. **Run database migrations**
   ```bash
   npm run db:migrate
   ```

4. **Seed isolated demo data (Alice)**
   Demo data is strictly isolated (`demo_alice_primary`, `isDemoData: true`) and never overwrites non-demo accounts.
   ```bash
   ENABLE_DEMO_SEED=true npm run db:seed:demo
   ```

5. **Run tests & typecheck**
   ```bash
   npm run typecheck
   npm test
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

## API Documentation

See `docs/api-contract.md` and `src/contracts/` for all shared request/response schemas, streaming endpoints, polling intervals, and security boundaries.
