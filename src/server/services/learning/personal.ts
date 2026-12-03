import { createHash, randomUUID } from 'node:crypto';
import { getDb, isClientDraftResumeId, saveResumeVersion, type DatabaseClient } from '../../db';
import { readVerifiedItem } from './catalog';
import { DAY } from './verification';
import { notifyUserPlanChanged } from './cacheRegistry';

export class LearningError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
export function field(value: unknown, label: string, max = 160): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[<>]/.test(value) ||
      [...value].some(c => c.charCodeAt(0) < 32)) throw new LearningError('Enter a valid ' + label + '.');
  return value.trim();
}
function civilDate(body: Input, now: string) {
  const date = field(body.completedOn, 'completion date', 10);
  const parsed = new Date(date + 'T00:00:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0,10) !== date) throw new LearningError('Enter a valid calendar date.');
  let today: string;
  try { today = new Intl.DateTimeFormat('en-CA', { timeZone: String(body.timeZone ?? 'UTC'), year:'numeric',month:'2-digit',day:'2-digit' }).format(new Date(now)); }
  catch { throw new LearningError('Invalid time zone.'); }
  if (date > today || body.attested !== true) throw new LearningError('Confirm completion and enter a date through today.');
  return date;
}
type Input = Record<string, unknown>;
const missing = () => new LearningError('Record unavailable.',404);
const conflict = () => new LearningError('This record changed. Refresh and review it again.',409);
async function lockOwner(tx: DatabaseClient, user: string) {
  const row = await tx.prepare('SELECT id FROM users WHERE id=? FOR UPDATE').get(user);
  if (!row) throw missing();
}
const availableItem = `CASE WHEN i.state='verified' AND s.enabled=1 AND s.approval='approved'
  AND s.policy_version=i.verified_policy_version AND s.expires_at>? AND i.last_success_at>? THEN 1 ELSE 0 END`;

export async function personalLibrary(db: DatabaseClient,user: string, options: { includeActivity?: boolean } = {}) {
  const now = Date.now();
  const tracking = await db.prepare(`SELECT t.*,i.title,i.state,p.name AS provider, ${availableItem} AS available FROM user_learning_tracking t
    JOIN external_learning_items i ON i.id=t.item_id JOIN learning_providers p ON p.id=i.provider_id
    JOIN learning_sources s ON s.id=i.source_id WHERE t.user_id=? ORDER BY t.updated_at DESC,t.id`)
    .all(new Date(now).toISOString(), new Date(now - 30 * DAY).toISOString(), user);
  const credentials = await db.prepare('SELECT * FROM user_external_credentials WHERE user_id=? ORDER BY completed_on DESC,id').all(user);
  return {
    tracking: tracking as {id:string;item_id:string;saved:number;revision:number;status:string|null;completed_on:string|null;notes:string|null;available:number;title:string;provider:string}[],
    credentials: credentials as {id:string;name:string;issuer:string;completed_on:string;withdrawn_at:string|null;revision:number;credential_url:string|null;credential_id:string|null}[],
    activity: options.includeActivity ? await readLearningActivity(db, user, now) : [],
  };
}

type LearningActivity = {
  item_id: string;
  title: string;
  provider: string;
  wishlisted_at: string | null;
  last_viewed_at: string | null;
  available: number;
};

async function readLearningActivity(db: DatabaseClient, user: string, now: number): Promise<LearningActivity[]> {
  return await db.prepare(`SELECT a.item_id,a.wishlisted_at,a.last_viewed_at,i.title,p.name AS provider,
    ${availableItem} AS available FROM user_learning_activity a
    JOIN external_learning_items i ON i.id=a.item_id JOIN learning_providers p ON p.id=i.provider_id
    JOIN learning_sources s ON s.id=i.source_id WHERE a.user_id=?
    ORDER BY COALESCE(a.last_viewed_at,'') DESC,a.item_id`)
    .all(new Date(now).toISOString(), new Date(now - 30 * DAY).toISOString(), user);
}

export async function changeLearningActivity(user: string, body: Input) {
  const itemId = field(body.itemId, 'item ID');
  const { action, wishlisted } = body;
  if (action !== 'view' && (action !== 'wishlist' || typeof wishlisted !== 'boolean')) {
    throw new LearningError('Choose a valid learning activity.');
  }
  return getDb().transaction(async tx => {
    await lockOwner(tx, user);
    const now = new Date().toISOString();
    if ((action === 'view' || wishlisted === true) && !(await readVerifiedItem(tx, itemId, 'GLOBAL', now))) {
      throw missing();
    }
    const previous = await tx.prepare('SELECT wishlisted_at,last_viewed_at FROM user_learning_activity WHERE user_id=? AND item_id=?')
      .get(user, itemId) as Pick<LearningActivity, 'wishlisted_at' | 'last_viewed_at'> | undefined;
    const wishlistDate = action === 'wishlist' ? wishlisted ? previous?.wishlisted_at ?? now : null : previous?.wishlisted_at ?? null;
    const viewDate = action === 'view' ? now : previous?.last_viewed_at ?? null;
    if (!wishlistDate && !viewDate) {
      await tx.prepare('DELETE FROM user_learning_activity WHERE user_id=? AND item_id=?').run(user, itemId);
    } else {
      await tx.prepare(`INSERT INTO user_learning_activity (user_id,item_id,wishlisted_at,last_viewed_at) VALUES (?,?,?,?)
        ON CONFLICT (user_id,item_id) DO UPDATE SET wishlisted_at=excluded.wishlisted_at,last_viewed_at=excluded.last_viewed_at`)
        .run(user, itemId, wishlistDate, viewDate);
    }
    return { ok: true };
  });
}
export async function changeTracking(user: string, body: Input) {
  const id=field(body.itemId,'item ID');
  return getDb().transaction(async tx => {
    await lockOwner(tx,user);
    const now=new Date().toISOString();
    const old=await tx.prepare('SELECT * FROM user_learning_tracking WHERE user_id=? AND item_id=?').get(user,id);
    if (old && body.revision != null && body.revision !== old.revision) throw conflict();
    if (!old && !(await readVerifiedItem(tx,id,'GLOBAL',now))) throw missing();
    let saved=old?.saved ?? 0, status=old?.status ?? null, started=old?.started_at ?? null;
    let completed=old?.completed_on ?? null, attested=old?.attested_at ?? null, notes=old?.notes ?? null;
    switch(body.action) {
      case 'save': saved=1; break;
      case 'unsave': saved=0; break;
      case 'start':
        if (status==='completed') throw new LearningError('Use the correction action to reopen completed learning.',409);
        status='in_progress'; started ??=now; break;
      case 'complete': {
        const date=civilDate(body,now);
        if (completed && completed!==date && body.revision!==old?.revision) throw conflict();
        if (date!==completed) attested=now;
        completed=date; status='completed'; break;
      }
      case 'notes': notes=body.notes ? field(body.notes,'note',500) : null; break;
      case 'reopen':
      case 'remove':
        if (!old || body.confirmed!==true || body.revision!==old.revision) throw conflict();
        await tx.prepare(`UPDATE user_external_credentials SET withdrawn_at=COALESCE(withdrawn_at,?),revision=revision+1,
          item_id=CASE WHEN ?=1 THEN NULL ELSE item_id END WHERE user_id=? AND item_id=?`)
          .run(now,body.action==='remove'?1:0,user,id);
        if (body.action==='remove') { saved=0; status=null; }
        else { status='in_progress'; started ??=now; }
        completed=null; attested=null; break;
      default: throw new LearningError('Unknown tracking action.');
    }
    if (!saved && !status) {
      await tx.prepare('DELETE FROM user_learning_tracking WHERE user_id=? AND item_id=?').run(user,id);
    } else if (!old || [saved,status,started,completed,attested,notes].some((v,i)=>v!==[old.saved,old.status,old.started_at,old.completed_on,old.attested_at,old.notes][i])) {
      if (old && body.revision!=null && body.revision!==old.revision) throw conflict();
      await tx.prepare(`INSERT INTO user_learning_tracking (id,user_id,item_id,saved,status,started_at,completed_on,attested_at,notes,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT (user_id,item_id) DO UPDATE SET saved=excluded.saved,status=excluded.status,
        started_at=excluded.started_at,completed_on=excluded.completed_on,attested_at=excluded.attested_at,notes=excluded.notes,
        updated_at=excluded.updated_at,revision=user_learning_tracking.revision+1`).run(randomUUID(),user,id,saved,status,started,completed,attested,notes,now);
    }
    notifyUserPlanChanged(user);
    return {ok:true};
  });
}
function privateUrl(value: unknown) {
  if (!value) return null;
  try { const u=new URL(field(value,'credential URL',2048)); if(u.protocol==='https:' && !u.username && !u.password) return u.href; } catch {}
  throw new LearningError('Enter an HTTPS credential URL.');
}
export async function recordCredential(user: string, body: Input) {
  return getDb().transaction(async tx=>{
    await lockOwner(tx,user);
    const now=new Date().toISOString();
    if(body.action==='withdraw'){
      if(body.confirmed!==true) throw new LearningError('Confirm withdrawal.');
      const result=await tx.prepare(`UPDATE user_external_credentials SET withdrawn_at=?,revision=revision+1
        WHERE id=? AND user_id=? AND withdrawn_at IS NULL AND revision=?`).run(now,field(body.id,'credential ID'),user,Number(body.revision));
      if(!result.changes) throw conflict();
      return {ok:true};
    }
    const date=civilDate(body,now), name=field(body.name,'certification name'), issuer=field(body.issuer,'issuing organization');
    const key=field(body.submissionKey,'submission key'), itemId=body.itemId ? field(body.itemId,'item ID') : null;
    const url=privateUrl(body.credentialUrl), code=body.credentialId ? field(body.credentialId,'credential ID') : null;
    const old=await tx.prepare('SELECT * FROM user_external_credentials WHERE user_id=? AND submission_key=?').get(user,key);
    if(old){
      if(old.withdrawn_at || old.name!==name || old.issuer!==issuer || old.completed_on!==date || old.item_id!==itemId ||
        old.credential_url!==url || old.credential_id!==code) throw conflict();
      return {id:old.id};
    }
    if(itemId){
      const tracked=await tx.prepare("SELECT completed_on FROM user_learning_tracking WHERE user_id=? AND item_id=? AND status='completed'").get(user,itemId);
      const item=await readVerifiedItem(tx,itemId,field(body.market??'GLOBAL','market',6),now);
      if(!tracked || !item?.offers.some(o=>['certificate','exam'].includes(o.credential) && o.terms?.issuer?.toLowerCase()===issuer.toLowerCase())) throw new LearningError('Linked credentials require completed learning and the documented issuing organization.');
    }
    const id=randomUUID();
    await tx.prepare(`INSERT INTO user_external_credentials
      (id,user_id,item_id,submission_key,name,issuer,completed_on,attested_at,credential_id,credential_url) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(id,user,itemId,key,name,issuer,date,now,code,url);
    notifyUserPlanChanged(user);
    return {id};
  });
}
export async function resumeCredential(user: string, body: Input) {
  const resumeId=field(body.resumeId,'résumé ID'), credentialId=field(body.id,'credential ID');
  if(isClientDraftResumeId(resumeId)) throw missing();
  return getDb().transaction(async tx=>{
    await lockOwner(tx,user);
    const credential=await tx.prepare(`SELECT c.* FROM user_external_credentials c WHERE c.user_id=? AND c.id=? AND c.withdrawn_at IS NULL
      AND (c.item_id IS NULL OR EXISTS(SELECT 1 FROM user_learning_tracking t WHERE t.item_id=c.item_id AND t.user_id=c.user_id AND t.status='completed'))`).get(user,credentialId);
    const resume=await tx.prepare('SELECT filename,resume_data FROM resumes WHERE user_id=? AND id=? FOR UPDATE').get(user,resumeId);
    if(!credential || !resume?.resume_data) throw missing();
    const data=JSON.parse(resume.resume_data);
    if(!data || typeof data!=='object' || (data.certifications!=null && !Array.isArray(data.certifications))) throw new LearningError('Open and save this résumé in the builder before adding a credential.',409);
    const entry={id:'external-'+credential.id,name:credential.name,issuer:credential.issuer,date:credential.completed_on,
      ...(credential.credential_id?{credentialId:credential.credential_id}:{}),...(credential.credential_url?{credentialUrl:credential.credential_url}:{})};
    const revision=createHash('sha256').update(JSON.stringify([user,resumeId,resume.resume_data,credential.id,credential.revision])).digest('hex');
    const exists=(data.certifications??[]).some((x:{id:string})=>x?.id===entry.id);
    if(body.action==='preview') return {entry,filename:resume.filename,revision,exists};
    if(body.action!=='insert' || body.confirmed!==true) throw new LearningError('Review and confirm the résumé entry first.');
    if(exists) return {inserted:false};
    if(body.revision!==revision) throw conflict();
    await saveResumeVersion(user,resumeId,data,'Before adding external credential');
    const updated={...data,lastUpdated:new Date().toISOString(),certifications:[...(data.certifications??[]),entry]};
    await saveResumeVersion(user,resumeId,updated,'Added self-reported external credential');
    const written=await tx.prepare('SELECT resume_data FROM resumes WHERE id=? AND user_id=?').get(resumeId,user);
    if(written?.resume_data!==JSON.stringify(updated)) throw conflict();
    return {inserted:true};
  });
}
