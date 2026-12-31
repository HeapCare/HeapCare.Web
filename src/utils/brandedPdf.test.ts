import { describe, expect, it } from "vitest";
import {
  buildDischargeSummaryHtml,
  buildInvoiceHtml,
  buildPrescriptionHtml,
} from "./brandedPdf";

describe("brandedPdf HTML builders", () => {
  it("escapes untrusted text and includes UPI link for unpaid invoices", () => {
    const html = buildInvoiceHtml({
      hospitalName: "Sunrise <script>alert(1)</script> Hospital",
      invoiceNumber: "INV-001",
      issuedAt: "2026-12-31",
      patientName: "Aarav QA",
      patientMrn: "SGH-0001",
      status: "Pending",
      lines: [{ description: "OPD Consultation", quantity: 1, unitPrice: 500, amount: 500 }],
      totalAmount: 500,
      amountPaid: 0,
      balanceDue: 500,
      upiLink: "upi://pay?pa=hospital@upi&am=500.00&cu=INR",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("INV-001");
    expect(html).toContain("₹500.00");
    expect(html).toContain("upi://pay?pa=hospital@upi");
  });

  it("renders prescription Rx table with doctor attribution", () => {
    const html = buildPrescriptionHtml({
      hospitalName: "Sunrise General",
      doctorName: "Dr. Priya",
      doctorRegNo: "MMC-12345",
      date: "2026-12-31",
      patientName: "Meera Nair",
      diagnosis: "Viral Fever",
      lines: [
        {
          medicineName: "Paracetamol 500mg",
          dosage: "1 tab",
          frequency: "TDS",
          duration: "3 days",
          instructions: "After food",
        },
      ],
    });

    expect(html).toContain("Prescription Rx");
    expect(html).toContain("Paracetamol 500mg");
    expect(html).toContain("MMC-12345");
  });

  it("renders discharge summary document", () => {
    const html = buildDischargeSummaryHtml({
      hospitalName: "Sunrise General",
      patientName: "Rohan",
      admissionDate: "2026-12-28",
      dischargeDate: "2026-12-31",
      attendingDoctor: "Dr. Arjun",
      diagnosis: "Observation",
      summary: "Patient recovered steadily.",
      followUpInstructions: "Review after 7 days.",
    });

    expect(html).toContain("Discharge Summary");
    expect(html).toContain("Review after 7 days.");
  });
});
