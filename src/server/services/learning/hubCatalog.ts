import { getDb } from '../../db';
import { courseDifficulties, type CourseTopic, type HubCourse } from '@/lib/learning/hubCatalog';
import { generateCareerLearningPlan } from './careerEngine';
import { personalLibrary } from './personal';
import { getVerifiedCatalogSnapshot, type VerifiedCatalogEntry } from './recommendations';

const topicPatterns: Record<CourseTopic, RegExp> = {
  'data-analyst': /\b(data analy(?:st|sts|sis|tics)|business intelligence|power bi|tableau|sql|spreadsheets?|excel|dashboards?)\b/i,
  'data-science': /\b(data science|data scientist|data mining|predictive modeling|pandas|numpy|jupyter|statistical learning)\b/i,
  ai: /\b(ai|artificial intelligence|machine learning|deep learning|llms?|generative ai|computer vision|nlp)\b/i,
  cloud: /\b(cloud|azure|aws|amazon web services|google cloud|gcp|oci|oracle cloud|serverless)\b/i,
  cybersecurity: /\b(cyber ?security|cyber defense|information security|network security|ethical hacking|penetration testing|security analyst)\b/i,
  'web-development': /\b(web (?:development|developer|design|applications?)|full stack|front ?end|back ?end|html|css|react|node\.js)\b/i,
  'software-engineering': /\b(software (?:engineering|engineer|development|developer|testing)|computer science|programming|algorithms|data structures|java|python|c#|c\+\+|typescript)(?=\W|$)/i,
  devops: /\b(devops|devsecops|ci\/cd|continuous (?:integration|delivery|deployment)|kubernetes|docker|terraform|infrastructure as code)\b/i,
  'project-management': /\b(project manag(?:ement|er)|agile|scrum|kanban|pmp|capm)\b/i,
};

export function toHubCourse(entry: VerifiedCatalogEntry): HubCourse {
  const text = [entry.title, ...entry.skills, ...entry.categories, ...entry.roles].join(' ').replace(/[-_]/g, ' ');
  const category = (Object.entries(topicPatterns) as [CourseTopic, RegExp][])
    .filter(([, pattern]) => pattern.test(text))
    .map(([topic]) => topic);
  const free = entry.offers.some(offer => offer.access === 'free');
  const audit = entry.offers.some(offer => offer.access === 'audit');
  const paidAccess = entry.offers.some(offer => offer.access === 'paid');
  const paidFee = entry.offers.some(offer => offer.fee === 'paid');
  const paid = paidAccess || paidFee;
  const hasCertificate = entry.offers.some(offer => Boolean(offer.terms?.issuer) && ['certificate', 'exam'].includes(offer.credential));
  const noCertificate = entry.offers.length > 0 && entry.offers.every(offer => offer.credential === 'none');
  const freeLabel = free ? 'Free to learn' : 'Free audit';
  let priceLabel = 'Check provider';
  if (free || audit) {
    priceLabel = freeLabel + (paidAccess ? ' · paid options' : paidFee ? ' · paid credential option' : '');
  } else if (paidAccess || (paidFee && entry.kind === 'exam')) {
    priceLabel = entry.kind === 'exam' ? 'Paid exam' : 'Paid';
  } else if (paidFee) {
    priceLabel = 'Paid credential';
  }
  return {
    id: entry.id,
    title: entry.title,
    provider: entry.provider,
    url: entry.url,
    category,
    subject: entry.primarySubjectLabel || entry.primaryDisciplineLabel,
    difficulty: courseDifficulties.find(level => level.toLowerCase() === entry.details.level?.trim().toLowerCase()) ?? null,
    isFree: free || audit ? true : paidAccess || (entry.kind === 'exam' && paidFee) ? false : null,
    hasPaidOption: paid,
    priceLabel,
    certificateAvailable: hasCertificate ? true : noCertificate ? false : null,
    kind: entry.kind,
    duration: entry.details.duration || (entry.duration ? String(entry.duration) + ' hours' : null),
    skills: entry.skills,
    description: entry.details.summary || null,
  };
}

/** The hub consumes normalized observations. New provider adapters can publish to the same catalog. */
export async function loadCertificationHub(user: string) {
  const db = getDb();
  const { entries } = await getVerifiedCatalogSnapshot(db);
  const [plan, library] = await Promise.all([
    generateCareerLearningPlan(user),
    personalLibrary(db, user, { includeActivity: true }),
  ]);
  const courses = entries.map(toHubCourse).sort((a, b) =>
    Number(b.certificateAvailable === true) - Number(a.certificateAvailable === true) || a.title.localeCompare(b.title)
  );
  const recommendations = plan.categories.find(group => group.id === 'recommended_career')?.items
    .filter(course => course.relevanceScore > 1.5 || course.coveredMissingSkills.length || course.supportedJobs.length)
    .slice(0, 3)
    .map(course => ({ id: course.id, reason: course.explanation.whyRecommended })) ?? [];
  return { courses, recommendations, library };
}
