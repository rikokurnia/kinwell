import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { FamilyVisibleSection } from "@/contracts/family";
import { user } from "./auth";

export const familyShareLinks = pgTable(
  "family_share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    patientUserId: text("patient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    recipientName: text("recipient_name"),
    // Store SHA-256 hash of the invite token so DB leaks never compromise raw share links
    tokenHash: text("token_hash").notNull().unique(),
    visibleSections: jsonb("visible_sections")
      .$type<FamilyVisibleSection[]>()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    redeemedCount: integer("redeemed_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("family_share_links_patient_idx").on(table.patientUserId),
    index("family_share_links_token_hash_idx").on(table.tokenHash),
  ]
);

export const familyGuestSessions = pgTable(
  "family_guest_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionTokenHash: text("session_token_hash").notNull().unique(),
    guestName: text("guest_name"),
    userAgentHash: text("user_agent_hash"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("family_guest_sessions_hash_idx").on(table.sessionTokenHash)]
);

export const familyGuestMembers = pgTable(
  "family_guest_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guestSessionId: uuid("guest_session_id")
      .notNull()
      .references(() => familyGuestSessions.id, { onDelete: "cascade" }),
    shareLinkId: uuid("share_link_id")
      .notNull()
      .references(() => familyShareLinks.id, { onDelete: "cascade" }),
    patientUserId: text("patient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    guestDisplayName: text("guest_display_name"),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("family_guest_members_session_link_unique").on(
      table.guestSessionId,
      table.shareLinkId
    ),
    index("family_guest_members_session_idx").on(table.guestSessionId),
    index("family_guest_members_patient_idx").on(table.patientUserId),
  ]
);
