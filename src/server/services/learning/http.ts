import { getUserFromRequest } from '@/lib/userSession';
import { checkParseResumeRateLimit } from '@/lib/rateLimit';
import { LearningError } from './personal';

export async function learningRequest(req:Request, work:(user:string)=>Promise<unknown>) {
  try {
    const user=await getUserFromRequest(req);
    if(!user) throw new LearningError('Sign in to access learning.',401);
    if(req.method!=='GET'){
      const origin=req.headers.get('origin');
      if(origin){
        const target=new URL(req.url);
        // Next can canonicalize a loopback request URL to localhost. The HTTP Host retains the browser's authority.
        const authority=req.headers.get('host') ?? target.host;
        let from:URL;
        try{from=new URL(origin);}catch{throw new LearningError('Invalid request origin.',403);}
        if(from.host!==authority || !['http:','https:'].includes(from.protocol) || req.headers.get('sec-fetch-site')==='cross-site') throw new LearningError('Invalid request origin.',403);
      }
    }
    if(!(await checkParseResumeRateLimit('external-learning:'+user.id,req,{limit:120,windowMs:60_000})).allowed) throw new LearningError('Too many requests. Try again shortly.',429);
    return Response.json(await work(user.id),{headers:{'Cache-Control':'private, no-store'}});
  }catch(e){
    if(!(e instanceof LearningError)) console.error('[Learning] Request failed',e instanceof Error?e.name:'unknown');
    return Response.json({message:e instanceof LearningError?e.message:'Learning is temporarily unavailable.'},{status:e instanceof LearningError?e.status:500,headers:{'Cache-Control':'no-store'}});
  }
}
export async function learningBody(req:Request):Promise<Record<string,unknown>> {
  if(!req.headers.get('content-type')?.includes('application/json'))throw new LearningError('Send a JSON object.',415);
  const reader=req.body?.getReader();if(!reader)throw new LearningError('Missing request body.');
  let size=0;const decoder=new TextDecoder();let text='';
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;
    if(size>8192){await reader.cancel();throw new LearningError('Request too large.',413);}text+=decoder.decode(chunk.value,{stream:true});}
  try { const value=JSON.parse(text+decoder.decode());if(value && typeof value==='object' && !Array.isArray(value))return value; }catch{}
  throw new LearningError('Invalid request body.');
}
