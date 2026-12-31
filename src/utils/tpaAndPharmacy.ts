export type TpaPreAuthStatus =
  | "NotSubmitted"
  | "Submitted"
  | "Approved"
  | "PartiallyApproved"
  | "Rejected"
  | "Settled";

export interface TpaClaimInput {
  policyNumber: string;
  insurerName: string;
  totalBillAmount: number;
  approvedAmount: number;
  status: TpaPreAuthStatus;
}

export interface TpaClaimSummary extends TpaClaimInput {
  patientCopayAmount: number;
  isSettled: boolean;
}

export function computeTpaClaimSummary(input: TpaClaimInput): TpaClaimSummary {
  const bill = Math.max(0, input.totalBillAmount);
  const approved = Math.min(bill, Math.max(0, input.approvedAmount));
  return {
    ...input,
    totalBillAmount: bill,
    approvedAmount: approved,
    patientCopayAmount: Math.round((bill - approved) * 100) / 100,
    isSettled: input.status === "Settled",
  };
}

export interface PharmacyBatchItem {
  id: string;
  medicineName: string;
  batchNumber: string;
  expiryDateIso: string; // YYYY-MM-DD
  quantityOnHand: number;
  reorderLevel: number;
}

export interface PharmacyBatchAlert {
  id: string;
  medicineName: string;
  batchNumber: string;
  expiryStatus: "Expired" | "NearExpiry" | "Ok";
  daysToExpiry: number;
  lowStock: boolean;
  suggestedReorderQty: number;
}

export function evaluatePharmacyBatchAlerts(
  batches: PharmacyBatchItem[],
  nowIso = new Date().toISOString().slice(0, 10),
  nearExpiryDays = 60
): PharmacyBatchAlert[] {
  const nowMs = Date.parse(`${nowIso}T00:00:00Z`);
  return batches.map((batch) => {
    const expMs = Date.parse(`${batch.expiryDateIso}T00:00:00Z`);
    const daysToExpiry = Math.floor((expMs - nowMs) / (24 * 60 * 60 * 1000));
    const expiryStatus: PharmacyBatchAlert["expiryStatus"] =
      daysToExpiry < 0 ? "Expired" : daysToExpiry <= nearExpiryDays ? "NearExpiry" : "Ok";
    const lowStock = batch.quantityOnHand <= batch.reorderLevel;
    const suggestedReorderQty = lowStock
      ? Math.max(batch.reorderLevel * 2 - batch.quantityOnHand, batch.reorderLevel)
      : 0;
    return {
      id: batch.id,
      medicineName: batch.medicineName,
      batchNumber: batch.batchNumber,
      expiryStatus,
      daysToExpiry,
      lowStock,
      suggestedReorderQty,
    };
  });
}
