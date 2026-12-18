import { describe, expect, it } from "vitest";
import { analyzePatients } from "../src/analyze.js";
import {
  evaluatePatient,
  scoreAge,
  scoreBloodPressure,
  scoreTemperature,
} from "../src/scorer.js";

describe("Risk scoring boundaries and rules", () => {
  it("scores blood pressure boundaries accurately", () => {
    // Normal: <120 and <80 -> 0
    expect(scoreBloodPressure("119/79")).toEqual({ score: 0, isValid: true });
    // Elevated: 120-129 and <80 -> 1
    expect(scoreBloodPressure("120/79")).toEqual({ score: 1, isValid: true });
    expect(scoreBloodPressure("129/79")).toEqual({ score: 1, isValid: true });
    // Stage 1: 130-139 or 80-89 -> 2
    expect(scoreBloodPressure("130/70")).toEqual({ score: 2, isValid: true });
    expect(scoreBloodPressure("139/79")).toEqual({ score: 2, isValid: true });
    expect(scoreBloodPressure("115/80")).toEqual({ score: 2, isValid: true });
    expect(scoreBloodPressure("115/89")).toEqual({ score: 2, isValid: true });
    // Stage 2: >=140 or >=90 -> 3
    expect(scoreBloodPressure("140/75")).toEqual({ score: 3, isValid: true });
    expect(scoreBloodPressure("110/90")).toEqual({ score: 3, isValid: true });
  });

  it("picks the higher risk stage when systolic and diastolic fall into different stages", () => {
    // Systolic 118 (Normal: 0), Diastolic 92 (Stage 2: 3) -> 3
    expect(scoreBloodPressure("118/92")).toEqual({ score: 3, isValid: true });
    // Systolic 135 (Stage 1: 2), Diastolic 75 (Normal: 0) -> 2
    expect(scoreBloodPressure("135/75")).toEqual({ score: 2, isValid: true });
  });

  it("scores temperature bands and fever flag accurately", () => {
    expect(scoreTemperature(99.5)).toEqual({
      score: 0,
      hasFever: false,
      isValid: true,
    });
    expect(scoreTemperature(99.6)).toEqual({
      score: 1,
      hasFever: true,
      isValid: true,
    });
    expect(scoreTemperature(100.9)).toEqual({
      score: 1,
      hasFever: true,
      isValid: true,
    });
    expect(scoreTemperature(101.0)).toEqual({
      score: 2,
      hasFever: true,
      isValid: true,
    });
  });

  it("scores age bands accurately", () => {
    expect(scoreAge(39)).toEqual({ score: 0, isValid: true });
    expect(scoreAge(40)).toEqual({ score: 1, isValid: true });
    expect(scoreAge(65)).toEqual({ score: 1, isValid: true });
    expect(scoreAge(66)).toEqual({ score: 2, isValid: true });
  });

  it("handles invalid and missing values with 0 score and records data quality issues", () => {
    const invalidBpCases = [
      "150/",
      "/90",
      "INVALID",
      "N/A",
      null,
      undefined,
      "",
    ];
    for (const bp of invalidBpCases) {
      const res = scoreBloodPressure(bp);
      expect(res.score).toBe(0);
      expect(res.isValid).toBe(false);
    }

    for (const badTemp of ["TEMP_ERROR", "invalid", null, undefined, ""]) {
      const res = scoreTemperature(badTemp);
      expect(res.score).toBe(0);
      expect(res.hasFever).toBe(false);
      expect(res.isValid).toBe(false);
    }

    for (const badAge of ["fifty-three", "unknown", null, undefined, ""]) {
      const res = scoreAge(badAge);
      expect(res.score).toBe(0);
      expect(res.isValid).toBe(false);
    }

    const evalBad = evaluatePatient({
      patient_id: "BAD001",
      blood_pressure: "150/",
      temperature: "TEMP_ERROR",
      age: "unknown",
    });
    expect(evalBad.totalScore).toBe(0);
    expect(evalBad.hasDataQualityIssue).toBe(true);
    expect(evalBad.issues.length).toBeGreaterThanOrEqual(3);
  });

  it("builds alert lists for high risk (>=4), fever (>=99.6), and data quality issues", () => {
    const result = analyzePatients([
      // BP 3 + Temp 2 + Age 2 = 7 (>=4 high risk, fever)
      {
        patient_id: "P1",
        blood_pressure: "145/95",
        temperature: 101.2,
        age: 70,
      },
      // BP 2 + Temp 0 + Age 1 = 3 (<4 not high risk, no fever)
      {
        patient_id: "P2",
        blood_pressure: "132/82",
        temperature: 98.6,
        age: 50,
      },
      // BP 0 + Temp 1 + Age 0 = 1, plus data quality issue on BP
      { patient_id: "P3", blood_pressure: "N/A", temperature: 99.6, age: 25 },
    ]);

    expect(result.submission).toEqual({
      high_risk_patients: ["P1"],
      fever_patients: ["P1", "P3"],
      data_quality_issues: ["P3"],
    });
  });
});
