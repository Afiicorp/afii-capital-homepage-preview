import {NextRequest, NextResponse} from "next/server";
import {erpReady, erpRequest, getOpenPublishedJob} from "@/lib/afii-erp-server";
import {parseAFIIQuestions,validateAFIIAnswers} from "@/lib/afii-career-questions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX = 3 * 1024 * 1024;
const limit = new Map<string,{count:number;since:number}>();
function fail(message:string, status:number) {return NextResponse.json({ok:false,error:message},{status,headers:{"Cache-Control":"no-store"}});}
function str(data:FormData,key:string,max=200) {
  const v = data.get(key);
  return typeof v === "string" ? v.trim().slice(0,max) : "";
}
function probableType(buf:Uint8Array,name:string) {
  const lower=name.toLowerCase();
  if (lower.endsWith(".pdf")) return buf.length>=5 && [37,80,68,70,45].every((x,i)=>buf[i]===x);
  return false;
}
export async function POST(request:NextRequest) {
  if (!erpReady() || process.env.AFII_CAREERS_SUBMISSION_ENABLED!=="true") return fail("Applications are temporarily unavailable.",503);
  if (request.headers.get("content-length") && Number(request.headers.get("content-length"))>MAX+20000) return fail("Upload exceeds 3 MB.",413);
  const origin=request.headers.get("origin");
  if (!origin || !["https://afii.eu","https://www.afii.eu", ...(process.env.NODE_ENV==="development"?["http://localhost:3000","http://127.0.0.1:3000","http://localhost:3102","http://127.0.0.1:3102"]:[])].includes(origin)) return fail("Invalid request origin.",403);
  // Best-effort local protection only; deploy Cloudflare WAF/Turnstile before public launch.
  const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
  const now=Date.now(); if(limit.size>2000) limit.clear();
  const previous=limit.get(ip);
  const state=previous && now-previous.since<3600000 ? previous : {count:0,since:now};
  state.count++; limit.set(ip,state);
  if(state.count>5) return fail("Too many attempts. Try again later.",429);
  let data:FormData;
  try {data=await request.formData();} catch {return fail("Invalid form data.",400);}
  if(str(data,"website")) return fail("Invalid submission.",400);
  // Fail closed: a token must be verified server-side before any applicant is created.
  const turnstileSecret=process.env.AFII_TURNSTILE_SECRET_KEY;
  if(!turnstileSecret) return fail("Application verification is unavailable.",503);
  const turnstileToken=str(data,"turnstileToken",2048);
  if(!turnstileToken)return fail("Complete the security verification.",400);
  let verified=false;
  try {
    const body=new URLSearchParams({secret:turnstileSecret,response:turnstileToken});
    const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
      method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body,
      cache:"no-store",signal:AbortSignal.timeout(10000)
    });
    const verdict=await check.json() as {success?:boolean;hostname?:string;action?:string};
    verified=check.ok && verdict.success===true &&
      (verdict.hostname==="www.afii.eu" || verdict.hostname==="afii.eu") &&
      verdict.action==="career_apply";
  } catch {verified=false;}
  if(!verified)return fail("Security verification failed. Refresh and try again.",403);
  const jobId=str(data,"jobId",90), firstName=str(data,"firstName",100), lastName=str(data,"lastName",100);
  const email=str(data,"email",254).toLowerCase(),phone=str(data,"phone",32);
  const country=str(data,"country",100),city=str(data,"city",100);
  const preferredCity=str(data,"preferredCity",100),dateOfBirth=str(data,"dateOfBirth",10);
  const gender=str(data,"gender",40),professionalStatus=str(data,"professionalStatus",20);
  const education=str(data,"education",120), institution=str(data,"institution",150);
  const experience=str(data,"experience",20),currentEmployer=str(data,"currentEmployer",150);
  const noticePeriod=str(data,"noticePeriod",100),linkedin=str(data,"linkedin",500);
  const motivation=str(data,"motivation",1800);
  if (!jobId || !firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\+?[0-9\s().-]{7,32}$/.test(phone) || !country || !city || !preferredCity || !["Fresher","Experienced"].includes(professionalStatus) || !education || !institution || !currentEmployer || !noticePeriod || !linkedin || !motivation || !experience || !Number.isFinite(Number(experience)) || Number(experience)<0 || Number(experience)>50 || str(data,"consent")!=="true" || str(data,"declaration")!=="true") return fail("Please complete the required fields.",400);
  if(dateOfBirth){
    const d=new Date(`${dateOfBirth}T00:00:00.000Z`);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==dateOfBirth||d.getTime()>Date.now())return fail("Invalid date of birth.",400);
  }
  if(gender&&!(["Female","Male","Non-binary","Self-describe"].includes(gender)))return fail("Invalid gender option.",400);
  if(!/^\+\d{1,4}\s[0-9\s().-]{6,20}$/.test(phone))return fail("Enter a valid international phone number.",400);
  if (linkedin) {try {const u=new URL(linkedin); if(u.protocol!=="https:") return fail("LinkedIn URL must use HTTPS.",400);}catch{return fail("Invalid portfolio URL.",400);}}
  const cv=data.get("resume");
  if (!(cv instanceof File) || cv.size<1 || cv.size>MAX || !/\.pdf$/i.test(cv.name)) return fail("A PDF resume under 3 MB is required.",400);
  const bytes=new Uint8Array(await cv.arrayBuffer());
  if(!probableType(bytes,cv.name)) return fail("Resume does not match its file format.",400);
  // Publication state checked AGAIN on server at submission time.
  let job;
  try {job=await getOpenPublishedJob(jobId);} catch {return fail("Unable to verify job availability.",503);}
  if(!job) return fail("This position is not currently accepting applications.",409);
  const questions=parseAFIIQuestions(job.custom_afii_application_questions);
  let supplied:unknown;
  try {supplied=JSON.parse(str(data,"careerAnswers",80000)||"{}");}
  catch {return fail("Invalid position-specific answers.",400);}
  const checked=validateAFIIAnswers(questions,supplied);
  if(!checked.ok)return fail("Please complete the required position-specific questions.",400);
  const statement=[motivation,"",`Residence: ${city}, ${country}`,`Preferred work city: ${preferredCity}`,`Date of birth: ${dateOfBirth || "Not provided"}`,`Gender: ${gender || "Not provided"}`,`Professional status: ${professionalStatus}`,`Education: ${education}`,`Institution: ${institution}`,`Experience: ${experience} years`, `Current employer: ${currentEmployer}`,`Notice period: ${noticePeriod}`,`Portfolio: ${linkedin}`].filter(Boolean).join("\n").slice(0,4500);
  // Best-effort duplicate check before create; a concurrent-request uniqueness
  // constraint is still required before the public launch.
  try {
    const filters=JSON.stringify([["email_id","=",email],["job_title","=",job.name]]);
    const url=`/api/resource/Job%20Applicant?fields=${encodeURIComponent(JSON.stringify(["name"]))}&filters=${encodeURIComponent(filters)}&limit_page_length=1`;
    const dup=await erpRequest(url);
    if(!dup.ok)return fail("Applicant duplication check unavailable.",503);
    const found=await dup.json() as {data?:{name:string}[]};
    if((found.data?.length||0)>0)return fail("An application for this position already exists. Please contact AFII HR rather than applying again.",409);
  } catch {return fail("Unable to verify existing applications.",503);}
  let applicantName:string;
  try {
    const created=await erpRequest("/api/resource/Job%20Applicant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({applicant_name:`${firstName} ${lastName}`,email_id:email,phone_number:phone,job_title:job.name,cover_letter:statement,status:"Open",
      // Structured V10 fields (production metadata + MariaDB columns verified 10/10).
      custom_afii_residence_country:country,
      custom_afii_current_city:city,
      custom_afii_preferred_city:preferredCity,
      custom_afii_professional_status:professionalStatus,
      custom_afii_highest_qualification:education,
      custom_afii_institution:institution,
      custom_afii_experience_years:Number(experience),
      custom_afii_current_employer:currentEmployer,
      custom_afii_notice_period:noticePeriod,
      custom_afii_portfolio_url:linkedin,
      ...(checked.rows.length?{custom_afii_question_responses:checked.rows}: {})})});
    if(!created.ok) return fail("Application could not be saved. Please contact AFII recruitment.",502);
    const json=await created.json() as {data?:{name?:string}};
    if(!json.data?.name) return fail("Applicant record status could not be confirmed. Contact AFII HR before retrying.",502);
    applicantName=json.data.name;
  } catch {return fail("Application could not be saved. Please try again later.",502);}
  try {
    const form=new FormData();
    form.set("file",new Blob([bytes],{type:"application/pdf"}),cv.name.replace(/[^a-zA-Z0-9_.-]/g,"_").slice(-100));
    form.set("doctype","Job Applicant");form.set("docname",applicantName);form.set("is_private","1");
    const result=await erpRequest("/api/method/upload_file",{method:"POST",body:form});
    if(!result.ok) throw new Error("Attachment rejected");
    const info=await result.json() as {message?:{is_private?:number|boolean;attached_to_doctype?:string;attached_to_name?:string}};
    if(!(info.message?.is_private === 1 || info.message?.is_private === true) || info.message.attached_to_doctype!=="Job Applicant" || info.message.attached_to_name!==applicantName) throw new Error("Private attachment not verified");
  } catch {
    // The applicant exists; do not encourage blind retries that create duplicates.
    return NextResponse.json({ok:false,partial:true,reference:applicantName,error:"Applicant details were saved, but the resume attachment needs HR verification. Contact AFII recruitment with your reference; do not resubmit."},{status:502,headers:{"Cache-Control":"no-store"}});
  }
  return NextResponse.json({ok:true,reference:applicantName},{status:201,headers:{"Cache-Control":"no-store"}});
}
