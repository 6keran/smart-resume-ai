import { boundedText, utcInstant } from './sourcePolicy';

export interface OfferObservation {
  market: string;
  tier: string;
  access: 'free' | 'audit' | 'paid' | 'conditional' | 'unknown';
  credential: 'certificate' | 'exam' | 'none' | 'unknown';
  fee: 'free' | 'paid' | 'included' | 'none' | 'unknown';
  amount?: { minor: number; currency: string; scale: number; basis: 'course' | 'certificate' | 'exam' | 'subscription' };
  terms?: { accessLocator: string; credentialLocator: string; issuer?: string };
  priceText?: string;
  locator: string;
  checkedAt: string;
  expiresAt: string;
  outcome: 'verified' | 'unknown' | 'conflict';
}

export const DAY = 86_400_000;

export function validateOffer(o: OfferObservation, now: string) {
  if (!/^(?:[A-Z]{2}|GLOBAL)$/.test(o.market) ||
      !['free','audit','paid','conditional','unknown'].includes(o.access) ||
      !['certificate','exam','none','unknown'].includes(o.credential) ||
      !['free','paid','included','none','unknown'].includes(o.fee) ||
      !['verified','unknown','conflict'].includes(o.outcome) ||
      utcInstant(o.checkedAt) > now || utcInstant(o.expiresAt) <= o.checkedAt) {
    throw new Error('Invalid offer observation');
  }
  boundedText(o.tier, 100);
  boundedText(o.locator, 256);
  if (o.priceText != null) boundedText(o.priceText, 200);
  if (o.terms) {
    boundedText(o.terms.accessLocator, 256);
    boundedText(o.terms.credentialLocator, 256);
    if (o.terms.issuer != null) boundedText(o.terms.issuer, 200);
  }
  if (o.amount && (!Number.isSafeInteger(o.amount.minor) || o.amount.minor < 0 ||
      !Number.isInteger(o.amount.scale) || o.amount.scale < 0 || o.amount.scale > 6 ||
      !/^[A-Z]{3}$/.test(o.amount.currency) ||
      !['course','certificate','exam','subscription'].includes(o.amount.basis))) throw new Error('Invalid exact price');
}

export function classifyOffer(o: OfferObservation, market: string, now: string) {
  validateOffer(o, utcInstant(now));
  if (!o.terms || (o.credential !== 'none' && !o.terms.issuer) ||
      (o.market !== market && o.market !== 'GLOBAL') || o.outcome !== 'verified' ||
      o.expiresAt <= now || Date.parse(now) - Date.parse(o.checkedAt) >= 90 * DAY) return 'unknown';
  const { access, credential, fee } = o;
  if (o.amount?.basis === 'course' && ((access === 'free' && o.amount.minor > 0) ||
      (access === 'paid' && o.amount.minor === 0))) return 'unknown';
  if (o.amount?.basis === credential && ((fee === 'paid' && o.amount.minor === 0) ||
      (fee === 'free' && o.amount.minor > 0))) return 'unknown';
  if (credential === 'exam' && fee === 'paid') return 'paid_exam';
  if (credential === 'none' && access === 'free' && fee === 'none' && !o.amount?.minor) return 'free_material';
  if (credential !== 'certificate') return 'unknown';
  if (access === 'free' && fee === 'free' && !o.amount?.minor) return 'free_with_free_certificate';
  if (access === 'free' && fee === 'paid') return 'free_with_paid_certificate';
  if (access === 'audit' && fee === 'paid') return 'audit_with_paid_certificate';
  if (access === 'paid' && fee === 'included') return 'paid_including_certificate';
  if (access === 'paid' && fee === 'paid') return 'paid_with_separate_certificate';
  return 'unknown';
}
