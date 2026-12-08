import {erpReady, erpRequest, type ERPJob} from "@/lib/afii-erp-server";
import sanitizeHtml from "sanitize-html";
export type CareerRole = {
  id: string;
  title: string;
  company: string;
  country: string;
  city: string;
  department: string;
  functionSbu: string;
  industry: string;
  employmentType: string;
  workMode: string;
  careerStage: string;
  experienceMin: number;
  experienceMax: number;
  summary: string;
  descriptionHtml: string;
  // Only AFII's approved internal job feed is allowed to supply this.
  applyUrl?: string;
};

const str = (value: unknown, max = 250) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value :
  typeof value === "string" && value.trim() && Number.isFinite(Number(value)) ? Number(value) : NaN;

function parseJob(value: unknown): CareerRole | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  // Explicit publication gate: never display draft or unpublished vacancies.
  if (obj.published !== true) return null;
  const id = str(obj.id, 90), title = str(obj.title), company = str(obj.company);
  const country = str(obj.country), city = str(obj.city);
  const experienceMin = num(obj.experienceMin), experienceMax = num(obj.experienceMax);
  if (!id || !title || !company || !country || !city ||
      !Number.isFinite(experienceMin) || !Number.isFinite(experienceMax) ||
      experienceMin < 0 || experienceMax < experienceMin || experienceMax > 60) return null;
  const candidateUrl = str(obj.applyUrl, 500);
  let applyUrl: string | undefined;
  if (candidateUrl) {
    try {
      const u = new URL(candidateUrl);
      // Only first-party application URLs; this phase does not submit applications.
      if (u.protocol === "https:" && (u.hostname === "afii.eu" || u.hostname === "www.afii.eu")) applyUrl = u.toString();
    } catch { /* Invalid external links are ignored. */ }
  }
  return {
    id, title, company, country, city,
    department: str(obj.department), functionSbu: str(obj.functionSbu), industry: str(obj.industry), employmentType: str(obj.employmentType),
    workMode: str(obj.workMode), careerStage: str(obj.careerStage),
    experienceMin, experienceMax, summary: str(obj.summary, 1600),
    descriptionHtml: str(obj.descriptionHtml, 60000), applyUrl,
  };
}

// No vacancies are invented. Configure an approved HTTPS JSON feed in the server environment.
// The ERPNext adapter will be implemented only after its actual field schema is verified.
export async function loadPublishedCareers(): Promise<{jobs: CareerRole[]; configured: boolean; unavailable: boolean}> {
  if (erpReady()) return loadFromERP();
  const feedUrl = process.env.AFII_CAREERS_FEED_URL;
  if (!feedUrl) return {jobs: [], configured: false, unavailable: false};
  try {
    const parsed = new URL(feedUrl);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("Invalid feed URL");
    const response = await fetch(feedUrl, {cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: {"Accept": "application/json"}});
    if (!response.ok) throw new Error("Feed request failed");
    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > 1024 * 1024) throw new Error("Feed too large");
    const raw = await response.text();
    if (raw.length > 1024 * 1024) throw new Error("Feed too large");
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error("Expected array of jobs");
    const seen = new Set<string>();
    const jobs = data.slice(0, 500).map(parseJob).filter((j):j is CareerRole=> Boolean(j)).filter(j=>{
      if (seen.has(j.id)) return false;
      seen.add(j.id);
      return true;
    });
    return {jobs, configured: true, unavailable: false};
  } catch {
    // Fail closed. Do not log candidate data or credentials.
    return {jobs: [], configured: true, unavailable: true};
  }
}

// Produce a short role-specific summary without duplicating the entire About Us/JD.
// The original formatted HTML is separately preserved for the job-detail page.
function jobSummary(description: string): string {
  const text = sanitizeHtml(description.replace(/<\/(?:p|div|li|h[1-6])>/gi, " $&"),
    {allowedTags: [], allowedAttributes: {}}).replace(/\s+/g, " ").trim();
  const section = text.match(/Job Summary\s*[:–-]?\s*(.*?)(?=Roles\s*(?:&|and)\s*Responsibilities|Skills\s*(?:&|and)\s*Qualifications|Interview Process|$)/i);
  return (section?.[1]?.trim() || text).slice(0, 1600);
}

// Published ERP Job Openings only. Current Job Opening custom fields provide HR-owned metadata.
// Legacy environment overrides are only fallback for pre-custom-field records.
async function loadFromERP(): Promise<{jobs:CareerRole[];configured:boolean;unavailable:boolean}> {
  try {
    const overrides = JSON.parse(process.env.AFII_CAREERS_JOB_METADATA_JSON || "{}") as Record<string,Record<string,unknown>>;
    const query = new URLSearchParams({
      fields: JSON.stringify(["name","job_title","company","department","location","employment_type","description","status","publish","custom_country","custom_city","custom_minimum_experience_years","custom_maximum_experience_years","custom_work_mode","custom_function__sbu","custom_industry"]),
      filters: JSON.stringify([["status","=","Open"],["publish","=",1]]),
      limit_page_length: "100",
    });
    const response = await erpRequest(`/api/resource/Job%20Opening?${query}`);
    if (!response.ok) throw new Error("ERP published jobs unavailable");
    const result = await response.json() as {data?:ERPJob[]};
    if (!Array.isArray(result.data)) throw new Error("Invalid ERP response");
    const jobs = result.data.map(job => {
      const override = overrides[job.name] || {};
      return parseJob({
        published: job.status === "Open" && (job.publish === 1 || job.publish === true),
        id: job.name,
        title: job.job_title,
        company: job.company,
        country: job.custom_country || override.country,
        city: job.custom_city || override.city,
        department: job.department,
        employmentType: job.employment_type,
        workMode: job.custom_work_mode || override.workMode,
        functionSbu: job.custom_function__sbu,
        industry: job.custom_industry,
        careerStage: override.careerStage,
        experienceMin: job.custom_minimum_experience_years ?? override.experienceMin,
        experienceMax: job.custom_maximum_experience_years ?? override.experienceMax,
        summary: override.summary || jobSummary(String(job.description || "")),
        descriptionHtml: String(job.description || ""),
      });
    }).filter((j):j is CareerRole=>Boolean(j));
    return {jobs,configured:true,unavailable:false};
  } catch {
    return {jobs:[],configured:true,unavailable:true};
  }
}
