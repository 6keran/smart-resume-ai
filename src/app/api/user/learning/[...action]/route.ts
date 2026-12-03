import { randomUUID } from 'node:crypto';
import { getDb } from '@/server/db';
import { learningRequest,learningBody } from '@/server/services/learning/http';
import { changeLearningActivity,changeTracking,recordCredential,resumeCredential,personalLibrary,LearningError,field } from '@/server/services/learning/personal';
import { searchLearning } from '@/server/services/learning/recommendations';
import { generateCareerLearningPlan } from '@/server/services/learning/careerEngine';
import { readVerifiedItem } from '@/server/services/learning/catalog';
type Context={params:Promise<{action:string[]}>};
export function GET(req:Request,ctx:Context){return learningRequest(req,async user=>{
  const {action}=await ctx.params;const params=new URL(req.url).searchParams;
  if(action.length===1 && action[0]==='plan')return generateCareerLearningPlan(user,{market:params.get('market')||'GLOBAL',includeCompleted:params.get('includeCompleted')==='1'});
  if(action.length===1 && action[0]==='recommendations'){
    if(params.get('mode')==='career')return generateCareerLearningPlan(user,{market:params.get('market')||'GLOBAL',includeCompleted:params.get('includeCompleted')==='1'});
    return searchLearning(user,params,true);
  }
  if(action.length===1 && ['tracking','credentials','library'].includes(action[0]))return personalLibrary(getDb(),user,{includeActivity:action[0]==='library'});
  throw new LearningError('Unknown learning resource.',404);
});}
export function POST(req:Request,ctx:Context){return learningRequest(req,async user=>{
  const path=(await ctx.params).action.join('/'),body=await learningBody(req);
  if(path==='tracking')return changeTracking(user,body);
  if(path==='activity')return changeLearningActivity(user,body);
  if(path==='credentials')return recordCredential(user,body);
  if(path==='credentials/resume')return resumeCredential(user,body);
  if(path==='reports'){
    const db=getDb(),id=field(body.itemId,'item ID'),reason=field(body.reason,'reason');
    if(!['link','price','eligibility','other'].includes(reason))throw new LearningError('Select a report reason.');
    if(!(await readVerifiedItem(db,id,'GLOBAL')))throw new LearningError('Item unavailable.',404);
    await db.prepare('INSERT INTO learning_item_reports (id,user_id,item_id,reason,note,created_at) VALUES (?,?,?,?,?,?)')
      .run(randomUUID(),user,id,reason,body.note?field(body.note,'report note',500):null,new Date().toISOString());
    return {ok:true};
  }
  throw new LearningError('Unknown learning action.',404);
});}
