'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { courseDifficulties, courseTopics, type HubCourse, type HubCourseProgress, type HubRecommendation } from '@/lib/learning/hubCatalog';
import { CourseProviderLink, QuickLearningActions } from '../courses/LearningForms';
import { base, input, link, panel } from '../courses/learningUi';
import { ProviderLogo } from '../courses/ProviderLogo';

const emptyFilters = { query: '', price: '', topic: '', difficulty: '', credentials: false };
const pageSize = 12;
const cardGrid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';
const filterFields = [
  { key: 'price', label: 'Price', all: 'Any price', options: [['Free', 'Free'], ['Paid', 'Paid']] },
  { key: 'topic', label: 'Topic', all: 'All topics', options: Object.entries(courseTopics) },
  { key: 'difficulty', label: 'Difficulty', all: 'All levels', options: courseDifficulties.map(level => [level, level]) },
] as const;

function CourseCard({course, reason, progress, wishlisted}: {
  course: HubCourse;
  reason?: string;
  progress?: HubCourseProgress;
  wishlisted: boolean;
}) {
  const details = base + '/' + encodeURIComponent(course.id);
  const credentialLabel = course.kind === 'exam' ? 'Certification exam' : 'Certificate available';
  return (
    <article className={panel + ' flex min-w-0 flex-col'}>
      <div className="flex items-center gap-2.5">
        <ProviderLogo provider={course.provider} size="sm"/>
        <p className="min-w-0 text-sm font-medium text-[var(--text-secondary)]">{course.provider}</p>
      </div>
      <h3 className="text-lg font-semibold leading-snug">
        <Link href={details} className="hover:underline focus-visible:underline">{course.title}</Link>
      </h3>
      <ul className="flex flex-wrap gap-1.5 text-xs font-medium">
        <li className="rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-2 py-1">{course.priceLabel}</li>
        {course.certificateAvailable &&
          <li className="rounded-md border border-[var(--border-color)] px-2 py-1">{credentialLabel}</li>}
      </ul>
      <p className="text-sm text-[var(--text-secondary)]">{[course.subject, course.difficulty, course.duration].filter(Boolean).join(' · ')}</p>
      {reason && <p className="text-sm font-medium text-[var(--text-primary)]">{reason}</p>}
      {course.description && <p className="line-clamp-3 text-sm text-[var(--text-secondary)]">{course.description}</p>}
      {course.skills.length > 0 && (
        <p className="text-sm text-[var(--text-secondary)]">{course.skills.slice(0, 5).join(' · ')}</p>
      )}
      <div className="mt-auto border-t border-[var(--border-color)] pt-2">
        <CourseProviderLink id={course.id} href={course.url} className={link + ' gap-1.5 text-sm'}>
          Open at {course.provider}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true"/>
        </CourseProviderLink>
        <QuickLearningActions id={course.id} progress={progress} wishlisted={wishlisted}/>
      </div>
    </article>
  );
}

export function CourseHub({courses, recommendations, tracking, wishlist}: {
  courses: HubCourse[];
  recommendations: HubRecommendation[];
  tracking: Record<string, HubCourseProgress>;
  wishlist: string[];
}) {
  const [filters, setFilters] = useState(emptyFilters);
  const [limit, setLimit] = useState(pageSize);
  const courseById = useMemo(() => new Map(courses.map(course => [course.id, course])), [courses]);
  const wishlisted = useMemo(() => new Set(wishlist), [wishlist]);
  const index = useMemo(() => courses.map(course => ({
    course,
    terms: [course.title, course.provider, course.subject, ...course.skills, ...course.category.map(topic => courseTopics[topic])].join(' ').toLowerCase(),
  })), [courses]);

  const filtered = useMemo(() => {
    const query = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return index.filter(({course, terms}) => (
      (!filters.credentials || course.certificateAvailable === true) &&
      (!filters.topic || course.category.some(topic => topic === filters.topic)) &&
      (!filters.difficulty || course.difficulty === filters.difficulty) &&
      (filters.price !== 'Free' || course.isFree === true) &&
      (filters.price !== 'Paid' || course.hasPaidOption) &&
      query.every(word => terms.includes(word))
    )).map(({course}) => course);
  }, [filters, index]);

  const activeFilters = Object.values(filters).some(Boolean);
  function changeFilters(values: Partial<typeof emptyFilters>) {
    setFilters(previous => ({ ...previous, ...values }));
    setLimit(pageSize);
  }
  const picks = recommendations.flatMap(pick => {
    const course = courseById.get(pick.id);
    return course ? [{ course, reason: pick.reason }] : [];
  });

  return (
    <>
      <section aria-labelledby="recommended-learning" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="recommended-learning" className="text-xl font-semibold">Recommended For You</h2>
          {picks.length > 0 && <Link className={link + ' text-sm'} href={base + '?view=recommended'}>View career learning plan</Link>}
        </div>
        {picks.length ? (
          <div className={cardGrid}>
            {picks.map(({course, reason}) => (
              <CourseCard key={course.id} course={course} reason={reason}
                progress={tracking[course.id]} wishlisted={wishlisted.has(course.id)}/>
            ))}
          </div>
        ) : (
          <div className={panel}>
            <p className="text-sm text-[var(--text-secondary)]">Set a career goal or analyze a résumé to get course recommendations.</p>
            <div className="flex flex-wrap gap-x-5">
              <Link className={link + ' text-sm'} href="/dashboard/profile">Set a career goal</Link>
              <Link className={link + ' text-sm'} href="/dashboard/tools/analyzer">Analyze a résumé</Link>
            </div>
          </div>
        )}
      </section>

      <section id="browse-courses" aria-labelledby="browse-courses-heading" className="scroll-mt-24 space-y-4">
        <h2 id="browse-courses-heading" className="text-xl font-semibold">Browse courses and certifications</h2>
        <div role="search" aria-label="Course catalog filters" className={panel}>
          <div className="grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
            <label className="min-w-0 text-sm font-medium sm:col-span-3 lg:col-span-1">Search courses
              <input className={input} type="search" placeholder="Course, skill or provider" maxLength={160}
                value={filters.query} onChange={event => changeFilters({query: event.target.value})}/>
            </label>
            {filterFields.map(({key, label, all, options}) => (
              <label key={key} className="min-w-0 text-sm font-medium">{label}
                <select className={input} value={filters[key]} onChange={event => changeFilters({[key]: event.target.value})}>
                  <option value="">{all}</option>
                  {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={filters.credentials}
                onChange={event => changeFilters({credentials: event.target.checked})}/>
              Certificates and exams only
            </label>
            {activeFilters && <Button variant="ghost" rounded="xl" onClick={() => changeFilters(emptyFilters)}>Clear filters</Button>}
          </div>
        </div>
        <p role="status" className="text-sm text-[var(--text-secondary)]">{filtered.length} {filtered.length === 1 ? 'result' : 'results'}</p>
        {filtered.length > 0 ? (
          <div className={cardGrid}>
            {filtered.slice(0, limit).map(course => (
              <CourseCard key={course.id} course={course}
                progress={tracking[course.id]} wishlisted={wishlisted.has(course.id)}/>
            ))}
          </div>
        ) : (
          <p className={panel}>{courses.length ? 'No courses match these filters.' : 'No verified courses are available right now.'}</p>
        )}
        {limit < filtered.length && (
          <Button variant="outline" rounded="xl" onClick={() => setLimit(count => count + pageSize)}>Show more courses</Button>
        )}
      </section>
    </>
  );
}
