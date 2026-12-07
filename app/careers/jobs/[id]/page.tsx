import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadPublishedCareers } from "@/lib/afii-careers-feed";
import "../../careers.css";
import "../../opportunities/opportunities.css";
import "../jobs.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Job Details | AFII Careers",
  description: "View current opportunities with AFII and apply via the official careers portal.",
  robots: { index: false, follow: true },
};

export default async function JobDetails({params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  const feed = await loadPublishedCareers();
  const job = !feed.unavailable && feed.configured ? feed.jobs.find(j=>j.id===id) : undefined;
  if (!job) notFound();
  const link = `/careers/jobs/${encodeURIComponent(job.id)}/apply`;
  return <main className="afi-careers-root afi-careers-directory afi-job-detail">
    <div className="af-container">
      <nav className="afi-cd-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/careers">Careers</Link><span>/</span><Link href="/careers/opportunities">Opportunities</Link><span>/</span><span>{job.id}</span></nav>
      <div className="afi-job-top"><span className="afi-careers-eyebrow">AFII GLOBAL CAREERS · {job.id}</span><h1>{job.title}</h1><p>{job.company} · {job.city}, {job.country}</p>
      <div className="afi-cd-tags"><span>{job.department||"AFII"}</span><span>{job.employmentType||"Employment"}</span><span>{job.workMode||"On-site / hybrid as specified"}</span><span>{job.experienceMin}–{job.experienceMax} years</span></div>
      <Link href={link} className="afi-job-primary">Apply for this position →</Link></div>
      <div className="afi-job-columns"><article className="afi-job-panel"><h2>About this opportunity</h2><p>{job.summary}</p><p>The full job description, responsibilities, eligibility and screening questions will be provided by AFII HR when this vacancy is published. Please review the application requirements before submitting your details.</p><h2>Application process</h2><ol><li>Review the position and company details.</li><li>Complete the required candidate information and attach your CV.</li><li>Submit through the official AFII application channel once enabled.</li></ol></article><aside className="afi-job-panel"><h2>Position information</h2><dl><dt>Reference</dt><dd>{job.id}</dd><dt>Company</dt><dd>{job.company}</dd><dt>Location</dt><dd>{job.city}, {job.country}</dd><dt>Department</dt><dd>{job.department||"Not specified"}</dd><dt>Experience</dt><dd>{job.experienceMin}–{job.experienceMax} years</dd></dl><Link href={link} className="afi-job-primary">Apply now →</Link></aside></div>
    </div>
  </main>;
}
