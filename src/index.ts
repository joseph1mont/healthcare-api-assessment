import "dotenv/config";
import { HealthcareApiClient } from "./client.js";
import { analyzePatients } from "./analyze.js";

async function main(): Promise<void> {
  const shouldSubmit = process.argv.includes("--submit");
  const apiKey = process.env.ASSESSMENT_API_KEY;
  const baseUrl =
    process.env.ASSESSMENT_BASE_URL ?? "https://assessment.ksensetech.com/api";

  if (!apiKey) {
    throw new Error(
      "Missing ASSESSMENT_API_KEY environment variable. Add it to your .env file before running.",
    );
  }

  const client = new HealthcareApiClient({ apiKey, baseUrl });
  const patients = await client.fetchAllPatients();
  const analysis = analyzePatients(patients);

  console.log(`Fetched ${patients.length} patient records.`);
  console.log("Generated Submission Payload:");
  console.log(JSON.stringify(analysis.submission, null, 2));

  if (shouldSubmit) {
    const result = await client.submitAssessment(analysis.submission);
    console.log("Submission Response:");
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      "\nDry run complete. Pass `--submit` to POST to /api/submit-assessment.",
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
