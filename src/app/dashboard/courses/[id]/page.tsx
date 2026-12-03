import { notFound } from 'next/navigation';
import { getDb } from '@/server/db';
import { importPilot } from '@/server/services/learning/providers/pilot';
import { readVerifiedItem } from '@/server/services/learning/catalog';
import { classifyCredentialKind, classifyOfferingDisciplines, OFFER_CLASSIFICATION_LABELS } from '@/lib/learning/taxonomy';
import { LearningNav, learningUser, link, OfferFacts, panel } from '../LearningLayout';
import { TrackActions, CredentialForm, ReportForm, WishlistAction, RecordCourseView, CourseProviderLink } from '../LearningForms';
import { ProviderLogo } from '../ProviderLogo';

export default async function CoursePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{market?:string}>}) {
  const user=await learningUser(), {id}=await params, db=getDb();
  await importPilot(db);
  const region=(await searchParams).market;
  const market=typeof region==='string' && /^(?:[A-Z]{2}|GLOBAL)$/.test(region.toUpperCase()) ? region.toUpperCase() : 'GLOBAL';
  const item=await readVerifiedItem(db,id,market);
  if(!item) notFound();
  const facets=await db.prepare('SELECT facet_type, facet_key FROM learning_item_facets WHERE item_id=? ORDER BY facet_key').all(id) as {facet_type:string;facet_key:string}[];
  const [track, wishlist] = await Promise.all([
    db.prepare('SELECT * FROM user_learning_tracking WHERE user_id=? AND item_id=?').get(user,id),
    db.prepare('SELECT wishlisted_at FROM user_learning_activity WHERE user_id=? AND item_id=?').get(user,id),
  ]);
  const categories = facets.filter(f=>f.facet_type==='category').map(f=>f.facet_key);
  const skillsList = facets.filter(f=>['skill','technology'].includes(f.facet_type)).map(f=>f.facet_key);
  const rolesList = facets.filter(f=>f.facet_type==='role').map(f=>f.facet_key);
  const taxonomy = classifyOfferingDisciplines({
    title: item.title,
    summary: item.details.summary,
    categories,
    skills: skillsList,
    roles: rolesList,
    provider: item.provider,
  });
  const primaryClassification = item.offers.find(o=>o.classification!=='unknown')?.classification ?? 'unknown';
  const credKind = classifyCredentialKind({
    kind: item.kind,
    provider: item.provider,
    title: item.title,
    certificateType: item.details.certificateType,
    examRequirements: item.details.examRequirements,
    classification: primaryClassification,
    attribution: item.details.attribution || item.attribution,
  });
  const pricingSummary = item.offers.length
    ? item.offers.map(o => o.priceText || OFFER_CLASSIFICATION_LABELS[o.classification as keyof typeof OFFER_CLASSIFICATION_LABELS] || 'Check provider').join(' · ')
    : 'Not verified — check official provider';
  const fields: Record<string, string | undefined> = {
    Discipline: taxonomy.disciplineLabels.join(', '),
    'Subject / Branch': taxonomy.subjectLabels.join(', ') || undefined,
    'Skills covered': skillsList.join(', ') || undefined,
    'Relevant roles': rolesList.join(', ') || undefined,
    'Certification type': credKind.label,
    'Certificate availability': OFFER_CLASSIFICATION_LABELS[primaryClassification as keyof typeof OFFER_CLASSIFICATION_LABELS] ?? 'Unknown or unverified',
    Pricing: pricingSummary,
    Institution: item.details.institution,
    Instructor: item.details.instructor,
    'Learning level': item.details.level,
    Duration: item.details.duration,
    'Eligibility & prerequisites': item.details.prerequisites,
    Language: item.details.language,
    'Delivery / format': [item.details.delivery, item.details.format].filter(Boolean).join(' · ') || undefined,
    Enrollment: item.details.enrollment,
    'Certificate label': item.details.certificateType,
    'Certificate conditions': item.details.certificateConditions,
    'Examination details': item.details.examRequirements || (item.kind === 'exam' ? 'Refer to official provider exam registration page.' : 'No examination required / not applicable'),
    'Starts on': item.details.startsOn,
    'Ends on': item.details.endsOn,
    Attribution: [item.details.attribution, item.attribution].filter(Boolean).join(' · '),
    License: item.details.license,
    'Last verification date': item.lastVerifiedAt.slice(0,10),
  };
  return <div className="space-y-5"><RecordCourseView id={id}/><LearningNav/><header className="space-y-2"><div className="flex items-center gap-3"><ProviderLogo provider={item.provider} size="md"/><div><p className="text-sm font-medium text-[var(--text-secondary)]">{item.provider} · {taxonomy.primaryDisciplineLabel}{taxonomy.primarySubjectLabel ? ` · ${taxonomy.primarySubjectLabel}` : ''}</p></div></div><h1 className="text-3xl font-semibold">{item.title}</h1></header>
    <section className={panel}><h2 className="text-xl font-semibold">Offering details</h2>{item.details.summary&&<p>{item.details.summary}</p>}
      <OfferFacts offers={item.offers}/>
      <p className="text-xs text-[var(--text-secondary)]">
        Smart Resume AI indexes official provider metadata and never issues external certificates or enrols users directly. Price, eligibility, and credential terms are controlled by the provider and unverified fields are marked explicitly.
      </p>
      <dl className="grid gap-3 sm:grid-cols-2">{Object.entries(fields).map(([label,v])=>
        <div key={label}><dt className="font-semibold text-sm">{label}</dt><dd className="text-sm text-[var(--text-secondary)]">{String(v||'Not verified — check provider')}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-4 pt-2 border-t border-[var(--border-color)]">
        <CourseProviderLink id={id} href={item.url} className={link}>Opens {item.provider}</CourseProviderLink>
        <a href={item.termsUrl} className={link} target="_blank" rel="noopener noreferrer">Source terms</a>
      </div>
    </section>
    <section id="course-progress" className={panel + ' scroll-mt-24'}><h2 className="text-xl font-semibold">My progress</h2>{track?.status&&<p>{track.status==='completed'?'Completed (self-reported)':'In progress'}</p>}
      <WishlistAction id={id} wishlisted={Boolean(wishlist?.wishlisted_at)}/>
      <TrackActions id={id} track={track ? {...track} : undefined}/>{track?.status==='completed'&&item.offers.some(o=>['exam','certificate'].includes(o.credential)&&o.terms?.issuer)&&<CredentialForm itemId={id} market={market}/>}</section>
    <section className={panel}><ReportForm id={id}/></section></div>;
}
