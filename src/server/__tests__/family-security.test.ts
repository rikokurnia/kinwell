import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, schema } from "@/db";
import {
  answerFamilySummaryQuestion,
  createPatientShareLink,
  FAMILY_COOKIE_NAME,
  getFamilyDashboardFromRequest,
  listPatientShareLinks,
  previewFamilyInvite,
  redeemFamilyInvite,
  revokePatientShareLink,
  signGuestSessionToken,
  verifySignedGuestSessionCookie,
} from "@/server/family-service";
import { createHealthMeasurement, createRoutineTask } from "@/server/nori-service";
import { createAppointment } from "@/server/milo-service";

describe("Family Sharing Security, Multi-Link Guest Dashboard & Revocation", () => {
  const testRunId = crypto.randomBytes(4).toString("hex");
  const patientAId = `test_family_a_${testRunId}`;
  const patientBId = `test_family_b_${testRunId}`;

  beforeAll(async () => {
    const db = getDb();
    await db.insert(schema.user).values([
      {
        id: patientAId,
        name: "Alice Test",
        email: `${patientAId}@test.kinwell.local`,
        emailVerified: true,
      },
      {
        id: patientBId,
        name: "Arthur Test",
        email: `${patientBId}@test.kinwell.local`,
        emailVerified: true,
      },
    ]);

    await db.insert(schema.patientProfiles).values([
      {
        userId: patientAId,
        fullName: "Alice Test",
        preferredName: "Alice",
        timezone: "America/New_York",
        onboardingCompleted: true,
        isDemoData: true,
      },
      {
        userId: patientBId,
        fullName: "Arthur Test",
        preferredName: "Arthur",
        timezone: "America/New_York",
        onboardingCompleted: true,
        isDemoData: true,
      },
    ]);

    // Seed private chat message & vitals for Patient A to verify chats are NEVER exposed
    const [conv] = await db
      .insert(schema.agentConversations)
      .values({
        userId: patientAId,
        agentId: "nori",
        title: "Private Nori Chat",
      })
      .returning();

    await db.insert(schema.agentMessages).values({
      conversationId: conv.id,
      userId: patientAId,
      agentId: "nori",
      role: "user",
      content: "SUPER_PRIVATE_PATIENT_CONFESSION_DO_NOT_LEAK",
      inputMode: "text",
    });

    await createHealthMeasurement(patientAId, {
      type: "sleep",
      numericValue: 465,
      source: "patient_reported",
    });
    await createRoutineTask(patientAId, {
      title: "Morning medicines",
      category: "medication",
      scheduledTime: "07:00",
      dataSource: "doctor_confirmed",
      confirmationStatus: "confirmed_by_patient",
      isRecurring: true,
    });
    await createAppointment(patientAId, {
      specialty: "Cardiology",
      doctorName: "Dr. Emily Carter",
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      durationMinutes: 30,
      autoGeneratePrep: false,
    });
  });

  afterAll(async () => {
    const db = getDb();
    await db.delete(schema.user).where(eq(schema.user.id, patientAId));
    await db.delete(schema.user).where(eq(schema.user.id, patientBId));
  });

  it("signs and verifies guest session cookies and rejects tampered cookies", () => {
    const signed = signGuestSessionToken("raw_session_abc123");
    expect(verifySignedGuestSessionCookie(signed)).toBe("raw_session_abc123");
    expect(verifySignedGuestSessionCookie(`${signed}tampered`)).toBeNull();
    expect(verifySignedGuestSessionCookie("invalid-format")).toBeNull();
  });

  it("prevents WhatsApp/browser GET link previews from consuming invites", async () => {
    const created = await createPatientShareLink(patientAId, {
      label: "Daniel WhatsApp Link",
      recipientName: "Daniel",
      visibleSections: ["overview", "vitals"],
      expiresInHours: 48,
    });

    expect(created.shareUrl).toBeDefined();
    const rawToken = decodeURIComponent(created.shareUrl!.split("/").pop()!);

    // Simulate 3 WhatsApp / crawler link previews
    const preview1 = await previewFamilyInvite(rawToken);
    const preview2 = await previewFamilyInvite(rawToken);
    expect(preview1.valid).toBe(true);
    expect(preview1.requiresRedemption).toBe(true);
    expect(preview1.patientDisplayName).toBe("Alice");
    expect(preview2.valid).toBe(true);

    // Confirm redeemedCount is STILL 0 after previews
    const links = await listPatientShareLinks(patientAId);
    const matched = links.find((l) => l.id === created.id);
    expect(matched?.redeemedCount).toBe(0);
  });

  it("redeems multiple links into one guest session, enforces section filtering, never leaks private chat, and supports immediate revocation", async () => {
    const linkA = await createPatientShareLink(patientAId, {
      label: "Daniel -> Alice (Overview & Vitals only)",
      recipientName: "Daniel",
      visibleSections: ["overview", "vitals"],
      expiresInHours: 24,
    });
    const linkB = await createPatientShareLink(patientBId, {
      label: "Daniel -> Arthur (Overview only)",
      recipientName: "Daniel",
      visibleSections: ["overview"],
      expiresInHours: 24,
    });

    const tokenA = decodeURIComponent(linkA.shareUrl!.split("/").pop()!);
    const tokenB = decodeURIComponent(linkB.shareUrl!.split("/").pop()!);

    // Redeem link A (first time -> issues HTTP-only Set-Cookie)
    const firstRedeem = await redeemFamilyInvite(
      new Request("http://localhost/api/family/redeem", { method: "POST" }),
      { token: tokenA, guestName: "Daniel" }
    );
    expect(firstRedeem.setCookieHeader).toContain(`${FAMILY_COOKIE_NAME}=`);
    expect(firstRedeem.setCookieHeader).toContain("HttpOnly");
    expect(firstRedeem.dashboard.patients).toHaveLength(1);

    // Extract cookie pair to reuse in subsequent browser requests
    const cookiePair = firstRedeem.setCookieHeader!.split(";")[0];

    // Redeem link B using the SAME guest browser cookie -> both patients appear on /family!
    const secondRedeem = await redeemFamilyInvite(
      new Request("http://localhost/api/family/redeem", {
        method: "POST",
        headers: { cookie: cookiePair },
      }),
      { token: tokenB }
    );
    expect(secondRedeem.dashboard.patients).toHaveLength(2);
    expect(
      secondRedeem.dashboard.patients.map((p) => p.patientDisplayName).sort()
    ).toEqual(["Alice", "Arthur"]);

    // Verify strict section filtering on Alice: vitals allowed, appointments/medications/visitSummaries/routine MUST be null!
    const aliceSummary = secondRedeem.dashboard.patients.find(
      (p) => p.patientDisplayName === "Alice"
    )!;
    expect(aliceSummary.vitals?.latestSleepFormatted).toBe("7h 45m");
    expect(aliceSummary.appointments).toBeNull();
    expect(aliceSummary.medications).toBeNull();
    expect(aliceSummary.visitSummaries).toBeNull();
    expect(aliceSummary.routine).toBeNull();

    // Verify private conversation content NEVER leaks anywhere in payload
    const serializedDashboard = JSON.stringify(secondRedeem.dashboard);
    expect(serializedDashboard).not.toContain(
      "SUPER_PRIVATE_PATIENT_CONFESSION_DO_NOT_LEAK"
    );
    expect(serializedDashboard).not.toContain("playbackUrl");

    // Verify read-only summary Q&A respects allowed vs unshared sections
    const sleepAnswer = await answerFamilySummaryQuestion(
      new Request("http://localhost/api/family/summary-qa", {
        method: "POST",
        headers: { cookie: cookiePair },
      }),
      aliceSummary.membershipId,
      "How did Alice sleep?"
    );
    expect(sleepAnswer.answer).toContain("7h 45m");

    const apptAnswer = await answerFamilySummaryQuestion(
      new Request("http://localhost/api/family/summary-qa", {
        method: "POST",
        headers: { cookie: cookiePair },
      }),
      aliceSummary.membershipId,
      "When is her next doctor appointment?"
    );
    expect(apptAnswer.answer).toContain("has not shared appointment details");

    // Patient A revokes Link A -> guest immediately loses access to Alice while retaining Arthur!
    await revokePatientShareLink(patientAId, linkA.id);

    const postRevokeDashboard = await getFamilyDashboardFromRequest(
      new Request("http://localhost/api/family/dashboard", {
        headers: { cookie: cookiePair },
      })
    );
    expect(postRevokeDashboard.patients).toHaveLength(1);
    expect(postRevokeDashboard.patients[0].patientDisplayName).toBe("Arthur");

    // Re-redeeming revoked link throws 403 Forbidden
    await expect(
      redeemFamilyInvite(
        new Request("http://localhost/api/family/redeem", {
          method: "POST",
          headers: { cookie: cookiePair },
        }),
        { token: tokenA }
      )
    ).rejects.toMatchObject({ status: 403 });
  });
});
