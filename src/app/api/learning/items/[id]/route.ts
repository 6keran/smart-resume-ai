import { getDb } from '@/server/db';
import { learningRequest } from '@/server/services/learning/http';
import { LearningError } from '@/server/services/learning/personal';
import { readVerifiedItem } from '@/server/services/learning/catalog';
import { importPilot } from '@/server/services/learning/providers/pilot';
export function GET(req:Request,ctx:{params:Promise<{id:string}>}){return learningRequest(req,async()=>{
  const db=getDb();await importPilot(db);const id=(await ctx.params).id;
  const item=await readVerifiedItem(db,id,(new URL(req.url).searchParams.get('market')||'GLOBAL').toUpperCase());
  if(!item)throw new LearningError('This offering is unavailable or awaits a new source check.',404);
  const facets=await db.prepare('SELECT facet_type,facet_key FROM learning_item_facets WHERE item_id=? ORDER BY facet_type,facet_key').all(id);
  return {...item,facets};
});}
