interface HubProvider {
  name: string;
  url: string;
  category: string;
  access: 'Free learning' | 'Free & paid options';
  description: string;
  skills: string[];
}

export const hubProviders: readonly HubProvider[] = [
  {
    name: 'Microsoft Learn', url: 'https://learn.microsoft.com/training/', category: 'Cloud & data',
    access: 'Free & paid options',
    description: 'Self-paced training for Microsoft tools and certification paths. Certification exams have separate fees.',
    skills: ['Azure', 'Power BI', 'Microsoft 365'],
  },
  {
    name: 'Cisco Skills for All', url: 'https://skillsforall.com', category: 'Networking & cybersecurity',
    access: 'Free learning',
    description: 'Self-paced Cisco Networking Academy courses for building technical foundations.',
    skills: ['Networking', 'Cybersecurity', 'Python'],
  },
  {
    name: 'IBM SkillsBuild', url: 'https://skillsbuild.org', category: 'Technology & career skills',
    access: 'Free learning',
    description: 'IBM learning paths and digital credentials for students and early-career learners.',
    skills: ['Artificial intelligence', 'Data analytics', 'Cybersecurity'],
  },
  {
    name: 'AWS Skill Builder', url: 'https://skillbuilder.aws', category: 'Cloud computing',
    access: 'Free & paid options',
    description: 'AWS digital training with free courses and subscription labs. Certification exams are separate.',
    skills: ['AWS', 'Cloud architecture', 'Cloud operations'],
  },
  {
    name: 'Google Skillshop', url: 'https://skillshop.withgoogle.com', category: 'Marketing & analytics',
    access: 'Free learning',
    description: 'Google’s training for its advertising and measurement tools, with product-specific credentials.',
    skills: ['Google Ads', 'Google Analytics', 'Digital marketing'],
  },
  {
    name: 'freeCodeCamp', url: 'https://www.freecodecamp.org', category: 'Software & web development',
    access: 'Free learning',
    description: 'A nonprofit programming curriculum with practice projects and free certifications.',
    skills: ['HTML and CSS', 'JavaScript', 'Python'],
  },
  {
    name: 'Kaggle Learn', url: 'https://www.kaggle.com/learn', category: 'Data science & AI',
    access: 'Free learning',
    description: 'Short hands-on courses with exercises in browser-based notebooks.',
    skills: ['Python', 'Pandas', 'Machine learning'],
  },
  {
    name: 'SWAYAM', url: 'https://swayam.gov.in', category: 'Academic & professional learning',
    access: 'Free & paid options',
    description: 'Online courses from Indian institutions. Learning is free and eligible certification exams have fees.',
    skills: ['Engineering', 'Computer science', 'Management'],
  },
  {
    name: 'Coursera', url: 'https://www.coursera.org', category: 'Professional certificates & courses',
    access: 'Free & paid options',
    description: 'University and industry courses with access and certificate terms set per offering.',
    skills: ['Data analytics', 'Software engineering', 'Project management'],
  },
  {
    name: 'edX', url: 'https://www.edx.org', category: 'University courses & credentials',
    access: 'Free & paid options',
    description: 'Courses from universities and organizations. Some offer free audit access alongside paid verified tracks.',
    skills: ['Computer science', 'Data science', 'Business'],
  },
  {
    name: 'Udemy', url: 'https://www.udemy.com', category: 'On-demand professional learning',
    access: 'Free & paid options',
    description: 'Instructor-led course listings for technical and professional skills. Fees and certificates vary by course.',
    skills: ['Web development', 'Cloud computing', 'Project management'],
  },
];
