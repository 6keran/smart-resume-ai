import Link from 'next/link';
import type { ProviderDirectoryEntry } from '@/server/services/learning/providerDirectory';
import { base, link, panel } from './LearningLayout';
import { ProviderLogo } from './ProviderLogo';

export function CertificationProvidersSection({
  providers,
  credentialOnly = false,
}: {
  providers: ProviderDirectoryEntry[];
  credentialOnly?: boolean;
}) {
  if (!providers.length) return null;

  const totalOfferings = providers.reduce((sum, p) => sum + p.offeringCount, 0);

  return (
    <section
      id="certification-providers"
      aria-labelledby="certification-providers-heading"
      className={`${panel} min-w-0 space-y-4`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="certification-providers-heading" className="text-xl font-semibold">
            Certification Providers
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {providers.length} official learning and certification providers · {totalOfferings} verified offerings in the directory.
          </p>
        </div>
        <Link className={`${link} text-sm`} href={`${base}${credentialOnly ? '?kind=credential' : ''}`}>
          Filter directory above
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((provider) => {
          const filterHref =
            base +
            '?' +
            new URLSearchParams({
              ...(credentialOnly ? { kind: 'credential' } : {}),
              provider: provider.name,
            }).toString();

          return (
            <article
              key={provider.id}
              data-provider-card={provider.id}
              className="min-w-0 flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-4"
            >
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <ProviderLogo provider={provider.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold leading-snug break-words">
                      <Link className={link} href={filterHref}>
                        {provider.name}
                      </Link>
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {provider.offeringCount} {provider.offeringCount === 1 ? 'indexed offering' : 'indexed offerings'}
                    </p>
                  </div>
                </div>

                {provider.brandRelationship && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {provider.brandRelationship}
                  </p>
                )}

                {!!(provider.disciplines?.length || provider.categories.length) && (
                  <ul className="flex flex-wrap gap-1.5" aria-label={`${provider.name} disciplines and categories`}>
                    {(provider.disciplines?.length ? provider.disciplines : provider.categories).map((cat) => (
                      <li
                        key={cat}
                        className="rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        {cat}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--border-color)] pt-2.5 text-xs">
                <a
                  href={provider.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${link} font-medium`}
                >
                  Official site · {provider.displayHost}
                </a>
                <Link href={filterHref} className={link}>
                  View offerings
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
