export interface PatientRecord {
  patient_id?: unknown;
  name?: unknown;
  age?: unknown;
  gender?: unknown;
  blood_pressure?: unknown;
  temperature?: unknown;
  visit_date?: unknown;
  diagnosis?: unknown;
  medications?: unknown;
}

export interface PaginationMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export interface PatientsResponse {
  data?: unknown;
  pagination?: PaginationMeta;
}

export interface SubmissionPayload {
  high_risk_patients: string[];
  fever_patients: string[];
  data_quality_issues: string[];
}

export interface ClientOptions {
  baseUrl?: string;
  apiKey: string;
  maxRetries?: number;
  baseDelayMs?: number;
  pageLimit?: number;
  fetchFn?: typeof fetch;
}

const RETRYABLE_STATUS = new Set([429, 500, 503]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

export class HealthcareApiClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly pageLimit: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: ClientOptions) {
    if (!options.apiKey) {
      throw new Error(
        "Missing API key. Set ASSESSMENT_API_KEY in your environment.",
      );
    }
    this.baseUrl = (
      options.baseUrl ?? "https://assessment.ksensetech.com/api"
    ).replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.maxRetries = options.maxRetries ?? 5;
    this.baseDelayMs = options.baseDelayMs ?? 300;
    this.pageLimit = Math.min(Math.max(options.pageLimit ?? 20, 1), 20);
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    let attempt = 0;

    while (true) {
      let response: Response;
      try {
        response = await this.fetchFn(url, {
          ...init,
          headers: {
            "x-api-key": this.apiKey,
            ...(init?.headers ?? {}),
          },
        });
      } catch (err) {
        if (attempt >= this.maxRetries) {
          throw new Error(
            `Network error calling ${path} after ${attempt + 1} attempts: ${String(err)}`,
          );
        }
        const backoff =
          this.baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 100);
        attempt += 1;
        await sleep(backoff);
        continue;
      }

      if (response.ok) {
        return (await response.json()) as T;
      }

      if (RETRYABLE_STATUS.has(response.status) && attempt < this.maxRetries) {
        const retryAfter = parseRetryAfterMs(
          response.headers.get("retry-after"),
        );
        const jitter = Math.floor(Math.random() * 150);
        const delay = retryAfter ?? this.baseDelayMs * 2 ** attempt + jitter;
        attempt += 1;
        await sleep(delay);
        continue;
      }

      const bodyText = await response.text().catch(() => "");
      throw new Error(
        `API request failed (${response.status} ${response.statusText}) on ${path}: ${bodyText}`,
      );
    }
  }

  async fetchAllPatients(): Promise<PatientRecord[]> {
    const allPatients: PatientRecord[] = [];
    let page = 1;

    while (true) {
      const payload = await this.requestJson<PatientsResponse>(
        `/patients?page=${page}&limit=${this.pageLimit}`,
      );

      const pageItems = Array.isArray(payload?.data)
        ? (payload.data as PatientRecord[])
        : [];
      allPatients.push(...pageItems);

      const pagination = payload?.pagination;
      if (typeof pagination?.hasNext === "boolean") {
        if (!pagination.hasNext || pageItems.length === 0) break;
        page += 1;
      } else if (typeof pagination?.totalPages === "number") {
        if (page >= pagination.totalPages || pageItems.length === 0) break;
        page += 1;
      } else {
        if (pageItems.length < this.pageLimit) break;
        page += 1;
      }
    }

    return allPatients;
  }

  async submitAssessment(submission: SubmissionPayload): Promise<unknown> {
    return this.requestJson<unknown>("/submit-assessment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(submission),
    });
  }
}
