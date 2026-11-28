import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/userSession';
import type { OfferObservation } from '@/server/services/learning/verification';

export const base = '/dashboard/courses';
export const panel = 'reference-panel rounded-xl border border-[var(--border-color)] bg-[var(--bg-elevated)] p-5 space-y-3';
export const input = 'block mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 text-sm';
export const link = 'inline-flex min-h-11 items-center font-semibold text-[var(--accent)] underline-offset-4 hover:underline';

export async function learningUser() {
  const user = await getAuthenticatedUser();
  if (!user) redirect('/login?from=/dashboard/courses');
  return user.id;
}

export function LearningNav() {
  return (
    <nav aria-label="Learning" className="flex flex-wrap gap-x-5 border-b border-[var(--border-color)]">
      <Link className={link} href={base}>Course discovery</Link>
      <Link className={link} href={base + '?view=recommended'}>For my career</Link>
      <Link className={link} href={base + '?kind=credential'}>Certifications</Link>
      <Link className={link} href={base + '/my-learning'}>My Learning</Link>
      <Link className={link} href={base + '?view=resources'}>Study checklists</Link>
    </nav>
  );
}

const CLASSIFICATION_LABELS: Record<string, string> = {
  free_with_free_certificate: 'Free course + free certificate',
  free_with_paid_certificate: 'Free course + paid certificate',
  audit_with_paid_certificate: 'Free audit + paid verified certificate',
  paid_including_certificate: 'Paid course + certificate included',
  paid_with_separate_certificate: 'Paid course + separately paid certificate',
  free_material: 'Free learning material (no certificate)',
  paid_exam: 'Paid certification examination',
};

export function OfferFacts({ offers }: { offers: (OfferObservation & { classification: string })[] }) {
  if (!offers.length) return <p className="text-sm text-[var(--text-secondary)]">Price and credential availability not verified. See provider.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {offers.map((o) => {
        const accessLabel =
          o.access === 'free'
            ? 'Free to learn'
            : o.access === 'audit'
              ? 'Free audit'
              : o.access === 'paid'
                ? 'Paid learning'
                : 'Learning price not verified';
        const credLabel =
          o.classification === 'unknown'
            ? o.terms?.issuer && ['exam', 'certificate'].includes(o.credential)
              ? 'External credential · fee not verified'
              : 'Credential terms not verified'
            : CLASSIFICATION_LABELS[o.classification] ?? o.classification.replaceAll('_', ' ');
        const formattedAmount =
          !o.priceText && o.amount
            ? new Intl.NumberFormat('en', { style: 'currency', currency: o.amount.currency }).format(
                o.amount.minor / 10 ** o.amount.scale
              )
            : null;
        return (
          <li key={o.market + o.tier} className="leading-relaxed">
            <span className="font-medium">{accessLabel}</span> · <span>{credLabel}</span>
            {o.terms?.issuer && ' · Issuer ' + o.terms.issuer}
            {o.priceText && ' · ' + o.priceText}
            {formattedAmount && ' · ' + formattedAmount} · {o.checkedAt.slice(0, 10)}
          </li>
        );
      })}
    </ul>
  );
}
