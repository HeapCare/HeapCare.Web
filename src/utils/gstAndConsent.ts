export interface GstLineInput {
  description: string;
  hsnCode?: string;
  taxableAmount: number;
  gstRatePercent: number; // e.g. 0, 5, 12, 18
}

export interface GstLineBreakdown extends GstLineInput {
  cgstAmount: number;
  sgstAmount: number;
  totalTaxAmount: number;
  grossAmount: number;
}

export function roundInr(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateGstLine(input: GstLineInput): GstLineBreakdown {
  if (!Number.isFinite(input.taxableAmount) || input.taxableAmount < 0) {
    throw new Error("Taxable amount must be non-negative.");
  }
  if (!Number.isFinite(input.gstRatePercent) || input.gstRatePercent < 0 || input.gstRatePercent > 28) {
    throw new Error("GST rate must be between 0% and 28%.");
  }
  const totalTaxAmount = roundInr((input.taxableAmount * input.gstRatePercent) / 100);
  const cgstAmount = roundInr(totalTaxAmount / 2);
  const sgstAmount = roundInr(totalTaxAmount - cgstAmount);
  return {
    ...input,
    cgstAmount,
    sgstAmount,
    totalTaxAmount,
    grossAmount: roundInr(input.taxableAmount + totalTaxAmount),
  };
}

export type ConsentFormType = "DpdpPrivacy" | "Admission" | "Surgical" | "Teleconsultation";

export interface DigitalConsentRecord {
  formType: ConsentFormType;
  patientName: string;
  patientMrn?: string;
  signerName: string;
  accepted: boolean;
  capturedAtUtc: string;
  version: string;
}

export function buildDigitalConsentRecord(input: {
  formType: ConsentFormType;
  patientName: string;
  patientMrn?: string;
  signerName: string;
  accepted: boolean;
  version?: string;
  now?: Date;
}): DigitalConsentRecord {
  if (!input.accepted) {
    throw new Error("Explicit patient or guardian consent is required.");
  }
  if (!input.patientName.trim() || !input.signerName.trim()) {
    throw new Error("Patient name and signer name are required.");
  }
  return {
    formType: input.formType,
    patientName: input.patientName.trim(),
    patientMrn: input.patientMrn?.trim() || undefined,
    signerName: input.signerName.trim(),
    accepted: true,
    capturedAtUtc: (input.now ?? new Date()).toISOString(),
    version: input.version?.trim() || "1.0",
  };
}
