import type { ResumeData } from '../src/types/resume';

export function chronologyFixture(jobCount = 1): ResumeData {
  const titles = ['Senior Data Engineer', 'Analytics Engineer', 'Data Platform Engineer', 'Reporting Lead',
    'Database Analyst', 'Integration Engineer', 'Systems Analyst', 'Research Engineer',
    'Business Analyst', 'Platform Developer', 'Data Consultant', 'Technical Analyst',
    'Product Analyst', 'Reporting Engineer', 'Software Engineer', 'Research Associate'];
  return {
    id: 'draft-chronology', title: 'Chronology QA', candidateType: 'experienced', templateId: 'chronology-rail',
    lastUpdated: new Date().toISOString(),
    personalInfo: { fullName: 'Morgan Vale', headline: 'Data Engineering Lead', email: 'morgan@example.invalid',
      phone: '+1 202 555 0136', location: 'Portland, OR', portfolio: 'portfolio.example.invalid' },
    summary: 'Data engineer building reliable reporting systems for regional transit teams. Turns operational records into accessible services for analysts and planners.',
    experience: Array.from({ length: jobCount }, (_, i) => ({
      id: 'role-' + i, role: titles[i], company: ['Northline Transit', 'Alder Research', 'Harbor Planning'][i % 3],
      location: 'Portland', startDate: String(2022 - i * 2), endDate: String(2024 - i * 2), current: false,
      bulletPoints: [
        'Built SQL pipelines that reduced timetable reconciliation from three hours to twenty minutes.',
        'Designed a Python validation service that identified missing stop records before publication.',
        'Partnered with service planners to publish a shared data dictionary and train eight analysts.',
      ],
    })),
    projects: [{ id: 'project', title: 'Transit Atlas', description: 'A searchable service map built from regional timetable data.',
      technologies: ['TypeScript', 'PostgreSQL'], link: 'atlas.example.invalid',
      bullets: ['Indexed schedule changes across twelve districts for weekly planning reviews.'] }],
    education: [{ id: 'degree', degree: 'BSc Statistics', institution: 'Foothill College', graduationYear: '2013' }],
    skills: { technical: ['Python', 'SQL', 'Data modeling'], tools: ['Git', 'DuckDB'], soft: [] },
    certifications: [{ id: 'credential', name: 'Applied Analytics', issuer: 'Practice Institute', date: '2021' }],
  };
}

export function allFieldsFixture(): ResumeData {
  const data = chronologyFixture();
  Object.assign(data.personalInfo, { title: 'Systems Specialist', github: 'code.example.invalid', linkedin: 'network.example.invalid' });
  data.objective = 'Develop trustworthy services for public agencies.';
  Object.assign(data.experience[0], { department: 'Quality Office', employmentType: 'Permanent', current: true,
    achievements: ['Introduced incident reviews.'], technologies: ['Scala'] });
  Object.assign(data.education[0], { qualification: 'Undergraduate', university: 'Valley University', location: 'Salem',
    startDate: '2009', gpa: '3.85', honors: 'Departmental Distinction' });
  Object.assign(data.projects[0], { objective: 'Coordinate regional updates.', role: 'Maintainer', outcome: 'Adopted by planners.',
    startDate: 'March 2020', endDate: 'July 2021' });
  Object.assign(data.certifications[0], { type: 'Workshop', duration: 'Six weeks', expiryDate: 'January 2027',
    credentialId: 'VX8235', credentialUrl: 'verify.example.invalid', description: 'Survey sampling methods.' });
  data.skills.soft = ['Facilitation'];
  data.skills.categories = [{ category: 'Operations', skills: ['Scheduling', { name: 'Forecasting', level: 'Advanced' }] }];
  data.languages = ['Spanish (Fluent)', { name: 'Finnish', proficiency: 'Basic' }];
  data.achievements = ['Service Prize', { title: 'Civic Fellowship', date: 'October 2018', description: 'Community research', result: 'Published report' }];
  data.additionalInfo = { noticePeriod: 'Two weeks', relocation: 'Coastal region', shiftAvailability: 'Weekdays', shiftPreference: 'Mornings',
    drivingLicence: 'Class C', memberships: ['Planning Guild'], other: 'Available for fieldwork.' };
  data.customSections = [{ id: 'volunteering', title: 'Volunteering', content: 'Community tutoring.', items: ['Hosted library workshops.'] }];
  return data;
}
