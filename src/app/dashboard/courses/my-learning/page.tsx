import Link from 'next/link';
import { getDb } from '@/server/db';
import { personalLibrary } from '@/server/services/learning/personal';
import { base, LearningNav, learningUser, link, panel } from '../LearningLayout';
import { TrackActions, CredentialForm, CredentialActions, type ResumeChoice } from '../LearningForms';

export default async function MyLearningPage() {
  const user=await learningUser();
  const db=getDb();
  const [{tracking,credentials},resumes]=await Promise.all([personalLibrary(db,user),
    db.prepare('SELECT id,filename FROM resumes WHERE user_id=? AND resume_data IS NOT NULL ORDER BY filename').all(user)]);
  return <div className="space-y-6"><LearningNav/><h1 className="text-3xl font-semibold">My Learning</h1>
    <Link className={link} href={base+'?view=recommended'}>Recommended for my career</Link>
    {([['Saved',null],['In progress','in_progress'],['Completed','completed']] as const).map(([label,status])=>{
      const rows=tracking.filter(t=>t.status===status);
      return <section key={label} className="space-y-3"><h2 className="text-xl font-semibold">{label} ({rows.length})</h2>
        {!rows.length&&<p className="text-[var(--text-secondary)]">No courses here yet.</p>}
        {rows.map(t=><article className={panel} key={t.id}><h3 className="font-semibold">{t.title}</h3><p>{t.provider} · {status==='completed'?'Self-reported completion · '+t.completed_on:label}</p>
          {t.available ? <Link className={link} href={base+'/'+t.item_id}>Course details</Link> : <p>Provider details await verification.</p>}
          <TrackActions id={t.item_id} track={{...t}}/></article>)}</section>;
    })}
    <section className={panel}><h2 className="text-xl font-semibold">External credentials</h2><CredentialForm/>
      {credentials.filter(c=>!c.withdrawn_at).map(c=><article key={c.id} className="border-t border-[var(--border-color)] py-3"><h3 className="font-semibold">{c.name}</h3>
        <p>{c.issuer} · {c.completed_on} · Self-reported</p>{c.credential_url&&<p>Credential link provided (not verified by us)</p>}
        <CredentialActions credential={{...c}} resumes={(resumes as ResumeChoice[]).map(r=>({id:r.id,filename:r.filename}))}/></article>)}</section></div>;
}
