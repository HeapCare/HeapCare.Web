import { describe, expect, it } from "vitest";
import { buildDigitalConsentRecord, calculateGstLine } from "./gstAndConsent";

describe("GST/HSN & Digital Consent helpers", () => {
  it("splits GST cleanly into CGST + SGST with INR rounding", () => {
    const line = calculateGstLine({
      description: "Amoxicillin 500mg",
      hsnCode: "3004",
      taxableAmount: 100,
      gstRatePercent: 12,
    });
    expect(line.cgstAmount).toBe(6);
    expect(line.sgstAmount).toBe(6);
    expect(line.totalTaxAmount).toBe(12);
    expect(line.grossAmount).toBe(112);
  });

  it("handles odd paise without losing 1 paisa", () => {
    const line = calculateGstLine({
      description: "Syrup",
      taxableAmount: 33.33,
      gstRatePercent: 5,
    });
    expect(Math.round((line.cgstAmount + line.sgstAmount) * 100)).toBe(
      Math.round(line.totalTaxAmount * 100)
    );
  });

  it("rejects unaccepted consent forms", () => {
    expect(() =>
      buildDigitalConsentRecord({
        formType: "DpdpPrivacy",
        patientName: "Aarav",
        signerName: "Aarav",
        accepted: false,
      })
    ).toThrow(/Explicit patient or guardian consent/i);
  });

  it("creates timestamped consent record when accepted", () => {
    const fixed = new Date("2026-12-31T15:00:00.000Z");
    const rec = buildDigitalConsentRecord({
      formType: "Admission",
      patientName: "Meera Nair",
      patientMrn: "SGH-0002",
      signerName: "Meera Nair",
      accepted: true,
      now: fixed,
    });
    expect(rec.formType).toBe("Admission");
    expect(rec.accepted).toBe(true);
    expect(rec.capturedAtUtc).toBe("2026-12-31T15:00:00.000Z");
  });
});
