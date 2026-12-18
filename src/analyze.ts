import type { PatientRecord, SubmissionPayload } from "./client.js";
import { evaluatePatient, type PatientEvaluation } from "./scorer.js";

export interface AnalysisResult {
  evaluations: PatientEvaluation[];
  submission: SubmissionPayload;
}

function uniquePreserveOrder(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function analyzePatients(records: PatientRecord[]): AnalysisResult {
  const evaluations = records.map((rec, idx) => evaluatePatient(rec, idx));

  const highRiskIds = uniquePreserveOrder(
    evaluations.filter((e) => e.totalScore >= 4).map((e) => e.patientId),
  );
  const feverIds = uniquePreserveOrder(
    evaluations.filter((e) => e.hasFever).map((e) => e.patientId),
  );
  const dataQualityIds = uniquePreserveOrder(
    evaluations.filter((e) => e.hasDataQualityIssue).map((e) => e.patientId),
  );

  return {
    evaluations,
    submission: {
      high_risk_patients: highRiskIds,
      fever_patients: feverIds,
      data_quality_issues: dataQualityIds,
    },
  };
}
