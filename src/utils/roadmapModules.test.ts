import { describe, expect, it } from "vitest";
import { computeTpaClaimSummary, evaluatePharmacyBatchAlerts } from "./tpaAndPharmacy";
import {
  buildKioskTokenPreview,
  classifyLabValue,
  computeTrendSummary,
  parseSoapDraftFromTranscript,
  scoreNoShowRisk,
} from "./clinicalAssist";
import { buildLabReportHtml } from "./brandedPdf";

describe("TPA, Pharmacy, AI Scribe, Kiosk, Lab & No-Show utilities", () => {
  it("computes TPA patient copay accurately", () => {
    const claim = computeTpaClaimSummary({
      policyNumber: "POL-991",
      insurerName: "Star Health",
      totalBillAmount: 50000,
      approvedAmount: 42000,
      status: "PartiallyApproved",
    });
    expect(claim.patientCopayAmount).toBe(8000);
    expect(claim.isSettled).toBe(false);
  });

  it("flags expired, near-expiry, and low-stock pharmacy batches", () => {
    const alerts = evaluatePharmacyBatchAlerts(
      [
        { id: "1", medicineName: "Drug A", batchNumber: "B1", expiryDateIso: "2026-12-01", quantityOnHand: 5, reorderLevel: 10 },
        { id: "2", medicineName: "Drug B", batchNumber: "B2", expiryDateIso: "2027-01-15", quantityOnHand: 50, reorderLevel: 10 },
        { id: "3", medicineName: "Drug C", batchNumber: "B3", expiryDateIso: "2028-06-01", quantityOnHand: 50, reorderLevel: 10 },
      ],
      "2026-12-31",
      60
    );
    expect(alerts[0].expiryStatus).toBe("Expired");
    expect(alerts[0].lowStock).toBe(true);
    expect(alerts[0].suggestedReorderQty).toBe(15);
    expect(alerts[1].expiryStatus).toBe("NearExpiry");
    expect(alerts[2].expiryStatus).toBe("Ok");
  });

  it("parses SOAP drafts and always marks clinician review required", () => {
    const draft = parseSoapDraftFromTranscript(
      "Complaint: Fever since 2 days. Vitals: Temp 101F. Diagnosis: Viral fever. Plan: Hydration and Paracetamol."
    );
    expect(draft.subjective).toContain("Fever");
    expect(draft.objective).toContain("101F");
    expect(draft.assessment).toContain("Viral fever");
    expect(draft.plan).toContain("Paracetamol");
    expect(draft.requiresClinicianReview).toBe(true);
  });

  it("scores no-show risk and builds kiosk tokens", () => {
    expect(scoreNoShowRisk({ priorNoShows: 0, leadTimeDays: 1, reminderConfirmed: true }).level).toBe("Low");
    expect(scoreNoShowRisk({ priorNoShows: 2, leadTimeDays: 14, reminderConfirmed: false }).level).toBe("High");
    const kiosk = buildKioskTokenPreview({ phone: "9876543210", departmentName: "OPD", existingQueueCount: 4 });
    expect(kiosk.tokenLabel).toBe("K-05");
    expect(kiosk.normalizedPhone).toBe("919876543210");
  });

  it("classifies lab values, computes trends, and renders Lab Report PDF", () => {
    expect(classifyLabValue(5.2, 4.0, 5.6)).toBe("Normal");
    expect(classifyLabValue(6.8, 4.0, 5.6)).toBe("Critical");
    expect(classifyLabValue(3.8, 4.0, 5.6)).toBe("Low");
    const trend = computeTrendSummary([
      { date: "2026-06-01", value: 7.4 },
      { date: "2026-09-01", value: 6.9 },
      { date: "2026-12-01", value: 6.2 },
    ]);
    expect(trend?.deltaFromFirst).toBe(-1.2);

    const html = buildLabReportHtml({
      hospitalName: "Sunrise General",
      patientName: "Aarav QA",
      reportId: "LAB-2026-01",
      reportedAt: "31 Dec 2026",
      verifiedBy: "Dr. Lab Pathologist",
      lines: [{ testName: "HbA1c", value: "6.8", unit: "%", referenceRange: "4.0-5.6", flag: "High" }],
    });
    expect(html).toContain("Lab Report (LIS)");
    expect(html).toContain("HbA1c");
    expect(html).toContain("High");
  });
});
