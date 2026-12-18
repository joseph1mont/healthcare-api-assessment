import { describe, expect, it, vi } from "vitest";
import { HealthcareApiClient } from "../src/client.js";

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(headers ?? {}),
    },
  });
}

describe("HealthcareApiClient", () => {
  it("paginates across multiple pages and retries 429 and 503 responses", async () => {
    let page1Calls = 0;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("page=1")) {
        page1Calls += 1;
        if (page1Calls === 1) {
          return jsonResponse({ error: "rate limited" }, 429, {
            "retry-after": "0",
          });
        }
        if (page1Calls === 2) {
          return jsonResponse({ error: "service unavailable" }, 503);
        }
        return jsonResponse({
          data: [
            {
              patient_id: "P1",
              age: 40,
              blood_pressure: "120/79",
              temperature: 98.6,
            },
          ],
          pagination: { page: 1, limit: 20, hasNext: true },
        });
      }

      return jsonResponse({
        data: [
          {
            patient_id: "P2",
            age: 66,
            blood_pressure: "140/90",
            temperature: 100.0,
          },
        ],
        pagination: { page: 2, limit: 20, hasNext: false },
      });
    });

    const client = new HealthcareApiClient({
      apiKey: "test-key",
      baseUrl: "https://example.test/api",
      baseDelayMs: 5,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const patients = await client.fetchAllPatients();
    expect(patients.map((p) => p.patient_id)).toEqual(["P1", "P2"]);
    expect(page1Calls).toBe(3);
  });
});
