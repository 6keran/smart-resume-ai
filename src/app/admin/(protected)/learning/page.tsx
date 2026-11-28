import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getDb, logAuditEvent, verifyAdminTokenAsync } from '@/server/db';
import { publishObservation } from '@/server/services/learning/catalog';
import { approveSource, boundedText, parsePolicy } from '@/server/services/learning/sourcePolicy';
import { notifyCatalogChanged } from '@/server/services/learning/cacheRegistry';
import { buildLearningCoverageReport } from '@/server/services/learning/coverageReport';
import type { CourseObservation } from '@/server/services/learning/providers';
import { Button } from '@/components/ui/Button';

async function reviewer() {
  const session=await verifyAdminTokenAsync((await cookies()).get('sra_admin_session')?.value);
  if(!session) redirect('/admin/login');
  return session.sub;
}
async function review(form:FormData) {
  'use server';
  const actor=await reviewer(), now=new Date().toISOString();
  const action=form.get('action'),id=boundedText(form.get('id'),160),reason=boundedText(form.get('reason'),300);
  if(form.get('confirm')!=='on') throw Error('Confirmation required.');
  await getDb().transaction(async tx=>{
    if(action==='resolve'){
      const result=await tx.prepare("UPDATE learning_item_reports SET status='resolved',reviewed_at=? WHERE id=? AND status<>'resolved'").run(now,id);
      if(!result.changes)throw Error('Report changed.');
    }else if(action==='suspend' || action==='resume'){
      const result=await tx.prepare("UPDATE learning_sources SET enabled=? WHERE id=? AND approval='approved' AND (expires_at>? OR ?=0)").run(action==='resume'?1:0,id,now,action==='resume'?1:0);
      if(!result.changes)throw Error('Source requires a new rights review.');
    }else if(action==='rights'){
      const raw=form.get('policy');
      if(typeof raw!=='string' || raw.length>6000) throw Error('Provide the reviewed source policy.');
      const version=Number(form.get('version'));
      const policy=parsePolicy(raw,now);
      const expiry=new Date(String(form.get('expiresOn'))+'T00:00:00Z').toISOString();
      if(!await approveSource(tx,id,version,policy,expiry,now)) throw Error('Source policy changed. Review again.');
    }else if(action==='publish'){
      const src=await tx.prepare("SELECT s.*,p.name FROM learning_sources s JOIN learning_providers p ON p.id=s.provider_id WHERE s.id=? AND s.enabled=1 AND s.approval='approved' AND s.expires_at>?"+(tx.isPostgres?' FOR UPDATE':'' )).get(id,now);
      if(!src)throw Error('Source review unavailable or expired.');
      const json=form.get('observation');
      if(typeof json!=='string' || json.length>16000) throw Error('Invalid observation.');
      const item=JSON.parse(json) as CourseObservation;
      await publishObservation(tx,{id,providerId:src.provider_id,providerName:src.name,method:'reviewed_import',version:src.policy_version,policy:parsePolicy(src.policy_json,now)},item,now);
    }else throw Error('Unknown review action.');
    await logAuditEvent({eventType:'LEARNING_REVIEW',actorType:'ADMIN',actorId:actor,description:'Learning catalog review',metadata:{action,id,reason}},tx,true);
  });
  notifyCatalogChanged();
  revalidatePath('/admin/learning');
}
const box='reference-panel p-5 border border-[var(--border-color)] rounded-xl space-y-3';
function ConfirmFields(){return <><label className="block">Reason <input required name="reason" maxLength={300} className="border rounded p-2"/></label>
  <label className="block"><input name="confirm" type="checkbox" required/> I reviewed the evidence and confirm this change.</label><Button type="submit">Apply review</Button></>;}
export default async function ReviewPage(){
  await reviewer(); const db=getDb();
  const [coverage, sources, counts, jobs, reports, observations] = await Promise.all([
    buildLearningCoverageReport(db),
    db.prepare('SELECT s.*,p.name FROM learning_sources s JOIN learning_providers p ON p.id=s.provider_id ORDER BY p.name').all() as Promise<{id:string;name:string;enabled:number;approval:string;entry_url:string;expires_at:string;last_success_at?:string;policy_json:string;policy_version:number}[]>,
    db.prepare('SELECT source_id,state,COUNT(*) AS n FROM external_learning_items GROUP BY source_id,state').all() as Promise<{source_id:string;state:string;n:number}[]>,
    db.prepare('SELECT source_id,status,attempts,page_count,last_outcome,due_at FROM learning_discovery_jobs ORDER BY due_at DESC').all() as Promise<{source_id:string;status:string;attempts:number;page_count:number;last_outcome:string|null;due_at:string}[]>,
    db.prepare("SELECT r.id,r.reason,r.note,i.title FROM learning_item_reports r JOIN external_learning_items i ON i.id=r.item_id WHERE r.status<>'resolved' ORDER BY r.created_at").all() as Promise<{id:string;reason:string;note:string;title:string}[]>,
    db.prepare('SELECT candidate_url,claim_group,locator,checked_at,outcome,facts_json FROM learning_verification_events ORDER BY checked_at DESC,id LIMIT 60').all() as Promise<{candidate_url:string;claim_group:string;locator:string;checked_at:string;outcome:string;facts_json:string}[]>,
  ]);
  const bySourceCounts=new Map<string,Record<string,number>>();
  for(const row of counts){const cur=bySourceCounts.get(row.source_id)??{};cur[row.state]=Number(row.n);bySourceCounts.set(row.source_id,cur);}
  const latestJob=new Map<string,typeof jobs[number]>();
  for(const j of jobs){if(!latestJob.has(j.source_id))latestJob.set(j.source_id,j);}
  return <div className="p-5 space-y-6 max-w-6xl">
    <div>
      <h1 className="text-2xl font-semibold">Learning catalog coverage &amp; review</h1>
      <p className="text-sm text-[var(--text-secondary)] mt-1">
        Measured multi-discipline catalog coverage, fee/certificate verification counts, source health, and restricted external origins.
      </p>
    </div>

    <section className={`${box} bg-white`} aria-label="Discovery coverage report">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Discovery coverage summary</h2>
        <span className="text-xs text-[var(--text-secondary)]">
          Last successful discovery: {coverage.totals.lastSuccessfulDiscovery ? coverage.totals.lastSuccessfulDiscovery.slice(0, 10) : 'Not recorded'}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Active providers</p>
          <p className="text-xl font-semibold">{coverage.totals.activeProviders}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Indexed offerings</p>
          <p className="text-xl font-semibold">{coverage.totals.indexedOfferings}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Disciplines represented</p>
          <p className="text-xl font-semibold">{coverage.totals.disciplinesRepresented} / {coverage.totals.totalTaxonomyDisciplines}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Failed / paused sources</p>
          <p className="text-xl font-semibold">{coverage.totals.failedOrPausedSources}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Verified free courses</p>
          <p className="text-xl font-semibold">{coverage.totals.verifiedFreeCourses}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Verified free certificates</p>
          <p className="text-xl font-semibold">{coverage.totals.verifiedFreeCertificates}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Paid certs / exams</p>
          <p className="text-xl font-semibold">{coverage.totals.paidCertificationsOrExams}</p>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Unknown cert info</p>
          <p className="text-xl font-semibold">{coverage.totals.unknownCertificateInfo}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 pt-2">
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3 space-y-2">
          <h3 className="text-sm font-semibold">Pricing &amp; certificate classification breakdown</h3>
          <ul className="space-y-1 text-xs">
            {coverage.classifications.map((c) => (
              <li key={c.key} className="flex justify-between gap-2">
                <span>{c.label}</span>
                <span className="font-semibold">{c.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-3 space-y-2">
          <h3 className="text-sm font-semibold">Underrepresented disciplines ({coverage.missingOrUnderrepresentedDisciplines.length})</h3>
          {coverage.missingOrUnderrepresentedDisciplines.length ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Prioritize permitted discovery for: {coverage.missingOrUnderrepresentedDisciplines.join(', ')}.
            </p>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">All 12 top-level disciplines meet baseline multi-provider coverage.</p>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pt-2">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)]">
              <th className="py-2 pr-3">Discipline</th>
              <th className="py-2 pr-3">Offerings</th>
              <th className="py-2 pr-3">Providers</th>
              <th className="py-2 pr-3">Subjects covered</th>
              <th className="py-2">Missing / underrepresented subjects</th>
            </tr>
          </thead>
          <tbody>
            {coverage.disciplines.map((d) => (
              <tr key={d.id} className="border-b border-[var(--border-color)] last:border-0">
                <td className="py-2 pr-3 font-medium">{d.label}</td>
                <td className="py-2 pr-3">{d.offeringCount}</td>
                <td className="py-2 pr-3">{d.providerCount}</td>
                <td className="py-2 pr-3">{d.subjectCoverageCount} / {d.totalSubjects}</td>
                <td className="py-2 text-[var(--text-secondary)]">{d.missingSubjects.length ? d.missingSubjects.slice(0, 6).join(', ') : 'All subjects represented'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="pt-2">
        <summary className="cursor-pointer text-sm font-semibold">
          Restricted or blocked external sources ({coverage.restrictedSources.length})
        </summary>
        <div className="mt-2 space-y-2 text-xs">
          {coverage.restrictedSources.map((r) => (
            <div key={r.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-2.5">
              <p className="font-semibold">{r.provider} ({r.domain}) · {r.status}</p>
              <p className="text-[var(--text-secondary)]">{r.reason} {r.notes}</p>
            </div>
          ))}
        </div>
      </details>
    </section>
    <section className={box}><h2 className="text-xl">Problem reports ({reports.length})</h2>{reports.map(r=><form key={r.id} action={review} className={box}>
      <h3>{r.title}</h3><p>{r.reason} · {r.note}</p><input type="hidden" name="action" value="resolve"/><input type="hidden" name="id" value={r.id}/><ConfirmFields/></form>)}</section>
    {sources.map(s=>{const st=bySourceCounts.get(s.id)??{};const job=latestJob.get(s.id);return <section key={s.id} className={box}><h2 className="font-semibold">{s.name} ({s.id})</h2><p>{s.approval} · {s.enabled?'Enabled':'Suspended'} · Verified {st.verified??0} · Unavailable {st.unavailable??0} · Discontinued {st.discontinued??0} · Rights expire {s.expires_at?.slice(0,10)}{s.last_success_at&&` · Last synced ${s.last_success_at.slice(0,10)}`}</p>
      {job && <p className="text-sm text-[var(--text-secondary)]">Discovery job: {job.status} · {job.attempts}/3 attempts · {job.page_count} pages{job.last_outcome?` · ${job.last_outcome}`:''}</p>}
      <details><summary>Policy and attribution</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify(JSON.parse(s.policy_json),null,2)}</pre></details>
      <details><summary>{s.enabled?'Suspend source':'Resume source'}</summary><form action={review}><input type="hidden" name="action" value={s.enabled?'suspend':'resume'}/><input type="hidden" name="id" value={s.id}/><ConfirmFields/></form></details>
      <details><summary>Review source rights</summary><form action={review} className="space-y-2"><input type="hidden" name="action" value="rights"/><input type="hidden" name="id" value={s.id}/><input type="hidden" name="version" value={s.policy_version}/>
        <label className="block">Reviewed policy (JSON)<textarea required maxLength={6000} name="policy" rows={6} className="block w-full border" defaultValue={s.policy_json}/></label>
        <label>Rights expiry <input type="date" name="expiresOn" required/></label><p>Changing the policy requires fresh observations before offerings appear again.</p><ConfirmFields/></form></details>
      {!!s.enabled&&<details><summary>Add, replace or retire a reviewed offering</summary><form action={review} className="space-y-3"><input type="hidden" name="action" value="publish"/><input type="hidden" name="id" value={s.id}/>
        <p>Submit a complete observation for the official URL with its title, kind, state, source locator and actual UTC check time. Omitted optional facts are withdrawn. Use discontinued to retire a listing.</p>
        <label>Reviewed observation (JSON)<textarea className="block w-full border p-2" rows={8} maxLength={16000} name="observation" required/></label><ConfirmFields/></form></details>}</section>;})}
    <section className={box}><h2>Recent evidence</h2>{observations.map((o,i)=><details key={i}><summary>{o.outcome} · {o.claim_group} · {o.locator}</summary><p className="break-all">{o.candidate_url} · {o.checked_at}</p><pre className="whitespace-pre-wrap break-all">{o.facts_json}</pre></details>)}</section></div>;
}
