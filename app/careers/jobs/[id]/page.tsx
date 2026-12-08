import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadPublishedCareers } from "@/lib/afii-careers-feed";
import sanitizeHtml from "sanitize-html";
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
  const safeDescription = sanitizeHtml(job.descriptionHtml || "", {
    allowedTags: ["p","br","strong","b","em","i","u","h1","h2","h3","h4","h5","h6","ul","ol","li","a","blockquote","div","span","table","thead","tbody","tr","th","td"],
    allowedAttributes: {a:["href","title","target","rel"]},
    allowedSchemes: ["https","http","mailto"],
    transformTags: {
      a: (_tag, attrs) => ({tagName:"a", attribs:{...attrs, target:"_blank",rel:"noopener noreferrer"}}),
    },
    disallowedTagsMode: "discard",
  });
  return <main className="afi-careers-root afi-careers-directory afi-job-detail">
    <div className="af-container">
      <nav className="afi-cd-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/careers">Careers</Link><span>/</span><Link href="/careers/opportunities">Opportunities</Link><span>/</span><span>{job.id}</span></nav>
      <div className="afi-job-top"><span className="afi-careers-eyebrow">AFII GLOBAL CAREERS · {job.id}</span><h1>{job.title}</h1><p>{job.company} · {job.city}, {job.country}</p>
      <div className="afi-cd-tags">{job.functionSbu && <span>{job.functionSbu}</span>}{job.department && <span>{job.department}</span>}<span>{job.employmentType||"Employment"}</span><span>{job.workMode||"On-site / hybrid as specified"}</span><span>{job.experienceMin}–{job.experienceMax} years</span></div>
      <Link href={link} className="afi-job-primary">Apply for this position →</Link></div>
      <div className="afi-job-columns"><article className="afi-job-panel"><h2>Job description</h2>{safeDescription ? <div className="afi-job-jd" dangerouslySetInnerHTML={{__html:safeDescription}} /> : <p>{job.summary}</p>}<h2>Application process</h2><ol><li>Review the position and company details.</li><li>Complete the required candidate information and attach your CV.</li><li>Submit through the official AFII application channel once enabled.</li></ol></article><aside className="afi-job-panel"><h2>Position information</h2><dl><dt>Reference</dt><dd>{job.id}</dd><dt>Company</dt><dd>{job.company}</dd><dt>Location</dt><dd>{job.city}, {job.country}</dd><dt>Department</dt><dd>{job.department||"Not specified"}</dd>{job.functionSbu && <><dt>Function / SBU</dt><dd>{job.functionSbu}</dd></>}{job.industry && <><dt>Industry</dt><dd>{job.industry}</dd></>}<dt>Experience</dt><dd>{job.experienceMin}–{job.experienceMax} years</dd></dl><Link href={link} className="afi-job-primary">Apply now →</Link></aside></div>
    </div>
  </main>;
}
