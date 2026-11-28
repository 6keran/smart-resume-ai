import { createHash } from 'node:crypto';
import type { CourseObservation, DiscoveryAdapter } from './index';
import { ProviderFailure } from './index';

/** A bounded snapshot supplied by a reviewer under the source's approved import rights. */
export function reviewedImport(entryUrl: string, json: string): DiscoveryAdapter {
  if (Buffer.byteLength(json, 'utf8') > 2_000_000) throw new Error('Reviewed catalog exceeds import size');
  const snapshot: unknown = JSON.parse(json);
  if (!Array.isArray(snapshot) || snapshot.length > 5000) throw new Error('Invalid reviewed catalog');
  const revision = createHash('sha256').update(json).digest('hex');
  return {
    method: 'reviewed_import',
    async readPage({ entryUrl: requested, cursor, signal }) {
      signal.throwIfAborted();
      if (requested !== entryUrl) throw new Error('Source does not own this snapshot');
      let offset = 0;
      if (cursor !== null) {
        const parts = /^(\w{64}):(\d{1,4})$/.exec(cursor);
        if (!parts) throw new Error('Invalid reviewed cursor');
        if (parts[1] !== revision) throw new ProviderFailure('snapshot_changed');
        offset = Number(parts[2]);
        if (offset % 50 !== 0 || offset < 50 || offset >= snapshot.length) throw new Error('Invalid reviewed cursor');
      }
      // Catalog publication validates every typed fact and applies source field permissions.
      const items = snapshot.slice(offset, offset + 50) as CourseObservation[];
      const end = offset + items.length;
      return { items, nextCursor: end < snapshot.length ? revision + ':' + end : null };
    },
  };
}
