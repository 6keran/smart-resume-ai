import type { ResumeData } from '@/types/resume';
import { INITIAL_RESUME_DATA } from '@/lib/initialData';
import { formatAchievement, formatLanguage, isSectionVisible } from './templateUtils';

type Text = string | undefined;
export type ResumeEntry = {
  title?: string;
  date?: string;
  lines?: Text[];
  bullets?: string[];
  link?: string;
};

export type ResumeSection = {
  id: string;
  title: string;
  placement: 'wide' | 'work' | 'rail';
  entries: ResumeEntry[];
};

export function joinText(values: Text[] = [], separator = ' · ') {
  return values.map(value => value?.trim()).filter(Boolean).join(separator);
}

function labelled(label: string, value?: string) {
  return value?.trim() ? label + ': ' + value.trim() : '';
}

function hasEntry(entry: ResumeEntry) {
  return Boolean(joinText([entry.title, entry.date, entry.link, ...entry.lines ?? [], ...entry.bullets ?? []]));
}

function dateRange(start?: string, end?: string, current?: boolean) {
  const dates = [start, end];
  if (current && end?.trim().toLowerCase() !== 'present') dates.push('Present');
  return joinText(dates, ' – ');
}

export function chronologySections(data: ResumeData): ResumeSection[] {
  const sections: ResumeSection[] = [];
  function add(id: string, title: string, placement: ResumeSection['placement'], entries: ResumeEntry[]) {
    const populated = entries.filter(hasEntry);
    if (populated.length && isSectionVisible(id, data.hiddenSections)) {
      sections.push({ id, title, placement, entries: populated });
    }
  }

  add('summary', 'Professional Summary', 'wide', [{ lines: [data.summary] }]);
  add('objective', 'Career Objective', 'wide', [{ lines: [data.objective] }]);
  add('experience', 'Work Experience', 'work', (data.experience ?? []).map(job => {
    const entry = {
      title: job.role,
      date: dateRange(job.startDate, job.endDate),
      lines: [joinText([job.company, job.department]), joinText([job.location, job.employmentType]), joinText(job.technologies, ', ')],
      bullets: [...job.bulletPoints ?? [], ...job.achievements ?? []],
    };
    // The blank builder draft starts with one empty job marked current.
    if (hasEntry(entry)) entry.date = dateRange(job.startDate, job.endDate, job.current);
    return entry;
  }));
  add('projects', 'Projects', 'work', (data.projects ?? []).map(project => ({
    title: project.title, date: dateRange(project.startDate, project.endDate),
    lines: [project.role, project.description, project.objective, joinText(project.technologies, ', '), project.outcome],
    link: project.link, bullets: project.bullets,
  })));
  add('education', 'Education', 'rail', (data.education ?? []).map(edu => ({
    title: edu.degree, date: dateRange(edu.startDate, edu.graduationYear, edu.current),
    lines: [edu.qualification, edu.institution, edu.university, edu.location, labelled('GPA', edu.gpa), edu.honors],
  })));
  const skills = data.skills;
  add('skills', 'Skills', 'rail', [
    { lines: [joinText(skills?.technical, ', '), labelled('Tools', joinText(skills?.tools, ', '))] },
    ...(skills?.categories ?? []).map(group => ({
      title: group.category, lines: [joinText((group.skills ?? []).map(skill =>
        typeof skill === 'string' ? skill : joinText([skill.name, skill.level], ' – ')
      ), ', ')],
    })),
  ]);
  add('certifications', 'Certifications', 'rail', (data.certifications ?? []).map(cert => ({
    title: cert.name, date: cert.date,
    lines: [cert.issuer, cert.type, cert.duration, labelled('Expires', cert.expiryDate),
      labelled('Credential ID', cert.credentialId), cert.description],
    link: cert.credentialUrl,
  })));
  add('achievements', 'Achievements', 'rail', (data.achievements ?? []).map(value => {
    const item = formatAchievement(value);
    return { title: item.title, date: item.date, lines: [item.description, item.result] };
  }));
  add('softSkills', 'Soft Skills', 'rail', [{ lines: [joinText(skills?.soft, ', ')] }]);
  add('languages', 'Languages', 'rail', (data.languages ?? []).map(value => {
    const language = formatLanguage(value);
    return { lines: [joinText([language.name, language.proficiency], ' – ')] };
  }));
  const info = data.additionalInfo;
  add('additionalInfo', 'Additional Information', 'rail', [{ lines: [
    labelled('Notice period', info?.noticePeriod), labelled('Relocation', info?.relocation),
    labelled('Shift availability', info?.shiftAvailability), labelled('Shift preference', info?.shiftPreference),
    labelled('Driving licence', info?.drivingLicence), labelled('Memberships', joinText(info?.memberships, ', ')), info?.other,
  ] }]);
  if (isSectionVisible('customSections', data.hiddenSections)) {
    for (const item of data.customSections ?? []) {
      // A custom heading can be the only text the candidate entered.
      const entries = [{ lines: [item.content], bullets: item.items }];
      if ((item.title?.trim() || entries.some(hasEntry)) && isSectionVisible(item.id, data.hiddenSections)) {
        sections.push({ id: item.id, title: item.title?.trim() || 'Additional Information', placement: 'rail', entries });
      }
    }
  }

  const order = data.sectionOrder;
  // The builder persists its factory order even when the candidate never moved a section.
  if (!order?.length || order.join('|') === INITIAL_RESUME_DATA.sectionOrder?.join('|')) return sections;
  function rank(id: string) {
    const index = order!.indexOf(id);
    if (index >= 0) return index;
    if (data.customSections?.some(section => section.id === id) && order!.includes('customSections')) {
      return order!.indexOf('customSections');
    }
    return order!.length;
  }
  return sections.sort((a, b) => rank(a.id) - rank(b.id));
}

export function hasChronologyContent(data: ResumeData) {
  return Boolean(joinText(Object.values(data.personalInfo ?? {})) ||
    chronologySections({ ...data, hiddenSections: undefined }).length);
}
