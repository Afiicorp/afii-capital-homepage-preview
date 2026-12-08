"use client";
import {useEffect, useMemo, useState} from "react";
import type {CareerRole} from "@/lib/afii-careers-feed";

type Filters = {query:string;company:string;country:string;city:string;department:string;functionSbu:string;industry:string;designation:string;employmentType:string;workMode:string;careerStage:string;experience:string;sort:string};
const initial: Filters = {query:"",company:"",country:"",city:"",department:"",functionSbu:"",industry:"",designation:"",employmentType:"",workMode:"",careerStage:"",experience:"",sort:"title"};
type Field = Exclude<keyof Filters,"query"|"experience"|"sort">;
const fields: {key:Field; label:string}[] = [
  {key:"country",label:"Country"}, {key:"city",label:"City"},
  {key:"company",label:"AFII company"}, {key:"designation",label:"Designation"},
  {key:"department",label:"Department"}, {key:"functionSbu",label:"Function / SBU"}, {key:"industry",label:"Industry"}, {key:"employmentType",label:"Employment type"},
  {key:"workMode",label:"Working arrangement"}, {key:"careerStage",label:"Career stage"},
];
const clean = (v: string) => v.trim();
export default function CareersDirectory({jobs,configured,unavailable}:{jobs:CareerRole[];configured:boolean;unavailable:boolean}) {
  const [filters,setFilters] = useState<Filters>(initial);
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    const url = new URL(window.location.href);
    const next = {...initial};
    for (const k of Object.keys(initial) as (keyof Filters)[]) next[k] = clean(url.searchParams.get(k)||initial[k]);
    setFilters(next);setReady(true);
  },[]);
  useEffect(()=>{
    if (!ready) return;
    const url = new URL(window.location.href);
    for (const k of Object.keys(initial) as (keyof Filters)[]) {
      if (filters[k] && filters[k] !== initial[k]) url.searchParams.set(k, filters[k]);
      else url.searchParams.delete(k);
    }
    window.history.replaceState(null,"",url.pathname+url.search+url.hash);
  },[filters,ready]);
  const set = (key:keyof Filters,value:string) => setFilters(previous=>({...previous,[key]:value,...(key==="country"?{city:""}:{})}));
  const options = (key:Field) => Array.from(new Set(jobs.filter(j=>key!=="city"||!filters.country||j.country===filters.country).map(j=>key==="designation"?j.title:j[key]).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  const countriesCities = useMemo(()=>options("city"),[jobs,filters.country]);
  useEffect(()=>{if (ready && filters.city && !countriesCities.includes(filters.city)) set("city","");},[ready,countriesCities,filters.city]);
  const result = useMemo(()=>jobs.filter(j=>{
    const q = filters.query.toLowerCase();
    if(q && ![j.title,j.company,j.city,j.country,j.department,j.functionSbu,j.industry,j.summary,j.id].join(" ").toLowerCase().includes(q)) return false;
    for (const field of fields) if (filters[field.key] && (field.key==="designation"?j.title:j[field.key])!==filters[field.key]) return false;
    if (filters.experience !== "") {
      const exp = Number(filters.experience);
      if (!Number.isFinite(exp) || exp < j.experienceMin || exp > j.experienceMax) return false;
    }
    return true;
  }).sort((a,b)=>filters.sort==="country"?a.country.localeCompare(b.country):a.title.localeCompare(b.title)),[jobs,filters]);
  return <main className="afi-careers-root afi-careers-directory">
    <div className="af-container">
      <nav className="afi-cd-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/careers">Careers</a><span>/</span><span>Opportunities</span></nav>
      <div className="afi-cd-heading"><span className="afi-careers-eyebrow">AFII GLOBAL CAREERS</span><h1>Explore career <em>opportunities.</em></h1><p>Search available positions by business area, location and experience. Only approved published openings appear here.</p></div>
      <div className="afi-cd-layout">
        <aside className="afi-cd-sidebar" aria-label="Opportunity filters"><h2>Refine your search</h2>
          <label>Search jobs<input type="search" placeholder="Position, keyword or reference" value={filters.query} onChange={e=>set("query",e.target.value)}/></label>
          {fields.map(f=><label key={f.key}>{f.label}<select value={filters[f.key]} onChange={e=>set(f.key,e.target.value)}><option value="">All</option>{options(f.key).map(x=><option value={x} key={x}>{x}</option>)}</select></label>)}
          <label>Years of experience<select value={filters.experience} onChange={e=>set("experience",e.target.value)}><option value="">Any experience</option>{Array.from({length:51},(_,i)=>i/2).map(n=><option key={n} value={n}>{n} years</option>)}</select></label>
          <button type="button" onClick={()=>setFilters(initial)} className="afi-cd-clear">Clear all filters</button>
        </aside>
        <section className="afi-cd-results" aria-live="polite"><div className="afi-cd-resulthead"><h2>{unavailable?"Job feed unavailable":`${result.length} ${result.length===1?"opportunity":"opportunities"}`}</h2><label>Sort by <select value={filters.sort} onChange={e=>set("sort",e.target.value)}><option value="title">Job title A–Z</option><option value="country">Country A–Z</option></select></label></div>
          {unavailable?<div className="afi-cd-empty"><h3>Opportunities temporarily unavailable</h3><p>The careers feed could not be reached. Please check again later.</p></div>
          : result.length ? result.map(job=><article className="afi-cd-job" key={job.id}><span className="afi-cd-reference">{job.id} · {job.functionSbu || "AFII"}{job.department && ` · ${job.department}`}</span><h3>{job.title}</h3><p className="afi-cd-summary">{job.summary}</p><div className="afi-cd-tags"><span>{job.company}</span><span>{job.city}, {job.country}</span>{job.employmentType&&<span>{job.employmentType}</span>}{job.workMode&&<span>{job.workMode}</span>}<span>{job.experienceMin}–{job.experienceMax} years</span></div><a href={`/careers/jobs/${encodeURIComponent(job.id)}`} className="afi-cd-apply">View role &amp; apply →</a></article>)
          : <div className="afi-cd-empty"><h3>{jobs.length?"No matching opportunities":"No published vacancies currently listed"}</h3><p>{jobs.length?"Try resetting your filters to see other available positions.":configured?"Approved positions will appear here when AFII HR publishes them.":"The opportunities directory is ready. AFII HR job-feed integration has not been configured yet."}</p>{jobs.length>0&&<button type="button" onClick={()=>setFilters(initial)} className="afi-cd-clear">Reset filters</button>}</div>}
          <p className="afi-cd-note">AFII never requests recruitment fees or security deposits. Applications will only be accepted through verified official channels.</p>
        </section>
      </div>
    </div>
  </main>;
}
