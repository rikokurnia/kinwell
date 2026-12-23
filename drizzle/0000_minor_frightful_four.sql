CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "allergies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"allergen" text NOT NULL,
	"reaction" text,
	"severity" text DEFAULT 'unknown' NOT NULL,
	"source" text DEFAULT 'patient_reported' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"generic_name" text,
	"dosage" text,
	"frequency" text,
	"schedule_times" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"purpose" text,
	"prescribing_doctor" text,
	"status" text DEFAULT 'active' NOT NULL,
	"source" text DEFAULT 'patient_reported' NOT NULL,
	"confirmed_by_clinician" boolean DEFAULT false NOT NULL,
	"consultation_id" uuid,
	"started_at" date,
	"ended_at" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patient_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"preferred_name" text NOT NULL,
	"date_of_birth" date,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"existing_conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"health_preferences" jsonb DEFAULT '{"preferredCheckInTime":"08:00","eveningCheckInTime":"19:00","voiceSpeed":0.95,"reminderChannel":"both","preferredLanguage":"en","largeTextPreferred":true}'::jsonb NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"is_demo_data" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patient_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "agent_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"title" text NOT NULL,
	"last_message_preview" text,
	"last_message_at" timestamp with time zone,
	"unread_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"input_mode" text DEFAULT 'text' NOT NULL,
	"audio_recording_id" uuid,
	"structured_payload" jsonb,
	"tool_calls" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"source_agent_id" text NOT NULL,
	"target_agent_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"data_source" text NOT NULL,
	"confirmation_status" text DEFAULT 'unconfirmed' NOT NULL,
	"source_record_type" text,
	"source_record_id" text,
	"severity" text DEFAULT 'low' NOT NULL,
	"metadata" jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointment_prep_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source" text DEFAULT 'ai_suggestion' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"specialty" text NOT NULL,
	"doctor_name" text NOT NULL,
	"clinic_name" text,
	"location" text,
	"scheduled_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"status" text DEFAULT 'upcoming' NOT NULL,
	"reminder_at" timestamp with time zone,
	"notes" text,
	"consultation_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doctor_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"question" text NOT NULL,
	"rationale" text,
	"source_agent_id" text,
	"source_memory_id" uuid,
	"data_source" text DEFAULT 'patient_reported' NOT NULL,
	"confirmation_status" text DEFAULT 'confirmed_by_patient' NOT NULL,
	"asked" boolean DEFAULT false NOT NULL,
	"answer_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audio_recordings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"purpose" text NOT NULL,
	"blob_pathname" text NOT NULL,
	"blob_url" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"duration_seconds" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "care_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"consultation_id" uuid,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"instructions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"confirmed_by_patient" boolean DEFAULT false NOT NULL,
	"activated_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consultation_transcript_segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consultation_id" uuid NOT NULL,
	"speaker" text DEFAULT 'Speaker' NOT NULL,
	"start_seconds" real NOT NULL,
	"end_seconds" real NOT NULL,
	"text" text NOT NULL,
	"confidence" real,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consultations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"appointment_id" uuid,
	"title" text NOT NULL,
	"doctor_name" text,
	"specialty" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'recording' NOT NULL,
	"audio_recording_id" uuid,
	"summary" text,
	"highlights" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"action_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medication_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consultation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"extracted_medication_name" text NOT NULL,
	"extracted_dosage" text,
	"extracted_frequency" text,
	"change_type" text DEFAULT 'new' NOT NULL,
	"matched_existing_medication_id" uuid,
	"potential_concerns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"checklist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"safety_disclaimer" text NOT NULL,
	"uncertainty_statement" text NOT NULL,
	"review_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "openfda_references" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_review_id" uuid NOT NULL,
	"query_term" text NOT NULL,
	"brand_name" text,
	"generic_name" text,
	"manufacturer_name" text,
	"set_id" text,
	"effective_time" text,
	"warnings_excerpt" text,
	"drug_interactions_excerpt" text,
	"adverse_reactions_excerpt" text,
	"dosage_excerpt" text,
	"source_url" text NOT NULL,
	"retrieved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"check_in_date" date NOT NULL,
	"slot" text DEFAULT 'morning' NOT NULL,
	"input_mode" text DEFAULT 'text' NOT NULL,
	"mood" text,
	"energy_level" integer,
	"symptoms" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"notes" text,
	"audio_recording_id" uuid,
	"shared_with_milo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "health_measurements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"check_in_id" uuid,
	"measured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"type" text NOT NULL,
	"systolic" integer,
	"diastolic" integer,
	"numeric_value" real,
	"unit" text NOT NULL,
	"source" text DEFAULT 'patient_reported' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routine_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"care_plan_id" uuid,
	"medication_id" uuid,
	"title" text NOT NULL,
	"category" text DEFAULT 'follow_up' NOT NULL,
	"scheduled_date" date NOT NULL,
	"scheduled_time" text DEFAULT '08:00' NOT NULL,
	"scheduled_label" text DEFAULT '8 AM' NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"data_source" text DEFAULT 'patient_reported' NOT NULL,
	"confirmation_status" text DEFAULT 'confirmed_by_patient' NOT NULL,
	"is_recurring" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "family_guest_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guest_session_id" uuid NOT NULL,
	"share_link_id" uuid NOT NULL,
	"patient_user_id" text NOT NULL,
	"guest_display_name" text,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "family_guest_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_token_hash" text NOT NULL,
	"guest_name" text,
	"user_agent_hash" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_guest_sessions_session_token_hash_unique" UNIQUE("session_token_hash")
);
--> statement-breakpoint
CREATE TABLE "family_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"patient_user_id" text NOT NULL,
	"label" text NOT NULL,
	"recipient_name" text,
	"token_hash" text NOT NULL,
	"visible_sections" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"redeemed_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_share_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allergies" ADD CONSTRAINT "allergies_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_profiles" ADD CONSTRAINT "patient_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_conversations" ADD CONSTRAINT "agent_conversations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_conversation_id_agent_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."agent_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_memories" ADD CONSTRAINT "shared_memories_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_prep_tasks" ADD CONSTRAINT "appointment_prep_tasks_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_prep_tasks" ADD CONSTRAINT "appointment_prep_tasks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_questions" ADD CONSTRAINT "doctor_questions_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_questions" ADD CONSTRAINT "doctor_questions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_questions" ADD CONSTRAINT "doctor_questions_source_memory_id_shared_memories_id_fk" FOREIGN KEY ("source_memory_id") REFERENCES "public"."shared_memories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audio_recordings" ADD CONSTRAINT "audio_recordings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_consultation_id_consultations_id_fk" FOREIGN KEY ("consultation_id") REFERENCES "public"."consultations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultation_transcript_segments" ADD CONSTRAINT "consultation_transcript_segments_consultation_id_consultations_id_fk" FOREIGN KEY ("consultation_id") REFERENCES "public"."consultations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_audio_recording_id_audio_recordings_id_fk" FOREIGN KEY ("audio_recording_id") REFERENCES "public"."audio_recordings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_reviews" ADD CONSTRAINT "medication_reviews_consultation_id_consultations_id_fk" FOREIGN KEY ("consultation_id") REFERENCES "public"."consultations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_reviews" ADD CONSTRAINT "medication_reviews_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_reviews" ADD CONSTRAINT "medication_reviews_matched_existing_medication_id_medications_id_fk" FOREIGN KEY ("matched_existing_medication_id") REFERENCES "public"."medications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "openfda_references" ADD CONSTRAINT "openfda_references_medication_review_id_medication_reviews_id_fk" FOREIGN KEY ("medication_review_id") REFERENCES "public"."medication_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_check_ins" ADD CONSTRAINT "daily_check_ins_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_check_ins" ADD CONSTRAINT "daily_check_ins_audio_recording_id_audio_recordings_id_fk" FOREIGN KEY ("audio_recording_id") REFERENCES "public"."audio_recordings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_check_in_id_daily_check_ins_id_fk" FOREIGN KEY ("check_in_id") REFERENCES "public"."daily_check_ins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_care_plan_id_care_plans_id_fk" FOREIGN KEY ("care_plan_id") REFERENCES "public"."care_plans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routine_tasks" ADD CONSTRAINT "routine_tasks_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_guest_members" ADD CONSTRAINT "family_guest_members_guest_session_id_family_guest_sessions_id_fk" FOREIGN KEY ("guest_session_id") REFERENCES "public"."family_guest_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_guest_members" ADD CONSTRAINT "family_guest_members_share_link_id_family_share_links_id_fk" FOREIGN KEY ("share_link_id") REFERENCES "public"."family_share_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_guest_members" ADD CONSTRAINT "family_guest_members_patient_user_id_user_id_fk" FOREIGN KEY ("patient_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_share_links" ADD CONSTRAINT "family_share_links_patient_user_id_user_id_fk" FOREIGN KEY ("patient_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allergies_user_idx" ON "allergies" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "medications_user_status_idx" ON "medications" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "patient_profiles_user_idx" ON "patient_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "agent_conversations_user_agent_idx" ON "agent_conversations" USING btree ("user_id","agent_id");--> statement-breakpoint
CREATE INDEX "agent_messages_conversation_created_idx" ON "agent_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_messages_user_agent_idx" ON "agent_messages" USING btree ("user_id","agent_id");--> statement-breakpoint
CREATE INDEX "shared_memories_user_active_idx" ON "shared_memories" USING btree ("user_id","is_active");--> statement-breakpoint
CREATE INDEX "shared_memories_user_category_idx" ON "shared_memories" USING btree ("user_id","category");--> statement-breakpoint
CREATE INDEX "appointment_prep_tasks_appt_idx" ON "appointment_prep_tasks" USING btree ("appointment_id","sort_order");--> statement-breakpoint
CREATE INDEX "appointments_user_scheduled_idx" ON "appointments" USING btree ("user_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "appointments_user_status_idx" ON "appointments" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "doctor_questions_appt_idx" ON "doctor_questions" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "doctor_questions_user_idx" ON "doctor_questions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audio_recordings_user_idx" ON "audio_recordings" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "care_plans_user_status_idx" ON "care_plans" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "care_plans_one_active_per_user_idx" ON "care_plans" USING btree ("user_id") WHERE "care_plans"."status" = 'active';--> statement-breakpoint
CREATE INDEX "transcript_segments_consultation_idx" ON "consultation_transcript_segments" USING btree ("consultation_id","sort_order");--> statement-breakpoint
CREATE INDEX "consultations_user_recorded_idx" ON "consultations" USING btree ("user_id","recorded_at");--> statement-breakpoint
CREATE INDEX "consultations_user_status_idx" ON "consultations" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "medication_reviews_consultation_idx" ON "medication_reviews" USING btree ("consultation_id");--> statement-breakpoint
CREATE INDEX "medication_reviews_user_idx" ON "medication_reviews" USING btree ("user_id","review_status");--> statement-breakpoint
CREATE INDEX "openfda_references_review_idx" ON "openfda_references" USING btree ("medication_review_id");--> statement-breakpoint
CREATE INDEX "daily_check_ins_user_date_idx" ON "daily_check_ins" USING btree ("user_id","check_in_date");--> statement-breakpoint
CREATE INDEX "health_measurements_user_type_time_idx" ON "health_measurements" USING btree ("user_id","type","measured_at");--> statement-breakpoint
CREATE INDEX "routine_tasks_user_date_idx" ON "routine_tasks" USING btree ("user_id","scheduled_date");--> statement-breakpoint
CREATE INDEX "routine_tasks_care_plan_idx" ON "routine_tasks" USING btree ("care_plan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "family_guest_members_session_link_unique" ON "family_guest_members" USING btree ("guest_session_id","share_link_id");--> statement-breakpoint
CREATE INDEX "family_guest_members_session_idx" ON "family_guest_members" USING btree ("guest_session_id");--> statement-breakpoint
CREATE INDEX "family_guest_members_patient_idx" ON "family_guest_members" USING btree ("patient_user_id");--> statement-breakpoint
CREATE INDEX "family_guest_sessions_hash_idx" ON "family_guest_sessions" USING btree ("session_token_hash");--> statement-breakpoint
CREATE INDEX "family_share_links_patient_idx" ON "family_share_links" USING btree ("patient_user_id");--> statement-breakpoint
CREATE INDEX "family_share_links_token_hash_idx" ON "family_share_links" USING btree ("token_hash");