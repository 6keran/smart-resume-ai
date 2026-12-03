import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { hubProviders } from '@/lib/learning/hubProviders';
import type { HubCourseProgress } from '@/lib/learning/hubCatalog';
import { loadCertificationHub } from '@/server/services/learning/hubCatalog';
import { learningUser } from '../courses/LearningLayout';
import { base, hub, link, panel } from '../courses/learningUi';
import { ProviderLogo } from '../courses/ProviderLogo';
import { CourseHub } from './CourseHub';

function ProviderCards() {
  return (
    <section id="learning-providers" aria-labelledby="learning-providers-heading" className="scroll-mt-24 space-y-4">
      <h2 id="learning-providers-heading" className="text-xl font-semibold">Learning providers</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {hubProviders.map(provider => (
          <article key={provider.name} className={panel + ' flex min-w-0 flex-col'}>
            <div className="flex items-center gap-3">
              <ProviderLogo provider={provider.name}/>
              <div className="min-w-0">
                <h3 className="text-base font-semibold">{provider.name}</h3>
                <p className="text-sm text-[var(--text-secondary)]">{provider.category}</p>
              </div>
            </div>
            <span className="w-fit rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-2 py-1 text-xs font-medium">
              {provider.access}
            </span>
            <p className="text-sm text-[var(--text-secondary)]">{provider.description}</p>
            <ul className="flex flex-wrap gap-1.5" aria-label="Skills covered">
              {provider.skills.map(skill => (
                <li key={skill} className="rounded-md border border-[var(--border-color)] px-2 py-1 text-xs">{skill}</li>
              ))}
            </ul>
            <div className="mt-auto pt-1">
              <a className={link + ' gap-1.5 text-sm'} href={provider.url} target="_blank" rel="noopener noreferrer">
                Visit {provider.name}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true"/>
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default async function CertificationHubPage() {
  const user = await learningUser(hub);
  const { courses, recommendations, library } = await loadCertificationHub(user);
  const tracking: Record<string, HubCourseProgress> = Object.fromEntries(library.tracking.map(item => [
    item.item_id, { saved: Boolean(item.saved), status: item.status, revision: item.revision },
  ]));
  const wishlist = library.activity.filter(item => item.wishlisted_at).map(item => item.item_id);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Certifications &amp; Learning</h1>
        <p className="text-sm text-[var(--text-secondary)]">Find courses for your next role and track your progress.</p>
        <nav aria-label="Learning hub" className="flex flex-wrap gap-x-5 border-b border-[var(--border-color)]">
          <a className={link + ' text-sm'} href="#browse-courses">Browse courses</a>
          <a className={link + ' text-sm'} href="#learning-providers">Providers</a>
          <Link className={link + ' text-sm'} href={base + '/my-learning'}>My Learning</Link>
          <Link className={link + ' text-sm'} href={base + '/my-learning#wishlist'}>Wishlist</Link>
          <Link className={link + ' text-sm'} href={base + '/my-learning#recently-viewed'}>Recently viewed</Link>
        </nav>
      </header>
      <CourseHub courses={courses} recommendations={recommendations} tracking={tracking} wishlist={wishlist}/>
      <ProviderCards/>
    </div>
  );
}
