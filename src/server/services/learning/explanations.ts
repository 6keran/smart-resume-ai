import { GoogleGenAI } from '@google/genai';
import { PRIMARY_GEMINI_MODEL } from '../gemini';

type Evidence={key:string; reasons:string[]};
export function selectReasons(evidence:Evidence[],answer:unknown) {
  const selected=new Map<string,string>();
  if(!Array.isArray(answer))return selected;
  for(const choice of answer){
    const allowed=evidence.find(e=>e.key===choice?.key);
    if(allowed && allowed.reasons.includes(choice.reason)) selected.set(allowed.key,choice.reason);
  }
  return selected;
}
// Give the model only ordinal IDs and reviewed reason codes. All displayed facts come from the server.
export async function chooseExplanations(evidence:Evidence[]) {
  const key=process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if(!key || evidence.length===0)return new Map<string,string>();
  try{
    const ai=new GoogleGenAI({apiKey:key});
    const response=await ai.models.generateContent({model:PRIMARY_GEMINI_MODEL,
      contents:'Choose one supplied reason per item that best explains its career-learning value. Prioritize evidenced skill and practical fit. Return a JSON array of {key,reason}. '+JSON.stringify(evidence),
      config:{temperature:0,responseMimeType:'application/json',maxOutputTokens:500,abortSignal:AbortSignal.timeout(3500)}});
    return selectReasons(evidence,JSON.parse(response.text??'null'));
  }catch{return new Map<string,string>();}
}
