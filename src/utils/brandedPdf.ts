export interface PrintableLineItem {
  description: string;
  quantity?: number;
  unitPrice?: number;
  amount: number;
}

export interface PrintableInvoiceDocument {
  hospitalName: string;
  hospitalSubtitle?: string;
  invoiceNumber: string;
  issuedAt: string;
  patientName: string;
  patientMrn?: string;
  status: string;
  lines: PrintableLineItem[];
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentRef?: string;
  upiLink?: string;
}

export interface PrintablePrescriptionLine {
  medicineName: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface PrintablePrescriptionDocument {
  hospitalName: string;
  doctorName: string;
  doctorRegNo?: string;
  date: string;
  patientName: string;
  patientMrn?: string;
  diagnosis?: string;
  notes?: string;
  lines: PrintablePrescriptionLine[];
}

export interface PrintableDischargeDocument {
  hospitalName: string;
  patientName: string;
  patientMrn?: string;
  admissionDate: string;
  dischargeDate: string;
  attendingDoctor: string;
  diagnosis: string;
  summary: string;
  followUpInstructions?: string;
}

function esc(value: string | number | undefined | null): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInr(amount: number): string {
  return `₹${amount.toFixed(2)}`;
}

function wrapPrintableDocument(title: string, badge: string, hospitalName: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #10243a; background: #f4f7fa; }
  .sheet { max-width: 794px; margin: 0 auto; background: #fff; border: 1px solid #dce5ed; border-radius: 12px; overflow: hidden; }
  .header { background: linear-gradient(120deg, #091d27, #102e3a 60%, #0b3c5d); color: #fff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .brand h1 { margin: 0; font-size: 22px; letter-spacing: -0.3px; }
  .brand p { margin: 4px 0 0; font-size: 12px; color: #9ec0cf; }
  .badge { background: rgba(98,215,194,0.18); border: 1px solid rgba(98,215,194,0.45); color: #62d7c2; padding: 5px 11px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; white-space: nowrap; }
  .content { padding: 24px 28px; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 20px; font-size: 13px; }
  .meta-label { display: block; font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.7px; }
  .meta-value { font-weight: 700; color: #0f172a; margin-top: 2px; display: block; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th { text-align: left; padding: 10px 12px; background: #f1f5f9; color: #334155; font-size: 11px; text-transform: uppercase; letter-spacing: 0.6px; border-bottom: 1px solid #cbd5e1; }
  td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .right { text-align: right; }
  .totals { margin-top: 16px; margin-left: auto; max-width: 280px; font-size: 13px; }
  .totals-row { display: flex; justify-content: space-between; padding: 5px 0; }
  .totals-grand { border-top: 2px solid #102e3a; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; color: #102e3a; }
  .box { margin-top: 16px; padding: 12px 14px; border: 1px solid #cdeae3; background: #f3faf8; border-radius: 8px; font-size: 12.5px; color: #102e3a; word-break: break-all; }
  .sig { margin-top: 44px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 12px; color: #475569; }
  .sig-line { width: 200px; border-top: 1px solid #64748b; padding-top: 6px; text-align: center; }
  .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 28px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  .print-btn { display: block; margin: 18px auto 0; padding: 10px 22px; background: #102e3a; color: #62d7c2; border: 0; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; }
  @media print {
    body { padding: 0; background: #fff; }
    .sheet { border: 0; border-radius: 0; }
    .print-btn { display: none; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>${esc(hospitalName)}</h1>
        <p>Powered by HeapCare Hospital Management System</p>
      </div>
      <div class="badge">${esc(badge)}</div>
    </div>
    <div class="content">${bodyHtml}</div>
    <div class="footer">
      <span>Generated by HeapCare · Printed record</span>
      <span>Verify original record inside HeapCare before clinical/financial action.</span>
    </div>
  </div>
  <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
</body>
</html>`;
}

export function buildInvoiceHtml(doc: PrintableInvoiceDocument): string {
  const rows = doc.lines
    .map(
      (line) =>
        `<tr><td>${esc(line.description)}</td><td class="right">${esc(line.quantity ?? 1)}</td><td class="right">${formatInr(line.unitPrice ?? line.amount)}</td><td class="right"><strong>${formatInr(line.amount)}</strong></td></tr>`
    )
    .join("");

  const upiBlock =
    doc.upiLink && doc.balanceDue > 0
      ? `<div class="box"><strong>UPI Payment Link:</strong><br/>${esc(doc.upiLink)}</div>`
      : "";

  const body = `
    <div class="meta-grid">
      <div><span class="meta-label">Invoice Number</span><span class="meta-value">${esc(doc.invoiceNumber)}</span></div>
      <div><span class="meta-label">Status</span><span class="meta-value">${esc(doc.status)}</span></div>
      <div><span class="meta-label">Patient</span><span class="meta-value">${esc(doc.patientName)}${doc.patientMrn ? ` (${esc(doc.patientMrn)})` : ""}</span></div>
      <div><span class="meta-label">Issued</span><span class="meta-value">${esc(doc.issuedAt)}</span></div>
    </div>
    <table>
      <thead><tr><th>Description</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="totals">
      <div class="totals-row"><span>Total</span><strong>${formatInr(doc.totalAmount)}</strong></div>
      <div class="totals-row"><span>Paid</span><span>${formatInr(doc.amountPaid)}</span></div>
      <div class="totals-row totals-grand"><span>Balance Due</span><span>${formatInr(doc.balanceDue)}</span></div>
    </div>
    ${doc.paymentRef ? `<p style="font-size:12px;color:#475569;margin-top:12px;">Payment reference: <strong>${esc(doc.paymentRef)}</strong></p>` : ""}
    ${upiBlock}
    <div class="sig">
      <span>Computer-generated receipt/invoice.</span>
      <div class="sig-line">Authorized Signatory</div>
    </div>`;

  return wrapPrintableDocument(
    `Invoice ${doc.invoiceNumber}`,
    "Invoice / Receipt",
    doc.hospitalName,
    body
  );
}

export function buildPrescriptionHtml(doc: PrintablePrescriptionDocument): string {
  const rows = doc.lines
    .map(
      (line) =>
        `<tr><td><strong>${esc(line.medicineName)}</strong>${line.instructions ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${esc(line.instructions)}</div>` : ""}</td><td>${esc(line.dosage || "—")}</td><td>${esc(line.frequency || "—")}</td><td>${esc(line.duration || "—")}</td></tr>`
    )
    .join("");

  const body = `
    <div class="meta-grid">
      <div><span class="meta-label">Patient</span><span class="meta-value">${esc(doc.patientName)}${doc.patientMrn ? ` (${esc(doc.patientMrn)})` : ""}</span></div>
      <div><span class="meta-label">Date</span><span class="meta-value">${esc(doc.date)}</span></div>
      <div><span class="meta-label">Prescribing Clinician</span><span class="meta-value">${esc(doc.doctorName)}${doc.doctorRegNo ? ` · Reg: ${esc(doc.doctorRegNo)}` : ""}</span></div>
      <div><span class="meta-label">Diagnosis</span><span class="meta-value">${esc(doc.diagnosis || "—")}</span></div>
    </div>
    <h3 style="margin:8px 0 4px;font-size:15px;color:#0e827c;">℞ Medications</h3>
    <table>
      <thead><tr><th>Medicine &amp; Instructions</th><th>Dosage</th><th>Frequency</th><th>Duration</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${doc.notes ? `<div class="box"><strong>Clinical Notes:</strong><br/>${esc(doc.notes)}</div>` : ""}
    <div class="sig">
      <span>Follow up as advised. In emergency, visit the nearest hospital.</span>
      <div class="sig-line">${esc(doc.doctorName)}</div>
    </div>`;

  return wrapPrintableDocument(
    `Prescription - ${doc.patientName}`,
    "Prescription Rx",
    doc.hospitalName,
    body
  );
}

export function buildDischargeSummaryHtml(doc: PrintableDischargeDocument): string {
  const body = `
    <div class="meta-grid">
      <div><span class="meta-label">Patient</span><span class="meta-value">${esc(doc.patientName)}${doc.patientMrn ? ` (${esc(doc.patientMrn)})` : ""}</span></div>
      <div><span class="meta-label">Attending Doctor</span><span class="meta-value">${esc(doc.attendingDoctor)}</span></div>
      <div><span class="meta-label">Admission Date</span><span class="meta-value">${esc(doc.admissionDate)}</span></div>
      <div><span class="meta-label">Discharge Date</span><span class="meta-value">${esc(doc.dischargeDate)}</span></div>
    </div>
    <div class="box"><strong>Primary Diagnosis:</strong><br/>${esc(doc.diagnosis)}</div>
    <h3 style="margin:18px 0 6px;font-size:14px;">Hospital Course &amp; Summary</h3>
    <p style="font-size:13px;line-height:1.65;color:#1e293b;">${esc(doc.summary)}</p>
    ${doc.followUpInstructions ? `<div class="box"><strong>Follow-up &amp; Home Care Instructions:</strong><br/>${esc(doc.followUpInstructions)}</div>` : ""}
    <div class="sig">
      <span>Patient / Guardian Acknowledgement</span>
      <div class="sig-line">${esc(doc.attendingDoctor)}</div>
    </div>`;

  return wrapPrintableDocument(
    `Discharge Summary - ${doc.patientName}`,
    "Discharge Summary",
    doc.hospitalName,
    body
  );
}

export function openPrintableHtmlWindow(html: string): boolean {
  if (typeof window === "undefined") return false;
  // Do not pass "noopener,noreferrer" here because browsers return null for
  // about:blank popups when noopener is specified, preventing document.write().
  const popup = window.open("", "_blank", "width=900,height=720");
  if (!popup) return false;
  popup.opener = null;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  return true;
}

export interface PrintableLabResultLine {
  testName: string;
  value: string;
  unit?: string;
  referenceRange?: string;
  flag?: "Low" | "Normal" | "High" | "Critical";
}

export interface PrintableLabReportDocument {
  hospitalName: string;
  patientName: string;
  patientMrn?: string;
  reportId: string;
  reportedAt: string;
  verifiedBy: string;
  lines: PrintableLabResultLine[];
}

export function buildLabReportHtml(doc: PrintableLabReportDocument): string {
  const rows = doc.lines
    .map((line) => {
      const abnormal = line.flag && line.flag !== "Normal";
      const badgeColor =
        line.flag === "Critical"
          ? "color:#8f1d1d;background:#fdecec;"
          : abnormal
          ? "color:#7c510a;background:#fef7e6;"
          : "color:#14532d;background:#e6f6ec;";
      return `<tr><td><strong>${esc(line.testName)}</strong></td><td class="right"><strong>${esc(line.value)}</strong> ${esc(line.unit || "")}</td><td>${esc(line.referenceRange || "—")}</td><td><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;${badgeColor}">${esc(line.flag || "Normal")}</span></td></tr>`;
    })
    .join("");

  const body = `
    <div class="meta-grid">
      <div><span class="meta-label">Patient</span><span class="meta-value">${esc(doc.patientName)}${doc.patientMrn ? ` (${esc(doc.patientMrn)})` : ""}</span></div>
      <div><span class="meta-label">Report ID</span><span class="meta-value">${esc(doc.reportId)}</span></div>
      <div><span class="meta-label">Reported At</span><span class="meta-value">${esc(doc.reportedAt)}</span></div>
      <div><span class="meta-label">Verified By</span><span class="meta-value">${esc(doc.verifiedBy)}</span></div>
    </div>
    <table>
      <thead><tr><th>Test</th><th class="right">Result</th><th>Reference Range</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="sig">
      <span>Abnormal/Critical values are flagged for clinician review.</span>
      <div class="sig-line">${esc(doc.verifiedBy)}</div>
    </div>`;

  return wrapPrintableDocument(`Lab Report ${doc.reportId}`, "Lab Report (LIS)", doc.hospitalName, body);
}
