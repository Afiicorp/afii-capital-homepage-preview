"use client";
import {useEffect,useRef,useState, type ChangeEvent, type FormEvent} from "react";
import Script from "next/script";
import type {AFIIQuestion} from "@/lib/afii-career-questions";

type Application = {firstName:string;lastName:string;email:string;phone:string;phoneCountryCode:string;country:string;city:string;preferredCity:string;dateOfBirth:string;gender:string;professionalStatus:string;education:string;institution:string;experience:string;currentEmployer:string;noticePeriod:string;linkedin:string;motivation:string;consent:boolean;declaration:boolean};
const blank:Application={firstName:"",lastName:"",email:"",phone:"",phoneCountryCode:"+91",country:"",city:"",preferredCity:"",dateOfBirth:"",gender:"",professionalStatus:"",education:"",institution:"",experience:"",currentEmployer:"",noticePeriod:"",linkedin:"",motivation:"",consent:false,declaration:false};
const MAX_FILE=3*1024*1024;
const dialCodes = [
  ["India", "+91"],["UAE", "+971"],["United Kingdom", "+44"],
  ["United States / Canada", "+1"],["Germany", "+49"],["Singapore", "+65"],
  ["Saudi Arabia", "+966"],["Qatar", "+974"],["Oman", "+968"],
  ["Bahrain", "+973"],["Kuwait", "+965"],["Australia", "+61"],
  ["France", "+33"],["Switzerland", "+41"]
] as const;
const formatPhone = (code:string,local:string) => `${code} ${local.trim()}`;

type TurnstileAPI = {render:(el:HTMLElement,opts:{sitekey:string;action:string;callback:(token:string)=>void;"expired-callback":()=>void;"error-callback":()=>void})=>string;remove:(id:string)=>void;reset:(id:string)=>void};
declare global {interface Window {turnstile?:TurnstileAPI}}
export default function CareersApplication({jobId,jobTitle,questions}:{jobId:string;jobTitle:string;questions:AFIIQuestion[]}) {
 const [data,setData]=useState<Application>(blank);
 const [answers,setAnswers]=useState<Record<string,string>>({});
 const setAnswer=(id:string,value:string)=>setAnswers(p=>({...p,[id]:value}));
 const customDone=questions.every(q=>!q.required || Boolean((answers[q.id]||"").trim()));
 const [file,setFile]=useState<File|null>(null);
 const [review,setReview]=useState(false);
 const [sending,setSending]=useState(false);
 const [result,setResult]=useState<{ok:boolean;message:string}|null>(null);
 const [fileError,setFileError]=useState("");
 const [widgetLoaded,setWidgetLoaded]=useState(false);
 const [turnstileToken,setTurnstileToken]=useState("");
 const widgetRef=useRef<HTMLDivElement|null>(null);
 const widgetIdRef=useRef<string|null>(null);
 const siteKey=process.env.NEXT_PUBLIC_AFII_TURNSTILE_SITE_KEY||"";
 useEffect(()=>{
   if(!review || !widgetLoaded || !siteKey || !widgetRef.current || !window.turnstile)return;
   setTurnstileToken("");
   const id=window.turnstile.render(widgetRef.current,{
     sitekey:siteKey,action:"career_apply",callback:setTurnstileToken,
     "expired-callback":()=>setTurnstileToken(""),
     "error-callback":()=>setTurnstileToken("")
   });
   widgetIdRef.current=id;
   return ()=>{try{window.turnstile?.remove(id)}catch{/* widget already disposed */}widgetIdRef.current=null;};
 },[review,widgetLoaded,siteKey]);
 const update=(key:keyof Application,value:string|boolean)=>setData(prev=>({...prev,[key]:value}));
 const upload=(event:ChangeEvent<HTMLInputElement>)=>{
   const selected=event.target.files?.[0]||null;
   if(!selected){setFile(null);setFileError("");return;}
   const extension=selected.name.split(".").pop()?.toLowerCase();
   if(!extension||extension!=="pdf"||(selected.type && selected.type!=="application/pdf")||selected.size>MAX_FILE||selected.size===0){
     setFile(null);setFileError("Please select a non-empty PDF file, up to 3 MB.");event.target.value="";return;
   }
   setFile(selected);setFileError("");
 };
 const stageDone = [
   Boolean(data.firstName.trim() && data.lastName.trim() && data.email.trim() && data.phoneCountryCode.trim() && data.phone.trim() && data.country.trim() && data.city.trim() && data.preferredCity.trim()),
   Boolean(data.education.trim() && data.institution.trim() && data.professionalStatus.trim() && data.experience !== "" && data.currentEmployer.trim() && data.noticePeriod.trim() && data.linkedin.trim()),
   Boolean(file && data.motivation.trim() && data.consent && data.declaration),
   ... (questions.length ? [customDone] : []),
 ];
 const completedSteps = stageDone.filter(Boolean).length;
 const stageNames = ["Candidate information", "Qualifications & experience", "Resume & declaration", ...(questions.length?["Position-specific questions"]:[])];
 const submit=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();if(!customDone)return;if(!file){setFileError("A PDF resume is required.");return;}setReview(true);};
 const send = async()=>{
   if(!file || sending || !turnstileToken) return;
   setSending(true);setResult(null);
   try {
     const body=new FormData();body.set("jobId",jobId);
     for(const [key,value] of Object.entries(data)) body.set(key,String(value));
     body.set("phone",formatPhone(data.phoneCountryCode,data.phone));
     body.set("resume",file);
     body.set("careerAnswers",JSON.stringify(answers));
     body.set("turnstileToken",turnstileToken);
     const response=await fetch("/api/careers/apply",{method:"POST",body});
     const payload=await response.json() as {ok?:boolean;error?:string;reference?:string};
     if(response.ok && payload.ok) setResult({ok:true,message:`Application submitted successfully. Your reference is ${payload.reference}.`});
     else setResult({ok:false,message:payload.error || "Submission unavailable. Please try again later."});
   } catch {setResult({ok:false,message:"Network error. Please check your connection."});}
   finally {setSending(false);setTurnstileToken("");if(widgetIdRef.current)try{window.turnstile?.reset(widgetIdRef.current)}catch{/* widget unavailable */}}
 };
 const input=(name:keyof Application,label:string,props:{type?:string;required?:boolean;placeholder?:string;maxLength?:number}={})=><label>{label}{props.required?" *":""}<input type={props.type||"text"} required={props.required} maxLength={props.maxLength||200} placeholder={props.placeholder} value={String(data[name])} onChange={e=>update(name,e.target.value)}/></label>;
 return <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onLoad={()=>setWidgetLoaded(true)}/><div className="afi-job-form-layout"><div className="afi-job-panel afi-job-form">
  {result&&<p role="status" className={result.ok?"afi-job-review":"afi-job-error"}>{result.message}</p>}
  {result?.ok ? <p>AFII HR will review your application. Please retain your reference number.</p> :
  (review?<div role="status" className="afi-job-review"><h2>Review your application</h2><p><strong>Job:</strong> {jobTitle} ({jobId})</p><p><strong>Name:</strong> {data.firstName} {data.lastName}</p><p><strong>Email:</strong> {data.email}</p><div className="afi-career-review-all" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))",columnGap:28,rowGap:9}}>
    {([
      ["First name",data.firstName],["Last name",data.lastName],["Email address",data.email],
      ["Phone with country code",formatPhone(data.phoneCountryCode,data.phone)],
      ["Country of residence",data.country],["Current city",data.city],["Preferred work city",data.preferredCity],
      ["Date of birth (optional)",data.dateOfBirth],["Gender (optional)",data.gender],
      ["Highest qualification",data.education],["University / institution",data.institution],
      ["Professional status",data.professionalStatus],["Relevant experience (years)",data.experience],["Current / most recent employer",data.currentEmployer],
      ["Notice period",data.noticePeriod],["LinkedIn / portfolio",data.linkedin],
      ["Resume PDF",file?.name||""],
    ] as [string,string][]).map(([label,value])=><p key={label} style={{overflowWrap:"anywhere",margin:"0 0 8px"}}><strong>{label}:</strong> {value||"Not provided"}</p>)}
    </div>
    <div style={{marginTop:16}}><strong>Why are you interested in this role?</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{data.motivation||"Not provided"}</p></div>
    {questions.length>0 && <div style={{marginTop:16}}><h3>Position-specific questions</h3>{questions.map(q=><p key={q.id} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><strong>{q.label}:</strong> {answers[q.id]||"Not provided"}</p>)}</div>}
    <p><strong>Privacy policy consent:</strong> {data.consent?"Confirmed":"Not confirmed"}</p>
    <p><strong>Declaration of accuracy:</strong> {data.declaration?"Confirmed":"Not confirmed"}</p>
    <p>Review all the information above before sending your application.</p>
    <div ref={widgetRef} aria-label="Security verification" />
    {!siteKey&&<p role="alert">Application verification is not configured.</p>}<div className="afi-career-review-actions" style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"14px",marginTop:"24px"}}><button type="button" className="afi-job-primary" onClick={()=>setReview(false)}>Edit details</button><button type="button" className="afi-job-primary" disabled={sending || !turnstileToken} onClick={send}>{sending?"Submitting...":"Submit application"}</button></div></div>
  : <form onSubmit={submit} className="afi-job-fields"><h2 id="afi-application-step-1">01 / Candidate information</h2><p>All fields marked * are required. Please check your information carefully.</p>
   <div className="afi-job-grid">{input("firstName","First name",{required:true})}{input("lastName","Last name",{required:true})}{input("email","Email address",{type:"email",required:true})}
   <label>Phone country code *<select required value={data.phoneCountryCode} onChange={e=>update("phoneCountryCode",e.target.value)}>{dialCodes.map(([country,code])=><option key={`${country}-${code}`} value={code}>{country} ({code})</option>)}</select></label>
   {input("phone","Mobile number (without country code)",{type:"tel",required:true,maxLength:20})}
   {input("country","Country of residence",{required:true})}{input("city","Current city",{required:true})}{input("preferredCity","Preferred work city",{required:true})}
   {input("dateOfBirth","Date of birth (optional)",{type:"date"})}
   <label>Gender (optional)<select value={data.gender} onChange={e=>update("gender",e.target.value)}><option value="">Prefer not to say</option><option value="Female">Female</option><option value="Male">Male</option><option value="Non-binary">Non-binary</option><option value="Self-describe">Prefer to self-describe</option></select></label></div>
   <h2 id="afi-application-step-2">02 / Qualifications and experience</h2><div className="afi-job-grid">{input("education","Highest qualification",{required:true})}{input("institution","University / institution",{required:true})}
   <label>Professional status *<select required value={data.professionalStatus} onChange={e=>{update("professionalStatus",e.target.value);if(e.target.value==="Fresher")update("currentEmployer","Not applicable - Fresher");else if(data.currentEmployer==="Not applicable - Fresher")update("currentEmployer","");}}><option value="">Select status</option><option value="Fresher">Fresher</option><option value="Experienced">Experienced</option></select></label>
   <label>Relevant experience (years) *<select value={data.experience} required onChange={e=>update("experience",e.target.value)}><option value="">Choose experience</option>{Array.from({length:51},(_,i)=>i/2).map(n=><option key={n} value={n}>{n} years</option>)}</select></label>{input("currentEmployer","Current / most recent employer",{required:true})}{input("noticePeriod","Notice period",{required:true})}{input("linkedin","LinkedIn / portfolio URL",{required:true,type:"url",maxLength:500,placeholder:"https://..."})}</div>
   <h2 id="afi-application-step-3">03 / Resume and statement</h2><label>Resume (PDF only, max 3 MB) *<input type="file" accept=".pdf,application/pdf" required onChange={upload}/></label>{fileError&&<p className="afi-job-error" role="alert">{fileError}</p>}
   <label>Why are you interested in this role? *<textarea required maxLength={1800} rows={5} value={data.motivation} onChange={e=>update("motivation",e.target.value)}/></label>
   <label className="afi-job-check"><input type="checkbox" checked={data.consent} required onChange={e=>update("consent",e.target.checked)}/><span>I have reviewed the <a href="/privacy-policy" target="_blank" rel="noreferrer">privacy policy</a> and consent to AFII processing my application data for recruitment.</span></label>
   <label className="afi-job-check"><input type="checkbox" checked={data.declaration} required onChange={e=>update("declaration",e.target.checked)}/><span>I confirm that the information I have entered is accurate.</span></label>
   {questions.length>0 && <section className="afi-career-custom-fields" aria-label="Position-specific questions">
     <h2 id="afi-application-step-4">04 / Position-specific questions</h2>
     <p>Please complete the questions selected by AFII HR for this position.</p>
     {questions.map(q=><label key={q.id}>{q.label}{q.required?" *":""}
       {q.type==="Long Text"?<textarea value={answers[q.id]||""} maxLength={1600} rows={4} required={q.required} onChange={e=>setAnswer(q.id,e.target.value)}/>
       :q.type==="Dropdown"||q.type==="Yes/No"?<select required={q.required} value={answers[q.id]||""} onChange={e=>setAnswer(q.id,e.target.value)}><option value="">Select an option</option>{(q.type==="Yes/No"?["Yes","No"]:q.options).map(o=><option key={o} value={o}>{o}</option>)}</select>
       :q.type==="Multiple Choice"?<span className="afi-custom-choices">{q.options.map(o=><span key={o} className="afi-custom-choice"><input type="checkbox" checked={(answers[q.id]||"").split("\n").includes(o)} onChange={e=>{const old=(answers[q.id]||"").split("\n").filter(Boolean);setAnswer(q.id,(e.target.checked?[...old,o]:old.filter(v=>v!==o)).join("\n"));}}/>{o}</span>)}{q.required&&!answers[q.id]&&<span className="afi-custom-hint">Select at least one option.</span>}</span>
       :<input type={q.type==="Number"?"number":q.type==="Date"?"date":q.type==="URL"?"url":"text"} maxLength={1600} required={q.required} value={answers[q.id]||""} onChange={e=>setAnswer(q.id,e.target.value)} />}
     </label>)}
   </section>}
   <button className="afi-job-primary" type="submit" disabled={!customDone}>Review application →</button>
  </form>)}
 </div>
 <aside className="afi-application-tracker" aria-label="Application progress">
   <div className="afi-application-tracker-inner">
     <h2>Application progress</h2>
     <p className="afi-application-count" role="status">{completedSteps} of {stageNames.length} sections complete</p>
     <div className="afi-application-meter" role="progressbar" aria-label="Required sections completed" aria-valuemin={0} aria-valuemax={stageNames.length} aria-valuenow={completedSteps}><span style={{width:`${completedSteps / stageNames.length * 100}%`}} /></div>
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
 </div></>;
}
