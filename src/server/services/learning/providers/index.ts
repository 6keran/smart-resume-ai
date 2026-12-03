import type { OfferObservation } from '../verification';

export type LearningFacet = { type: 'skill' | 'technology' | 'category' | 'role' | 'activity'; key: string };
export interface CourseObservation {
  url: string;
  providerKey?: string;
  aliases?: string[];
  title: string;
  kind: 'course' | 'training' | 'exam' | 'certification';
  state: 'verified' | 'unavailable' | 'discontinued';
  locator: string;
  checkedAt: string;
  details?: Partial<Record<'summary' | 'level' | 'language' | 'delivery' | 'format' |
    'duration' | 'learningHours' | 'prerequisites' | 'enrollment' | 'startsOn' | 'endsOn' |
    'attribution' | 'license' | 'access' | 'certificateType' | 'examRequirements' | 'certificateConditions' |
    'institution' | 'instructor', string>>;
  facets?: LearningFacet[];
  offers?: OfferObservation[];
}

export interface DiscoveryPage {
  items: CourseObservation[];
  nextCursor: string | null;
}

/** Each page supplies complete current observations for its items. Missing optional claims are withdrawn. */
export interface DiscoveryAdapter {
  method: string;
  pageTimeoutMs?: number;
  readPage(input: { entryUrl: string; cursor: string | null; signal: AbortSignal;
    allowedPaths?: string[]; intervalSeconds?: number }): Promise<DiscoveryPage>;
}

// The standalone discovery runner can load provider adapters through both ESM and CommonJS.
const providerFailure = Symbol.for('smart-resume-ai.learning.provider-failure');

export class ProviderFailure extends Error {
  readonly [providerFailure] = true;
  readonly reason: 'blocked' | 'transient' | 'snapshot_changed';
  readonly retryAfterSeconds: number;
  constructor(reason: 'blocked' | 'transient' | 'snapshot_changed', retryAfterSeconds = 0, message: string = reason) {
    super(message);
    this.reason = reason;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isProviderFailure(error: unknown): error is ProviderFailure {
  return error instanceof Error && providerFailure in error;
}
