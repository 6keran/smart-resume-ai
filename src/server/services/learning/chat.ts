import { getDb } from '../../db';
import { importPilot } from './providers/pilot';
import { personalLibrary } from './personal';
import { searchLearning } from './recommendations';
import { generateCareerLearningPlan } from './careerEngine';

export function isLearningQuestion(message:string) {
  return /\b(courses?|tutorials?|certificates?|certifications?|roadmap|learning path|my learning|learning progress|training opportunit(?:y|ies))\b/i.test(message);
}
export async function learningReply(user:string,message:string) {
  await importPilot(getDb());
  const {tracking,credentials}=await personalLibrary(getDb(),user);
  if (/\b(my|mine|started|completed|earned|saved|progress)\b/i.test(message) && !/recommend|suggest|roadmap/i.test(message)) {
    const rows=tracking.slice(0,12).map(t=>t.title+' — '+(t.status==='completed'?'you marked completed (self-reported)':t.status==='in_progress'?'in progress':'saved'));
    const earned=credentials.filter(c=>!c.withdrawn_at).slice(0,12).map(c=>c.name+' — '+c.issuer+' (self-reported external credential)');
    return [...rows,...earned].join('\n') || 'Your My Learning list is empty. You can record learning and externally issued credentials there.';
  }
  const params=new URLSearchParams();
  if (/free.{0,24}certific/i.test(message)) params.set('price','free_certificate');
  else if (/\bfree\b/i.test(message)) params.set('price','free');
  else if (/paid.{0,24}certific/i.test(message)) params.set('price','paid_certificate');
  const request:string[]=message.toLowerCase().match(/[\p{L}\p{N}+#]+/gu)??[];
  const skills=await getDb().prepare("SELECT DISTINCT facet_key FROM learning_item_facets WHERE facet_type IN ('skill','technology')").all() as {facet_key:string}[];
  const skill=skills.find(s=>request.includes(s.facet_key));
  if(skill) params.set('skill',skill.facet_key);
  else {
    const { ALL_DISCIPLINES, ALL_SUBJECTS } = await import('@/lib/learning/taxonomy');
    const matchedSubj = ALL_SUBJECTS.find((s) => message.toLowerCase().includes(s.label.toLowerCase()));
    const matchedDisc = ALL_DISCIPLINES.find((d) => message.toLowerCase().includes(d.shortLabel.toLowerCase()) || message.toLowerCase().includes(d.label.toLowerCase()));
    if (matchedSubj) params.set('subject', matchedSubj.id);
    else if (matchedDisc) params.set('discipline', matchedDisc.id);
  }
  if(!skill && !params.get('discipline') && !params.get('subject') && !params.get('price') && /\b(recommend|suggest|roadmap|career|next)\b/i.test(message)){
    const plan=await generateCareerLearningPlan(user);
    const primary=plan.categories[0]?.items.slice(0,3) ?? [];
    if(primary.length){
      const lines=primary.map(i=>`${i.title} — ${i.provider} (${i.explanation.learningAccess}; ${i.explanation.certificateAvailability})\nWhy: ${i.explanation.whyRecommended}\n${i.url}`);
      const step1=plan.roadmap.steps[0];
      if(step1) lines.push(`Roadmap Step 1 (${step1.stageTitle}): ${step1.course.title} — ${step1.positionReason}`);
      return lines.join('\n\n');
    }
  }
  const matched=await searchLearning(user,params,true);
  if(!matched.items.length && !skill && !/recommend|suggest/i.test(message)) {
    const browse=await searchLearning(user,params);
    return browse.items.slice(0,4).map(i=>i.title+' — '+i.provider+' '+i.url).join('\n') || 'No reviewed offerings match those terms.';
  }
  return matched.items.slice(0,4).map(i=>i.title+' — '+i.provider+'\n'+i.reason+'\n'+i.url).join('\n\n') ||
    'No reviewed offering currently matches those requirements. Browse Course discovery or choose a target skill.';
}
