export type AFIIQuestionType = "Short Text" | "Long Text" | "Number" | "Yes/No" | "Dropdown" | "Multiple Choice" | "Date" | "URL";
export type AFIIQuestion = {id:string;label:string;type:AFIIQuestionType;required:boolean;options:string[]};
const types = new Set<string>(["Short Text","Long Text","Number","Yes/No","Dropdown","Multiple Choice","Date","URL"]);
type RawQuestion = {name?:unknown;question_label?:unknown;answer_type?:unknown;answer_options?:unknown;is_required?:unknown;enabled?:unknown;idx?:unknown};
export function parseAFIIQuestions(raw:unknown):AFIIQuestion[]{
  if(!Array.isArray(raw)) return [];
  const seen=new Set<string>();
  return (raw as RawQuestion[]).filter(q=>q && typeof q==="object" && (q.enabled===1 || q.enabled===true))
  .sort((a,b)=>Number(a.idx||0)-Number(b.idx||0)).slice(0,30).flatMap(q=>{
    const id=typeof q.name==="string"?q.name:"";
    const label=typeof q.question_label==="string"?q.question_label.trim().slice(0,200):"";
    const type=typeof q.answer_type==="string"?q.answer_type:"";
    if(!/^[A-Za-z0-9-]{1,140}$/.test(id)||!label||!types.has(type)||seen.has(id))return [];
    const options=typeof q.answer_options==="string"?Array.from(new Set(q.answer_options.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))).slice(0,30):[];
    if((type==="Dropdown"||type==="Multiple Choice") && options.length<2)return [];
    seen.add(id);
    return [{id,label,type:type as AFIIQuestionType,required:q.is_required===1||q.is_required===true,options}];
  });
}
export function validateAFIIAnswers(questions:AFIIQuestion[],raw:unknown):{ok:true;rows:{question_id:string;question_label:string;answer_type:string;answer_text:string}[]}|{ok:false}{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return {ok:false};
  const answers=raw as Record<string,unknown>;
  if(Object.keys(answers).length>questions.length||Object.keys(answers).some(k=>!questions.some(q=>q.id===k)))return {ok:false};
  const rows:{question_id:string;question_label:string;answer_type:string;answer_text:string}[]=[];
  for(const q of questions){
    const v=answers[q.id];
    if(v!==undefined && typeof v!=="string")return {ok:false};
    const answer=(v||"").trim();
    if(q.required&&!answer)return {ok:false};
    if(answer.length>1600)return {ok:false};
    if(!answer)continue;
    if(q.type==="Number"&&(!/^-?\d+(\.\d+)?$/.test(answer)||!Number.isFinite(Number(answer))))return {ok:false};
    if(q.type==="Yes/No"&&!["Yes","No"].includes(answer))return {ok:false};
    if(q.type==="Dropdown"&&!q.options.includes(answer))return {ok:false};
    if(q.type==="Multiple Choice"&&(answer.split("\n").length>q.options.length||answer.split("\n").some(v=>!q.options.includes(v))))return {ok:false};
    if(q.type==="URL"){try{let u=new URL(answer);if(u.protocol!=="https:")return {ok:false};}catch{return {ok:false};}}
    if(q.type==="Date"&&!/^\d{4}-\d{2}-\d{2}$/.test(answer))return {ok:false};
    rows.push({question_id:q.id,question_label:q.label,answer_type:q.type,answer_text:answer});
  }
  return {ok:true,rows};
}
