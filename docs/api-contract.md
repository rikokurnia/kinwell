# Kinwell Backend API Contract

> **Shared Source of Truth**
> All request/response Zod schemas and TypeScript types live in `src/contracts/`.
> Frontend consumers should import directly from `@/contracts`.

## Response Envelopes

### Success
```json
{
  "data": {},
  "meta": {
    "updatedAt": "2026-12-23T09:30:00.000Z",
    "pollingIntervalMs": 15000
  }
}
```

### Error
```json
{
  "error": {
    "code": "UNAUTHORIZED | FORBIDDEN | VALIDATION_ERROR | NOT_FOUND | CONFLICT | PROVIDER_UNAVAILABLE | INTERNAL_ERROR",
    "message": "Human-readable error summary",
    "details": {}
  }
}
```

## Authentication & Security Model

- **Personal Users (Patients):** Authenticated via Better Auth (`/api/auth/[...all]`). Uses HTTP-only session cookies. Only personal patient accounts exist — no separate family role is required.
- **Family Monitoring Guests:** Authenticated via a separate signed HTTP-only cookie (`kinwell_family_session`) issued only after an explicit `POST /api/family/redeem`.
  - Link previews (`GET /api/family/invites/[token]`) are read-only and **never** consume or redeem an invitation.
  - Family sessions can redeem multiple share links from different patients and view all approved patients on `/family`.
  - Family responses **never** expose private agent chat logs, raw consultation audio recordings, or unapproved sections.
- **Private Audio Storage:** All consultation and voice audio files are stored in a private Vercel Blob store and streamed only via `GET /api/voice/recordings/[id]/playback` after verifying ownership.

---

## 1. Authentication & Onboarding

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET/POST` | `/api/auth/[...all]` | Public | Better Auth | Sign up, sign in, sign out, session retrieval |
| `GET` | `/api/profile` | Patient | `FullProfileBundleSchema` | Fetch patient profile, medications, and allergies |
| `PATCH` | `/api/profile` | Patient | `UpsertPatientProfileSchema` | Update profile fields and health preferences |
| `POST` | `/api/profile/onboarding` | Patient | `CompleteOnboardingSchema` | Complete onboarding (profile + conditions + allergies + medications) |
| `GET` | `/api/profile/medications` | Patient | `MedicationSchema[]` | List patient medications |
| `POST` | `/api/profile/medications` | Patient | `CreateMedicationSchema` | Add a medication |
| `PATCH` | `/api/profile/medications/[id]` | Patient | `UpdateMedicationSchema` | Update medication dosage/status/confirmation |
| `DELETE` | `/api/profile/medications/[id]` | Patient | `{ deleted: true }` | Remove medication |
| `GET` | `/api/profile/allergies` | Patient | `AllergySchema[]` | List patient allergies |
| `POST` | `/api/profile/allergies` | Patient | `CreateAllergySchema` | Add an allergy |
| `PATCH` | `/api/profile/allergies/[id]` | Patient | `UpdateAllergySchema` | Update allergy |
| `DELETE` | `/api/profile/allergies/[id]` | Patient | `{ deleted: true }` | Remove allergy |

---

## 2. Overview & Polling Sync

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/overview` | Patient | `DashboardOverviewSchema` | Unified Overview & Messages screen payload |
| `GET` | `/api/overview/sync` | Patient | `SyncStatusSchema` | Lightweight polling endpoint (`pollingIntervalMs: 15000`) |
| `GET` | `/api/memory` | Patient | `SharedMemoryEntrySchema[]` | View structured cross-agent shared memory with sources |

---

## 3. Multi-Agent Chat & Streaming (Milo, Luna, Nori)

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/agents/threads` | Patient | `AgentThreadSummarySchema[]` | Summary list of Milo, Luna, Nori threads for Messages tab |
| `GET` | `/api/agents/[agentId]/messages` | Patient | `AgentMessageSchema[]` | Conversation history (`agentId` = `milo` \| `luna` \| `nori`) |
| `POST` | `/api/agents/[agentId]/messages` | Patient | `SendAgentMessageSchema` | Send message to agent; supports Vercel AI SDK streaming (`stream: true`) or JSON structured response (`stream: false`) |

### Streaming Protocol
When `stream: true` (default) and an AI provider key is configured, `POST /api/agents/[agentId]/messages` returns a Vercel AI SDK text/UI stream (`Content-Type: text/event-stream` or `text/plain; charset=utf-8` with `X-Conversation-Id` header). When `stream: false`, it returns `{ data: { conversationId, userMessage, assistantMessage, toolResults } }`.

---

## 4. Milo — Receptionist Agent

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/milo/dashboard` | Patient | `MiloDashboardSchema` | Next appointment, checklist progress, upcoming/past visits, Nori-informed questions |
| `GET` | `/api/milo/appointments` | Patient | `AppointmentSchema[]` | List all appointments with prep tasks & doctor questions |
| `POST` | `/api/milo/appointments` | Patient | `CreateAppointmentSchema` | Create appointment; optionally auto-generates checklist & Nori-informed doctor questions |
| `GET` | `/api/milo/appointments/[id]` | Patient | `AppointmentSchema` | Single appointment with full prep checklist and questions |
| `PATCH` | `/api/milo/appointments/[id]` | Patient | `UpdateAppointmentSchema` | Update or reschedule/cancel appointment |
| `DELETE` | `/api/milo/appointments/[id]` | Patient | `{ deleted: true }` | Delete appointment |
| `POST` | `/api/milo/appointments/[id]/tasks` | Patient | `CreatePrepTaskSchema` | Add preparation checklist task |
| `PATCH` | `/api/milo/appointments/[id]/tasks/[taskId]` | Patient | `UpdatePrepTaskSchema` | Toggle or edit preparation checklist item |
| `DELETE` | `/api/milo/appointments/[id]/tasks/[taskId]` | Patient | `{ deleted: true }` | Remove checklist item |
| `POST` | `/api/milo/appointments/[id]/questions` | Patient | `CreateDoctorQuestionSchema` | Add question for doctor |
| `PATCH` | `/api/milo/appointments/[id]/questions/[questionId]` | Patient | `UpdateDoctorQuestionSchema` | Mark question asked, confirm AI suggestion, or record doctor's answer |
| `DELETE` | `/api/milo/appointments/[id]/questions/[questionId]` | Patient | `{ deleted: true }` | Delete doctor question |
| `POST` | `/api/milo/appointments/[id]/generate-prep` | Patient | `{ tasks, questions }` | Generate checklist & doctor questions using shared Nori observations and medical history |

---

## 5. Luna — Scribe & Safety Agent

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/luna/dashboard` | Patient | `LunaDashboardSchema` | Active consultation, active care plan, historical sessions, review checklist progress |
| `GET` | `/api/luna/consultations` | Patient | `ConsultationSchema[]` | List all consultation sessions (preserves history) |
| `POST` | `/api/luna/consultations` | Patient | `CreateConsultationSchema` | Create consultation session (`recording`, `processing`, `active`, `archived`) |
| `GET` | `/api/luna/consultations/[id]` | Patient | `ConsultationSchema` | Full consultation with timestamped transcript, highlights, action items & medication reviews |
| `PATCH` | `/api/luna/consultations/[id]` | Patient | `UpdateConsultationSchema` | Update session title, duration, status, or summary |
| `POST` | `/api/luna/consultations/[id]/process` | Patient | `ProcessConsultationSchema` | Transcribe audio (if attached), extract summary/highlights/action items/medications, query openFDA labels, and flag potential concerns with uncertainty |
| `PATCH` | `/api/luna/medication-reviews/[reviewId]` | Patient | `UpdateMedicationReviewSchema` | Update medication review checklist or confirmation status |
| `GET` | `/api/luna/care-plans` | Patient | `CarePlanSchema[]` | List active and archived care plans |
| `POST` | `/api/luna/care-plans/activate` | Patient | `ActivateCarePlanSchema` | Atomically archive previous active care plan, activate new care plan (only 1 active per patient), and forward confirmed follow-up tasks to Nori |

### openFDA Safety Policy
- Every medication review includes an explicit `safetyDisclaimer` and `uncertaintyStatement`.
- openFDA is strictly used to retrieve official drug labeling excerpts (`warnings`, `drug_interactions`, `adverse_reactions`, `dosage_and_administration`) with direct source URLs.
- Kinwell never claims a medication is guaranteed safe and never treats openFDA as a complete drug interaction checker.

---

## 6. Nori — Nurse Agent

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/nori/dashboard` | Patient | `NoriDashboardSchema` | Today's routine, check-ins, and 7-day charts (`?range=7d\|14d\|30d`) |
| `GET` | `/api/nori/check-ins` | Patient | `DailyCheckInSchema[]` | List daily check-ins |
| `POST` | `/api/nori/check-ins` | Patient | `CreateDailyCheckInSchema` | Log voice/text daily check-in + optional vitals; automatically shares recurring/notable symptoms to shared memory for Milo |
| `GET` | `/api/nori/measurements` | Patient | `HealthMeasurementSchema[]` | List health measurements (`?type=...&range=7d\|14d\|30d`) |
| `POST` | `/api/nori/measurements` | Patient | `CreateHealthMeasurementSchema` | Log blood pressure, heart rate, sleep, steps, weight, or glucose |
| `GET` | `/api/nori/charts` | Patient | `HealthChartsResponseSchema` | Aggregated daily/historical chart series (`?range=7d\|14d\|30d`) |
| `GET` | `/api/nori/tasks` | Patient | `RoutineTaskSchema[]` | List routine tasks (`?date=YYYY-MM-DD`) |
| `POST` | `/api/nori/tasks` | Patient | `CreateRoutineTaskSchema` | Add routine or medication reminder task |
| `PATCH` | `/api/nori/tasks/[id]` | Patient | `UpdateRoutineTaskSchema` | Toggle completion or edit routine task |
| `DELETE` | `/api/nori/tasks/[id]` | Patient | `{ deleted: true }` | Delete routine task |

---

## 7. Voice & Private Storage

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/voice/upload` | Patient | `AudioRecordingSchema` | Multipart audio upload stored privately in Vercel Blob |
| `GET` | `/api/voice/recordings/[id]/playback` | Patient (Owner Only) | `audio/*` stream | Authorized streaming proxy for private Vercel Blob audio |
| `POST` | `/api/voice/transcribe` | Patient | `TranscribeAudioResponseSchema` | Speech-to-text transcription with timestamps (from `audioRecordingId` or multipart audio) |
| `POST` | `/api/voice/synthesize` | Patient | `audio/mpeg` | Text-to-speech synthesis per agent voice |

---

## 8. Family Sharing (Guest Mode — No Family Accounts)

| Method | Endpoint | Auth | Schema | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/family/links` | Patient | `FamilyShareLinkSchema[]` | List share links created by patient |
| `POST` | `/api/family/links` | Patient | `CreateFamilyShareLinkSchema` | Create expiring share link with selected visible sections |
| `POST` | `/api/family/links/[id]/revoke` | Patient | `FamilyShareLinkSchema` | Immediately revoke a share link and end guest access |
| `GET` | `/api/family/invites/[token]` | Public | `FamilyInvitePreviewSchema` | Safe metadata preview for WhatsApp/browsers — **does NOT consume invite** |
| `POST` | `/api/family/redeem` | Public / Guest | `FamilyDashboardResponseSchema` | Explicitly redeem invite token into HTTP-only `kinwell_family_session` cookie (supports multiple patients in one guest session) |
| `GET` | `/api/family/dashboard` | Guest Cookie | `FamilyDashboardResponseSchema` | Auto-refreshable read-only summaries for all redeemed active patients (`pollingIntervalMs: 30000`) |
| `POST` | `/api/family/summary-qa` | Guest Cookie | `{ answer, sources }` | Read-only Q&A strictly grounded in approved shared summary fields (never exposes private chat or raw audio) |
| `POST` | `/api/family/session/logout` | Guest Cookie | `{ cleared: true }` | Clear guest family browser cookie |
