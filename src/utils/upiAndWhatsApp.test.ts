import { describe, expect, it } from "vitest";
import {
  buildAppointmentReminderWhatsAppMessage,
  buildQueueTokenWhatsAppMessage,
  buildUpiPaymentLink,
  buildWhatsAppUrl,
  normalizeIndianPhoneForWhatsApp,
} from "./upiAndWhatsApp";

describe("UPI payment & WhatsApp helpers", () => {
  it("builds a valid INR upi://pay deep link", () => {
    const link = buildUpiPaymentLink({
      upiId: "sunrise@upi",
      payeeName: "Sunrise Hospital",
      amount: 500,
      note: "Invoice INV-123",
      transactionRef: "INV-123",
    });
    expect(link).toContain("upi://pay?");
    expect(link).toContain("pa=sunrise%40upi");
    expect(link).toContain("am=500.00");
    expect(link).toContain("cu=INR");
    expect(link).toContain("tr=INV-123");
  });

  it("rejects invalid UPI ID or non-positive amounts", () => {
    expect(() =>
      buildUpiPaymentLink({ upiId: "invalid", payeeName: "H", amount: 100 })
    ).toThrow(/valid UPI ID/i);
    expect(() =>
      buildUpiPaymentLink({ upiId: "a@b", payeeName: "H", amount: 0 })
    ).toThrow(/greater than zero/i);
  });

  it("normalizes 10-digit Indian phone numbers for wa.me links", () => {
    expect(normalizeIndianPhoneForWhatsApp("9876543210")).toBe("919876543210");
    expect(normalizeIndianPhoneForWhatsApp("09876543210")).toBe("919876543210");
    expect(normalizeIndianPhoneForWhatsApp("+91 98765 43210")).toBe("919876543210");
  });

  it("builds encoded WhatsApp URLs for queue and appointment alerts", () => {
    const queueMsg = buildQueueTokenWhatsAppMessage({
      hospitalName: "Sunrise General",
      patientName: "Aarav",
      tokenNumber: "01",
      departmentName: "General Medicine",
      status: "Called",
    });
    const url = buildWhatsAppUrl("9876543210", queueMsg);
    expect(url.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("Token: #01");

    const aptMsg = buildAppointmentReminderWhatsAppMessage({
      hospitalName: "Sunrise General",
      patientName: "Meera",
      doctorName: "Dr. Priya",
      departmentName: "OPD",
      scheduledAt: "31 Dec 2026, 4:00 PM",
    });
    expect(aptMsg).toContain("Appointment reminder");
    expect(aptMsg).toContain("Dr. Priya");
  });
});
