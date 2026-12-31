export interface SoapDraft {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  requiresClinicianReview: true;
}

export function parseSoapDraftFromTranscript(transcript: string): SoapDraft {
  const text = transcript.trim();
  const find = (label: RegExp) => {
    const match = text.match(label);
    return match ? match[1].trim() : "";
  };

  const subjective = find(/(?:complaint|symptoms?|s)\s*:\s*([^.;\n]+)/i) || text;
  const objective = find(/(?:exam|vitals?|o)\s*:\s*([^.;\n]+)/i);
  const assessment = find(/(?:assessment|diagnosis|a)\s*:\s*([^.;\n]+)/i);
  const plan = find(/(?:plan|advice|p)\s*:\s*([^.;\n]+)/i);

  return {
    subjective,
    objective,
    assessment,
    plan,
    requiresClinicianReview: true,
  };
}

export type NoShowRiskLevel = "Low" | "Medium" | "High";

export function scoreNoShowRisk(input: {
  priorNoShows: number;
  leadTimeDays: number;
  reminderConfirmed: boolean;
}): { score: number; level: NoShowRiskLevel } {
  let score = 10;
  score += Math.min(50, Math.max(0, input.priorNoShows) * 20);
  if (input.leadTimeDays >= 14) score += 20;
  else if (input.leadTimeDays >= 7) score += 10;
  if (!input.reminderConfirmed) score += 20;
  score = Math.min(100, score);

  const level: NoShowRiskLevel = score >= 60 ? "High" : score >= 35 ? "Medium" : "Low";
  return { score, level };
}

export type LabFlag = "Low" | "Normal" | "High" | "Critical";

export function classifyLabValue(
  value: number,
  lowRef: number,
  highRef: number,
  criticalMargin = 0.25
): LabFlag {
  const span = Math.max(highRef - lowRef, 1);
  if (value < lowRef - span * criticalMargin) return "Critical";
  if (value > highRef + span * criticalMargin) return "Critical";
  if (value < lowRef) return "Low";
  if (value > highRef) return "High";
  return "Normal";
}

export interface TrendPoint {
  date: string;
  value: number;
}

export interface TrendSummary {
  count: number;
  min: number;
  max: number;
  latest: number;
  deltaFromFirst: number;
}

export function computeTrendSummary(points: TrendPoint[]): TrendSummary | null {
  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  const first = values[0];
  const latest = values[values.length - 1];
  return {
    count: points.length,
    min: Math.min(...values),
    max: Math.max(...values),
    latest,
    deltaFromFirst: Math.round((latest - first) * 100) / 100,
  };
}

export function buildKioskTokenPreview(input: {
  phone: string;
  departmentName: string;
  existingQueueCount: number;
}): { tokenLabel: string; normalizedPhone: string; departmentName: string } {
  const digits = input.phone.replace(/\D/g, "");
  if (digits.length < 10) {
    throw new Error("Enter a valid 10-digit mobile number for check-in.");
  }
  const next = Math.max(1, input.existingQueueCount + 1);
  return {
    tokenLabel: `K-${String(next).padStart(2, "0")}`,
    normalizedPhone: digits.length === 10 ? `91${digits}` : digits,
    departmentName: input.departmentName.trim() || "General Medicine",
  };
}
