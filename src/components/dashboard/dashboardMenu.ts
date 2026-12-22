import {
  Award, BarChart3, Briefcase, Code2, Compass, Database, FileCheck2, FileEdit, FileSearch,
  FileText, LayoutDashboard, MessagesSquare, Send, User, Wand2, type LucideIcon,
} from 'lucide-react';

type DashboardMenuItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
};

export const dashboardMenuGroups: { label?: string; items: DashboardMenuItem[] }[] = [
  {
    items: [
      { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'AI Tools',
    items: [
      { label: 'Resume Builder', href: '/dashboard/tools/builder', icon: FileEdit },
      { label: 'ATS Score', href: '/dashboard/tools/ats-score', icon: BarChart3 },
      { label: 'Resume Analyzer', href: '/dashboard/tools/analyzer', icon: FileSearch },
      { label: 'Skill Assessment', href: '/dashboard/tools/skills', icon: Award },
      { label: 'Project Mentor', href: '/dashboard/tools/projects', icon: Code2, badge: 'AI' },
      { label: 'Interview Preparation', href: '/dashboard/tools/interview-prep', icon: MessagesSquare },
      { label: 'AI Phrasing Improver', href: '/dashboard/tools/improver', icon: Wand2 },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'Editorial Workbench', href: '/workspace', icon: FileCheck2 },
      { label: 'Certifications & Learning', href: '/dashboard/certifications', icon: Award },
      { label: 'Course discovery', href: '/dashboard/courses', icon: Compass },
      { label: 'Job Search', href: '/dashboard/tools/jobs', icon: Briefcase },
      { label: 'Application Tracker', href: '/dashboard/applications', icon: Send },
      { label: 'My Learning', href: '/dashboard/courses/my-learning', icon: Award },
      { label: 'Career Roadmap', href: '/dashboard/tools/guidance', icon: Compass },
      { label: 'My Career Data', href: '/dashboard/my-data', icon: Database },
      { label: 'My Resumes', href: '/dashboard/resumes', icon: FileText },
      { label: 'Profile & Settings', href: '/dashboard/profile', icon: User },
    ],
  },
];
