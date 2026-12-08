import type { Metadata } from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {loadPublishedCareers} from "@/lib/afii-careers-feed";
import CareersApplication from "@/components/careers-application";
import {erpReady,getOpenPublishedJob} from "@/lib/afii-erp-server";
import {parseAFIIQuestions} from "@/lib/afii-career-questions";
import "../../../careers.css";
import "../../../opportunities/opportunities.css";
import "../../jobs.css";

export const dynamic = "force-dynamic";
export const metadata:Metadata = {title:"Apply for a Job | AFII Careers",robots:{index:false,follow:false}};
export default async function ApplyPage({params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 const feed=await loadPublishedCareers();
 const job = !feed.unavailable && feed.configured ? feed.jobs.find(j=>j.id===id):undefined;
 if(!job) notFound();
 // Fail closed: never publish configurable questions from an unverified job.
 const erpJob = erpReady() ? await getOpenPublishedJob(job.id) : null;
 const questions = parseAFIIQuestions(erpJob?.custom_afii_application_questions);
 return <main className="afi-careers-root afi-careers-directory afi-job-detail"><div className="af-container">
  <nav className="afi-cd-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/careers">Careers</Link><span>/</span><Link href="/careers/opportunities">Opportunities</Link><span>/</span><Link href={`/careers/jobs/${encodeURIComponent(job.id)}`}>{job.id}</Link><span>/</span><span>Apply</span></nav>
  <div className="afi-job-top"><span className="afi-careers-eyebrow">AFII · JOB APPLICATION</span><h1>Apply for <em>{job.title}</em></h1><p>{job.company} · {job.city}, {job.country} · Reference {job.id}</p></div>
  <CareersApplication jobId={job.id} jobTitle={job.title} questions={questions}/>
 </div></main>;
}
