export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
  transactionRef?: string;
}

export function buildUpiPaymentLink(params: UpiPaymentParams): string {
  const pa = params.upiId.trim();
  if (!pa || !pa.includes("@")) {
    throw new Error("A valid UPI ID (e.g. hospital@upi) is required.");
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  const query = new URLSearchParams({
    pa,
    pn: params.payeeName.trim() || "HeapCare Hospital",
    am: params.amount.toFixed(2),
    cu: "INR",
  });
  if (params.note?.trim()) query.set("tn", params.note.trim().slice(0, 80));
  if (params.transactionRef?.trim()) {
    query.set("tr", params.transactionRef.trim().slice(0, 35));
  }
  return `upi://pay?${query.toString()}`;
}

export function normalizeIndianPhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeIndianPhoneForWhatsApp(phone);
  if (!normalized || normalized.length < 10) {
    throw new Error("A valid phone number is required for WhatsApp alerts.");
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildQueueTokenWhatsAppMessage(input: {
  hospitalName: string;
  patientName: string;
  tokenNumber: string;
  departmentName: string;
  status: string;
}): string {
  return [
    `Hello ${input.patientName},`,
    `Your walk-in queue update at ${input.hospitalName}:`,
    `Token: #${input.tokenNumber}`,
    `Department: ${input.departmentName}`,
    `Status: ${input.status}`,
    `Please proceed to the consultation desk when called.`,
  ].join("\n");
}

export function buildAppointmentReminderWhatsAppMessage(input: {
  hospitalName: string;
  patientName: string;
  doctorName: string;
  departmentName: string;
  scheduledAt: string;
}): string {
  return [
    `Hello ${input.patientName},`,
    `Appointment reminder from ${input.hospitalName}:`,
    `Doctor: ${input.doctorName} (${input.departmentName})`,
    `Time: ${input.scheduledAt}`,
    `Please arrive 10 minutes early.`,
  ].join("\n");
}
