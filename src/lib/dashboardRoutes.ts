const toolPrefix = '/dashboard/tools';

export const dashboardToolTitles: Readonly<Record<string, string | undefined>> = {
  '/builder': 'Resume Builder',
  '/analyzer': 'Resume Analyzer',
  '/ats-score': 'ATS Score',
  '/improver': 'Resume Improver',
  '/interview-prep': 'Interview Preparation',
  '/jobs': 'Job Search',
  '/job-match': 'Job Match',
  '/skills': 'Skill Assessment',
  '/projects': 'Project Mentor',
  '/guidance': 'Career Roadmap',
  '/onboarding': 'Guided Setup',
};

// These standalone aliases are also accepted by next.config.ts.
const toolAliases: Readonly<Record<string, string | undefined>> = {
  '/resume-analyzer': '/analyzer',
  '/job-search': '/jobs',
  '/skill-verification': '/skills',
};

export function dashboardToolHref(href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const [pathname] = href.split(/[?#]/, 1);
  if (pathname === '/') return '/dashboard' + href.slice(1);
  const path = pathname.replace(/\/$/, '');
  const canonical = toolAliases[path] ?? path;
  if (dashboardToolTitles[canonical] || /^\/skills\/assess\/[^/]+$/.test(canonical)) {
    return toolPrefix + canonical + href.slice(pathname.length);
  }
  return href;
}

export function workspaceHref(pathname: string, href: string): string {
  return pathname === '/dashboard' || pathname.startsWith('/dashboard/') ? dashboardToolHref(href) : href;
}

// Let features that inspect the current tool recognize both entry points.
export function standaloneToolPath(pathname: string): string {
  return pathname.startsWith(toolPrefix + '/') ? pathname.slice(toolPrefix.length) : pathname;
}
