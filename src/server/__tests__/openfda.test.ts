import { describe, expect, it } from "vitest";
import {
  compareMedicationAgainstProfile,
  lookupOpenFdaDrugLabel,
  OPENFDA_SAFETY_DISCLAIMER,
} from "@/server/openfda";

describe("openFDA Drug Labeling & Safety Boundary", () => {
  it("parses official openFDA response with source URL and uncertainty", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              set_id: "abc-123-setid",
              effective_time: "20250115",
              openfda: {
                brand_name: ["Prinivil"],
                generic_name: ["LISINOPRIL"],
                manufacturer_name: ["Test Pharma"],
              },
              warnings: ["Symptomatic hypotension and dizziness may occur."],
              drug_interactions: [
                "Co-administration with ibuprofen or NSAIDs may reduce antihypertensive effect.",
              ],
              adverse_reactions: ["Dizziness, headache, and persistent dry cough."],
              dosage_and_administration: ["Initial dose 10 mg once daily."],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const result = await lookupOpenFdaDrugLabel("Lisinopril", mockFetch);
    expect(result.found).toBe(true);
    expect(result.genericName).toBe("LISINOPRIL");
    expect(result.sourceUrl).toContain("setid=abc-123-setid");
    expect(result.warningsExcerpt).toContain("dizziness");
    expect(OPENFDA_SAFETY_DISCLAIMER.toLowerCase()).toContain(
      "not a complete drug interaction checker"
    );
    expect(OPENFDA_SAFETY_DISCLAIMER.toLowerCase()).not.toContain(
      "guaranteed safe"
    );
  });

  it("handles openFDA 404 gracefully without fabricating label content", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), {
        status: 404,
      });

    const result = await lookupOpenFdaDrugLabel("UnknownCompoundXYZ", mockFetch);
    expect(result.found).toBe(false);
    expect(result.warningsExcerpt).toBeNull();
    expect(result.uncertaintyNote).toContain("No matching official FDA label");
  });

  it("flags dose change, drug interaction text overlap, allergy overlap, and recent Nori symptoms", () => {
    const comparison = compareMedicationAgainstProfile({
      extractedName: "Lisinopril",
      extractedDosage: "20 mg",
      existingMedications: [
        {
          id: "med-1",
          name: "Lisinopril",
          genericName: "lisinopril",
          dosage: "10 mg",
          status: "active",
        },
        {
          id: "med-2",
          name: "Ibuprofen",
          genericName: "ibuprofen",
          dosage: "200 mg",
          status: "active",
        },
      ],
      allergies: [{ allergen: "Penicillin", severity: "moderate", reaction: "rash" }],
      recentSymptoms: ["Dizziness"],
      openFda: {
        queryTerm: "Lisinopril",
        found: true,
        brandName: "Prinivil",
        genericName: "LISINOPRIL",
        manufacturerName: null,
        setId: "abc-123",
        effectiveTime: "20250115",
        warningsExcerpt: "May cause dizziness and hypotension.",
        drugInteractionsExcerpt: "Avoid combining with ibuprofen without clinical review.",
        adverseReactionsExcerpt: "Dizziness reported.",
        dosageExcerpt: "10 mg once daily.",
        sourceUrl: "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=abc-123",
        uncertaintyNote: "Confirm with pharmacist.",
      },
    });

    expect(comparison.changeType).toBe("dose_changed");
    expect(comparison.matchedExistingMedicationId).toBe("med-1");
    expect(comparison.concerns.some((c) => c.title.includes("dosage change"))).toBe(true);
    expect(comparison.concerns.some((c) => c.title.includes("Ibuprofen"))).toBe(true);
    expect(comparison.concerns.some((c) => c.title.includes("Dizziness"))).toBe(true);
    for (const concern of comparison.concerns) {
      expect(concern.uncertaintyNote.length).toBeGreaterThan(10);
    }
  });
});
