"use client";
import {useState, type ChangeEvent, type FormEvent} from "react";

type Application = {firstName:string;lastName:string;email:string;phone:string;country:string;city:string;education:string;institution:string;experience:string;currentEmployer:string;noticePeriod:string;linkedin:string;motivation:string;consent:boolean;declaration:boolean};
const blank:Application={firstName:"",lastName:"",email:"",phone:"",country:"",city:"",education:"",institution:"",experience:"",currentEmployer:"",noticePeriod:"",linkedin:"",motivation:"",consent:false,declaration:false};
const MAX_FILE=5*1024*1024;
export default function CareersApplication({jobId,jobTitle}:{jobId:string;jobTitle:string}) {
 const [data,setData]=useState<Application>(blank);
 const [file,setFile]=useState<File|null>(null);
 const [review,setReview]=useState(false);
 const [sending,setSending]=useState(false);
 const [result,setResult]=useState<{ok:boolean;message:string}|null>(null);
 const [fileError,setFileError]=useState("");
 const update=(key:keyof Application,value:string|boolean)=>setData(prev=>({...prev,[key]:value}));
 const upload=(event:ChangeEvent<HTMLInputElement>)=>{
   const selected=event.target.files?.[0]||null;
   if(!selected){setFile(null);setFileError("");return;}
   const extension=selected.name.split(".").pop()?.toLowerCase();
   if(!extension||extension!=="pdf"||(selected.type && selected.type!=="application/pdf")||selected.size>MAX_FILE||selected.size===0){
     setFile(null);setFileError("Please select a non-empty PDF file, up to 5 MB.");event.target.value="";return;
   }
   setFile(selected);setFileError("");
 };
 const stageDone = [
   Boolean(data.firstName.trim() && data.lastName.trim() && data.email.trim() && data.phone.trim() && data.country.trim() && data.city.trim()),
   Boolean(data.education.trim() && data.experience !== ""),
   Boolean(file && data.consent && data.declaration),
 ];
 const completedSteps = stageDone.filter(Boolean).length;
 const stageNames = ["Candidate information", "Qualifications & experience", "Resume & declaration"];
 const submit=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();if(!file){setFileError("A PDF resume is required.");return;}setReview(true);};
 const send = async()=>{
   if(!file || sending) return;
   setSending(true);setResult(null);
   try {
     const body=new FormData();body.set("jobId",jobId);
     for(const [key,value] of Object.entries(data)) body.set(key,String(value));
     body.set("resume",file);
     const response=await fetch("/api/careers/apply",{method:"POST",body});
     const payload=await response.json() as {ok?:boolean;error?:string;reference?:string};
     if(response.ok && payload.ok) setResult({ok:true,message:`Application submitted successfully. Your reference is ${payload.reference}.`});
     else setResult({ok:false,message:payload.error || "Submission unavailable. Please try again later."});
   } catch {setResult({ok:false,message:"Network error. Please check your connection."});}
   finally {setSending(false);}
 };
 const input=(name:keyof Application,label:string,props:{type?:string;required?:boolean;placeholder?:string;maxLength?:number}={})=><label>{label}{props.required?" *":""}<input type={props.type||"text"} required={props.required} maxLength={props.maxLength||200} placeholder={props.placeholder} value={String(data[name])} onChange={e=>update(name,e.target.value)}/></label>;
 return <div className="afi-job-form-layout"><div className="afi-job-panel afi-job-form">
  {result&&<p role="status" className={result.ok?"afi-job-review":"afi-job-error"}>{result.message}</p>}
  {result?.ok ? <p>AFII HR will review your application. Please retain your reference number.</p> :
  (review?<div role="status" className="afi-job-review"><h2>Review your application</h2><p><strong>Job:</strong> {jobTitle} ({jobId})</p><p><strong>Name:</strong> {data.firstName} {data.lastName}</p><p><strong>Email:</strong> {data.email}</p><p><strong>City:</strong> {data.city}, {data.country}</p><p><strong>CV selected:</strong> {file?.name}</p><p>Check the information above before sending.</p><button type="button" className="afi-job-primary" onClick={()=>setReview(false)}>Edit details</button><button type="button" className="afi-job-primary" disabled={sending} onClick={send}>{sending?"Submitting...":"Submit application"}</button></div>
  : <form onSubmit={submit} className="afi-job-fields"><h2 id="afi-application-step-1">01 / Candidate information</h2><p>All fields marked * are required. Please check your information carefully.</p>
   <div className="afi-job-grid">{input("firstName","First name",{required:true})}{input("lastName","Last name",{required:true})}{input("email","Email address",{type:"email",required:true})}{input("phone","Phone with country code",{type:"tel",required:true,maxLength:32})}{input("country","Country of residence",{required:true})}{input("city","Current city",{required:true})}</div>
   <h2 id="afi-application-step-2">02 / Qualifications and experience</h2><div className="afi-job-grid">{input("education","Highest qualification",{required:true})}{input("institution","University / institution")}
   <label>Relevant experience (years) *<select value={data.experience} required onChange={e=>update("experience",e.target.value)}><option value="">Choose experience</option>{Array.from({length:51},(_,i)=>i/2).map(n=><option key={n} value={n}>{n} years</option>)}</select></label>{input("currentEmployer","Current / most recent employer")}{input("noticePeriod","Notice period")}{input("linkedin","LinkedIn / portfolio URL",{type:"url",maxLength:500,placeholder:"https://..."})}</div>
   <h2 id="afi-application-step-3">03 / Resume and statement</h2><label>Resume (PDF only, max 5 MB) *<input type="file" accept=".pdf,application/pdf" required onChange={upload}/></label>{fileError&&<p className="afi-job-error" role="alert">{fileError}</p>}
   <label>Why are you interested in this role?<textarea maxLength={1800} rows={5} value={data.motivation} onChange={e=>update("motivation",e.target.value)}/></label>
   <label className="afi-job-check"><input type="checkbox" checked={data.consent} required onChange={e=>update("consent",e.target.checked)}/><span>I have reviewed the <a href="/privacy-policy" target="_blank" rel="noreferrer">privacy policy</a> and consent to AFII processing my application data for recruitment.</span></label>
   <label className="afi-job-check"><input type="checkbox" checked={data.declaration} required onChange={e=>update("declaration",e.target.checked)}/><span>I confirm that the information I have entered is accurate.</span></label>
   <button className="afi-job-primary" type="submit">Review application →</button>
  </form>)}
 </div>
 <aside className="afi-application-tracker" aria-label="Application progress">
   <div className="afi-application-tracker-inner">
     <h2>Application progress</h2>
     <p className="afi-application-count" role="status">{completedSteps} of 3 sections complete</p>
     <div className="afi-application-meter" role="progressbar" aria-label="Required sections completed" aria-valuemin={0} aria-valuemax={3} aria-valuenow={completedSteps}><span style={{width:`${completedSteps / 3 * 100}%`}} /></div>
     <ol className="afi-application-stages">
       {stageNames.map((name,i)=><li key={name} className={stageDone[i] ? "is-complete" : "is-pending"}>
         <a href={`#afi-application-step-${i+1}`} aria-label={`${name}: ${stageDone[i] ? "complete" : "incomplete"}`}>
           <span className="afi-application-circle" aria-hidden="true">{stageDone[i] ? "\u2713" : i+1}</span>
           <span><strong>{name}</strong><small>{stageDone[i] ? "Complete" : "Incomplete"}</small></span>
         </a>
       </li>)}
     </ol>
     <p className="afi-application-hint">Progress updates as required fields are completed. Your information is submitted only after final confirmation.</p>
   </div>
 </aside>
 </div>;
}
