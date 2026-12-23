import type { MedicationConcern } from "@/contracts/luna";
import { getOpenFdaConfig } from "./env";

export const OPENFDA_SAFETY_DISCLAIMER =
  "This medication review references official FDA drug labeling from openFDA for informational support only. openFDA is not a complete drug interaction checker, does not cover all patient-specific risks, and cannot guarantee that any medication is safe. Always confirm prescriptions, doses, and potential interactions with your doctor or pharmacist.";

export const OPENFDA_UNCERTAINTY_STATEMENT =
  "Label excerpts may be incomplete, specific to a particular formulation, or lack clinical context for your full medical history. Treat flagged items as discussion prompts for your prescribing clinician or pharmacist.";

export interface OpenFdaLabelLookupResult {
  queryTerm: string;
  found: boolean;
  brandName: string | null;
  genericName: string | null;
  manufacturerName: string | null;
  setId: string | null;
  effectiveTime: string | null;
  warningsExcerpt: string | null;
  drugInteractionsExcerpt: string | null;
  adverseReactionsExcerpt: string | null;
  dosageExcerpt: string | null;
  sourceUrl: string;
  uncertaintyNote: string;
}

function truncateExcerpt(value: unknown, maxLen = 500): string | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const combined = value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
  if (!combined) return null;
  return combined.length > maxLen ? `${combined.slice(0, maxLen - 1)}…` : combined;
}

function sanitizeDrugQuery(drugName: string): string {
  return drugName
    .replace(/["\\()[\]{}:*?!^~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDailyMedSourceUrl(setId: string | null, queryTerm: string): string {
  if (setId) {
    return `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(setId)}`;
  }
  return `https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${encodeURIComponent(queryTerm)}`;
}

/**
 * Queries official openFDA drug labeling API (`drug/label.json`).
 * Never fabricates clinical data when openFDA returns no match or is unreachable.
 */
export async function lookupOpenFdaDrugLabel(
  drugName: string,
  fetchImpl: typeof fetch = fetch
): Promise<OpenFdaLabelLookupResult> {
  const cleaned = sanitizeDrugQuery(drugName);
  const { baseUrl, apiKey } = getOpenFdaConfig();

  if (!cleaned) {
    return {
      queryTerm: drugName,
      found: false,
      brandName: null,
      genericName: null,
      manufacturerName: null,
      setId: null,
      effectiveTime: null,
      warningsExcerpt: null,
      drugInteractionsExcerpt: null,
      adverseReactionsExcerpt: null,
      dosageExcerpt: null,
      sourceUrl: buildDailyMedSourceUrl(null, drugName),
      uncertaintyNote:
        "No valid medication name was available to query official openFDA drug labeling.",
    };
  }

  const searchQuery = `openfda.generic_name:"${cleaned}"+openfda.brand_name:"${cleaned}"`;
  const url = new URL(baseUrl);
  url.searchParams.set("search", searchQuery);
  url.searchParams.set("limit", "1");
  if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  try {
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        queryTerm: cleaned,
        found: false,
        brandName: null,
        genericName: null,
        manufacturerName: null,
        setId: null,
        effectiveTime: null,
        warningsExcerpt: null,
        drugInteractionsExcerpt: null,
        adverseReactionsExcerpt: null,
        dosageExcerpt: null,
        sourceUrl: buildDailyMedSourceUrl(null, cleaned),
        uncertaintyNote:
          response.status === 404
            ? `No matching official FDA label was found in openFDA for "${cleaned}". Verify the exact drug spelling and label with a pharmacist.`
            : `openFDA returned HTTP ${response.status} while checking "${cleaned}". Official labeling could not be retrieved automatically.`,
      };
    }

    const json = (await response.json()) as {
      results?: Array<{
        set_id?: string;
        effective_time?: string;
        openfda?: {
          brand_name?: string[];
          generic_name?: string[];
          manufacturer_name?: string[];
        };
        warnings?: string[];
        warnings_and_cautions?: string[];
        boxed_warning?: string[];
        drug_interactions?: string[];
        adverse_reactions?: string[];
        dosage_and_administration?: string[];
      }>;
    };

    const first = json.results?.[0];
    if (!first) {
      return {
        queryTerm: cleaned,
        found: false,
        brandName: null,
        genericName: null,
        manufacturerName: null,
        setId: null,
        effectiveTime: null,
        warningsExcerpt: null,
        drugInteractionsExcerpt: null,
        adverseReactionsExcerpt: null,
        dosageExcerpt: null,
        sourceUrl: buildDailyMedSourceUrl(null, cleaned),
        uncertaintyNote: `No official openFDA label entry matched "${cleaned}". Confirm details with a pharmacist.`,
      };
    }

    const setId = first.set_id ?? null;
    const brandName = first.openfda?.brand_name?.[0] ?? null;
    const genericName = first.openfda?.generic_name?.[0] ?? null;
    const manufacturerName = first.openfda?.manufacturer_name?.[0] ?? null;

    return {
      queryTerm: cleaned,
      found: true,
      brandName,
      genericName,
      manufacturerName,
      setId,
      effectiveTime: first.effective_time ?? null,
      warningsExcerpt: truncateExcerpt(
        first.boxed_warning ?? first.warnings_and_cautions ?? first.warnings
      ),
      drugInteractionsExcerpt: truncateExcerpt(first.drug_interactions),
      adverseReactionsExcerpt: truncateExcerpt(first.adverse_reactions),
      dosageExcerpt: truncateExcerpt(first.dosage_and_administration),
      sourceUrl: buildDailyMedSourceUrl(setId, genericName ?? brandName ?? cleaned),
      uncertaintyNote: OPENFDA_UNCERTAINTY_STATEMENT,
    };
  } catch {
    return {
      queryTerm: cleaned,
      found: false,
      brandName: null,
      genericName: null,
      manufacturerName: null,
      setId: null,
      effectiveTime: null,
      warningsExcerpt: null,
      drugInteractionsExcerpt: null,
      adverseReactionsExcerpt: null,
      dosageExcerpt: null,
      sourceUrl: buildDailyMedSourceUrl(null, cleaned),
      uncertaintyNote: `Unable to reach openFDA for "${cleaned}" at this time. Official labeling was not verified automatically.`,
    };
  }
}

export function compareMedicationAgainstProfile(params: {
  extractedName: string;
  extractedDosage: string | null;
  existingMedications: Array<{
    id: string;
    name: string;
    genericName: string | null;
    dosage: string | null;
    status: string;
  }>;
  allergies: Array<{ allergen: string; severity: string; reaction: string | null }>;
  recentSymptoms: string[];
  openFda: OpenFdaLabelLookupResult;
}): {
  changeType:
    | "new"
    | "unchanged"
    | "dose_changed"
    | "discontinued"
    | "potential_duplicate";
  matchedExistingMedicationId: string | null;
  concerns: MedicationConcern[];
} {
  const targetLower = params.extractedName.toLowerCase().trim();
  const genericLower = params.openFda.genericName?.toLowerCase().trim() ?? null;

  const matched = params.existingMedications.find((med) => {
    const medName = med.name.toLowerCase();
    const medGen = med.genericName?.toLowerCase() ?? "";
    return (
      medName === targetLower ||
      medName.includes(targetLower) ||
      targetLower.includes(medName) ||
      (genericLower !== null &&
        (medGen.includes(genericLower) || medName.includes(genericLower)))
    );
  });

  let changeType:
    | "new"
    | "unchanged"
    | "dose_changed"
    | "discontinued"
    | "potential_duplicate" = "new";

  if (matched) {
    const existingDose = (matched.dosage ?? "").toLowerCase().replace(/\s+/g, "");
    const nextDose = (params.extractedDosage ?? "").toLowerCase().replace(/\s+/g, "");
    if (nextDose && existingDose && nextDose !== existingDose) {
      changeType = "dose_changed";
    } else {
      changeType = "unchanged";
    }
  }

  const concerns: MedicationConcern[] = [];

  if (changeType === "dose_changed" && matched) {
    concerns.push({
      title: `Possible dosage change from ${matched.dosage ?? "previous dose"} to ${params.extractedDosage}`,
      severity: "review_with_clinician",
      explanation: `This visit mentions ${params.extractedName} ${params.extractedDosage ?? ""}, which differs from your recorded medication (${matched.name} ${matched.dosage ?? ""}).`,
      uncertaintyNote:
        "Transcript extraction may miss verbal clarifications. Please verify the exact written prescription with your pharmacist.",
      sourceUrl: params.openFda.sourceUrl,
      sourceLabel: "openFDA / DailyMed official label",
    });
  }

  // Check against documented patient allergies (keyword overlap — flagged with uncertainty)
  for (const allergy of params.allergies) {
    const allergenLower = allergy.allergen.toLowerCase().trim();
    if (
      allergenLower &&
      (targetLower.includes(allergenLower) ||
        (genericLower?.includes(allergenLower) ?? false) ||
        (params.openFda.warningsExcerpt?.toLowerCase().includes(allergenLower) ?? false))
    ) {
      concerns.push({
        title: `Possible allergy overlap with documented allergy (${allergy.allergen})`,
        severity: "review_with_clinician",
        explanation: `Your profile lists an allergy to ${allergy.allergen} (${allergy.severity}). The drug name or FDA label text references this term.`,
        uncertaintyNote:
          "Automated text matching cannot determine true cross-reactivity. Confirm with your prescribing doctor or pharmacist before taking.",
        sourceUrl: params.openFda.sourceUrl,
        sourceLabel: "openFDA Warnings Excerpt",
      });
    }
  }

  // Check if FDA drug_interactions text mentions any existing medication
  const interactionsText =
    params.openFda.drugInteractionsExcerpt?.toLowerCase() ?? "";
  if (interactionsText) {
    for (const existing of params.existingMedications) {
      if (matched && existing.id === matched.id) continue;
      const token = existing.genericName?.toLowerCase() || existing.name.toLowerCase();
      if (token.length >= 4 && interactionsText.includes(token)) {
        concerns.push({
          title: `Official label mentions "${existing.name}" in Drug Interactions`,
          severity: "review_with_clinician",
          explanation: `The openFDA Drug Interactions section for ${params.extractedName} references "${existing.name}", which is on your active medication list.`,
          uncertaintyNote:
            "openFDA is not a complete interaction checker and does not assess clinical severity for your specific dose. Ask your pharmacist to review.",
          sourceUrl: params.openFda.sourceUrl,
          sourceLabel: "openFDA Drug Interactions",
        });
      }
    }
  }

  // Check if recent symptoms (e.g., dizziness) appear in warnings or adverse reactions
  const labelSideEffects = `${params.openFda.warningsExcerpt ?? ""} ${params.openFda.adverseReactionsExcerpt ?? ""}`.toLowerCase();
  for (const symptom of params.recentSymptoms) {
    const symptomLower = symptom.toLowerCase().trim();
    if (symptomLower.length >= 4 && labelSideEffects.includes(symptomLower)) {
      concerns.push({
        title: `Recent symptom ("${symptom}") appears in official label information`,
        severity: "caution",
        explanation: `You recently logged "${symptom}" with Nori, and the official FDA label for ${params.extractedName} mentions "${symptom}" in its warnings or adverse reactions.`,
        uncertaintyNote:
          "A symptom listed on a drug label does not prove the medication is causing it. Discuss this with your doctor before changing any medication.",
        sourceUrl: params.openFda.sourceUrl,
        sourceLabel: "openFDA Adverse Reactions / Warnings",
      });
    }
  }

  if (!params.openFda.found) {
    concerns.push({
      title: "Official FDA label could not be matched automatically",
      severity: "info",
      explanation: params.openFda.uncertaintyNote,
      uncertaintyNote: OPENFDA_UNCERTAINTY_STATEMENT,
      sourceUrl: params.openFda.sourceUrl,
      sourceLabel: "DailyMed Search",
    });
  }

  return {
    changeType,
    matchedExistingMedicationId: matched?.id ?? null,
    concerns,
  };
}
