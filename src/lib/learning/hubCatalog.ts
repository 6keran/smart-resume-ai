export const courseTopics = {
  'data-analyst': 'Data Analyst',
  'data-science': 'Data Science',
  ai: 'AI',
  cloud: 'Cloud',
  cybersecurity: 'Cybersecurity',
  'web-development': 'Web Development',
  'software-engineering': 'Software Engineering',
  devops: 'DevOps',
  'project-management': 'Project Management',
} as const;

export const courseDifficulties = ['Beginner', 'Intermediate', 'Advanced'] as const;

export type CourseTopic = keyof typeof courseTopics;
export type CourseDifficulty = (typeof courseDifficulties)[number];

export interface HubCourse {
  id: string;
  title: string;
  provider: string;
  url: string;
  category: CourseTopic[];
  subject: string;
  difficulty: CourseDifficulty | null;
  isFree: boolean | null;
  hasPaidOption: boolean;
  priceLabel: string;
  certificateAvailable: boolean | null;
  kind: string;
  duration: string | null;
  skills: string[];
  description: string | null;
}

export interface HubRecommendation {
  id: string;
  reason: string;
}

export interface HubCourseProgress {
  saved: boolean;
  status: string | null;
  revision?: number;
}
