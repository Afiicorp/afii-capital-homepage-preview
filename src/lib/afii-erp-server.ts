import "server-only";

const ERP_HOST = "erp.afii.biz";
export function erpReady(): boolean {
  return Boolean(process.env.AFII_ERP_API_KEY && process.env.AFII_ERP_API_SECRET);
}
export function erpBase(): string {
  const value = process.env.AFII_ERP_BASE_URL || "https://erp.afii.biz";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== ERP_HOST || url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("ERP base URL must be https://erp.afii.biz");
  }
  return url.origin;
}
export async function erpRequest(path: string, init: RequestInit = {}): Promise<Response> {
  if (!erpReady()) throw new Error("ERP integration is not configured");
  if (!path.startsWith("/api/") || path.startsWith("//")) throw new Error("Invalid ERP API path");
  const url = erpBase() + path;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `token ${process.env.AFII_ERP_API_KEY}:${process.env.AFII_ERP_API_SECRET}`);
  headers.set("Accept", "application/json");
  return fetch(url, { ...init, headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
}
export type ERPJob = {
  name: string; job_title?: string; company?: string; department?: string; location?: string;
  employment_type?: string; description?: string; status?: string; publish?: number | boolean;
  custom_country?: string; custom_city?: string;
  custom_minimum_experience_years?: number | string | null;
  custom_maximum_experience_years?: number | string | null;
  custom_work_mode?: string; custom_function__sbu?: string; custom_industry?: string;
  custom_afii_application_questions?: unknown;
};
export async function getOpenPublishedJob(name: string): Promise<ERPJob | null> {
  if (!/^[-A-Za-z0-9_.]{1,90}$/.test(name)) return null;
  const response = await erpRequest(`/api/resource/Job%20Opening/${encodeURIComponent(name)}`);
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error("ERP job read failed");
  const result = await response.json() as {data?: ERPJob};
  const job = result.data;
  if (!job || job.name !== name || job.status !== "Open" || !(job.publish === 1 || job.publish === true)) return null;
  return job;
}
