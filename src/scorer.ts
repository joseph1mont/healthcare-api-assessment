import type { PatientRecord } from "./client.js";

export interface ScoreResult {
  score: number;
  isValid: boolean;
  reason?: string;
}

export interface TemperatureScoreResult extends ScoreResult {
  hasFever: boolean;
}

export interface PatientEvaluation {
  patientId: string;
  bpScore: number;
  tempScore: number;
  ageScore: number;
  totalScore: number;
  hasFever: boolean;
  hasDataQualityIssue: boolean;
  issues: string[];
}

/**
 * Parses numeric values safely without coercing booleans, arrays, or blank/non-numeric strings.
 * Returns null for invalid/empty values so callers distinguish missing/invalid from 0.
 */
function parseStrictNumber(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function scoreBloodPressure(rawBp: unknown): ScoreResult {
  if (typeof rawBp !== "string") {
    return { score: 0, isValid: false, reason: "bp_non_string" };
  }

  const parts = rawBp.split("/");
  if (parts.length !== 2) {
    return { score: 0, isValid: false, reason: "bp_malformed_format" };
  }

  const systolic = parseStrictNumber(parts[0]);
  const diastolic = parseStrictNumber(parts[1]);

  if (systolic === null || diastolic === null) {
    return { score: 0, isValid: false, reason: "bp_missing_or_non_numeric" };
  }

  // Stage 2: Systolic >= 140 OR Diastolic >= 90 -> 3 points
  if (systolic >= 140 || diastolic >= 90) {
    return { score: 3, isValid: true };
  }

  // Stage 1: Systolic 130-139 OR Diastolic 80-89 -> 2 points
  if (
    (systolic >= 130 && systolic <= 139) ||
    (diastolic >= 80 && diastolic <= 89)
  ) {
    return { score: 2, isValid: true };
  }

  // Elevated: Systolic 120-129 AND Diastolic < 80 -> 1 point
  if (systolic >= 120 && systolic <= 129 && diastolic < 80) {
    return { score: 1, isValid: true };
  }

  // Normal: Systolic < 120 AND Diastolic < 80 -> 0 points
  if (systolic < 120 && diastolic < 80) {
    return { score: 0, isValid: true };
  }

  return { score: 0, isValid: false, reason: "bp_unrecognized_range" };
}

export function scoreTemperature(rawTemp: unknown): TemperatureScoreResult {
  const temp = parseStrictNumber(rawTemp);
  if (temp === null) {
    return {
      score: 0,
      hasFever: false,
      isValid: false,
      reason: "temp_invalid_or_missing",
    };
  }

  const hasFever = temp >= 99.6;

  if (temp >= 101.0) {
    return { score: 2, hasFever, isValid: true };
  }
  if (temp >= 99.6 && temp <= 100.9) {
    return { score: 1, hasFever, isValid: true };
  }
  if (temp <= 99.5) {
    return { score: 0, hasFever, isValid: true };
  }

  return {
    score: 0,
    hasFever: false,
    isValid: false,
    reason: "temp_unrecognized",
  };
}

export function scoreAge(rawAge: unknown): ScoreResult {
  const age = parseStrictNumber(rawAge);
  if (age === null) {
    return { score: 0, isValid: false, reason: "age_invalid_or_missing" };
  }

  if (age > 65) {
    return { score: 2, isValid: true };
  }
  if (age >= 40 && age <= 65) {
    return { score: 1, isValid: true };
  }
  if (age < 40) {
    return { score: 0, isValid: true };
  }

  return { score: 0, isValid: false, reason: "age_unrecognized" };
}

export function evaluatePatient(
  record: PatientRecord,
  index = 0,
): PatientEvaluation {
  const patientId =
    typeof record.patient_id === "string" && record.patient_id.trim().length > 0
      ? record.patient_id.trim()
      : `UNKNOWN_${index}`;

  const issues: string[] = [];
  if (
    typeof record.patient_id !== "string" ||
    record.patient_id.trim().length === 0
  ) {
    issues.push("missing_patient_id");
  }

  const bp = scoreBloodPressure(record.blood_pressure);
  if (!bp.isValid && bp.reason) issues.push(bp.reason);

  const temp = scoreTemperature(record.temperature);
  if (!temp.isValid && temp.reason) issues.push(temp.reason);

  const age = scoreAge(record.age);
  if (!age.isValid && age.reason) issues.push(age.reason);

  const totalScore = bp.score + temp.score + age.score;

  return {
    patientId,
    bpScore: bp.score,
    tempScore: temp.score,
    ageScore: age.score,
    totalScore,
    hasFever: temp.hasFever,
    hasDataQualityIssue: issues.length > 0,
    issues,
  };
}
