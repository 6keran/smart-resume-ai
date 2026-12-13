import type { JobSearchParams } from '@/lib/jobs/types';

export function validateSearchParams(params: JobSearchParams): string | null {
  if (typeof params.keywords !== 'string' || params.keywords.length > 120) {
    return 'Search terms must be 120 characters or fewer.';
  }
  if (typeof params.location !== 'string' || params.location.length > 120) {
    return 'Location must be 120 characters or fewer.';
  }
  if (!Number.isInteger(params.page) || (params.page || 0) < 1 || (params.page || 0) > 100) {
    return 'Page must be between 1 and 100.';
  }
  if (!Number.isInteger(params.limit) || (params.limit || 0) < 5 || (params.limit || 0) > 50) {
    return 'Result limit must be between 5 and 50.';
  }

  const workplaceTypes = ['all', 'Remote', 'Hybrid', 'On-site'];
  const employmentTypes = ['all', 'Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Other'];
  const sortOptions = ['relevance', 'date', 'salary', 'match'];
  if (!workplaceTypes.includes(params.workplaceType || 'all')) return 'Unsupported workplace filter.';
  if (!employmentTypes.includes(params.employmentType || 'all')) return 'Unsupported employment filter.';
  if (params.experienceLevel && (
    typeof params.experienceLevel !== 'string' || params.experienceLevel.length > 40
  )) return 'Experience filter is invalid.';
  if (params.sortBy && !sortOptions.includes(params.sortBy)) return 'Unsupported sort order.';

  if (params.radiusKm !== undefined && (!Number.isFinite(params.radiusKm) || params.radiusKm < 0 || params.radiusKm > 500)) {
    return 'Search radius is invalid.';
  }
  if (params.salaryMin !== undefined && (!Number.isFinite(params.salaryMin) || params.salaryMin < 0)) {
    return 'Minimum salary is invalid.';
  }
  if (params.postedWithinDays !== undefined && ![0, 1, 3, 7, 14, 30].includes(params.postedWithinDays)) {
    return 'Posted date filter is invalid.';
  }
  if (params.resumeSkills && (
    params.resumeSkills.length > 50 ||
    params.resumeSkills.some((skill) => typeof skill !== 'string' || skill.length > 80)
  )) {
    return 'Resume skills are invalid.';
  }
  if (params.resumeHeadline && params.resumeHeadline.length > 200) return 'Resume headline is too long.';
  if (params.resumeYearsExp !== undefined && (
    !Number.isFinite(params.resumeYearsExp) || params.resumeYearsExp < 0 || params.resumeYearsExp > 80
  )) {
    return 'Resume experience is invalid.';
  }

  return null;
}
