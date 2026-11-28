import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseClient } from '../../db/adapter';
import type { CourseObservation } from './providers';
import { boundedText, officialUrl, utcInstant, type SourcePolicy } from './sourcePolicy';
import { classifyOffer, DAY, validateOffer, type OfferObservation } from './verification';
import { notifyCatalogChanged } from './cacheRegistry';

export interface ReviewedSource {
  id: string;
  providerId: string;
  providerName: string;
  method: string;
  version: number;
  policy: SourcePolicy;
}

const detailKeys = new Set(['summary','level','language','delivery','format','duration','learningHours',
  'prerequisites','enrollment','startsOn','endsOn','attribution','license','access',
  'certificateType','examRequirements','certificateConditions','institution','instructor']);

// The worker calls this within the same transaction as its cursor/lease update.
export async function publishObservation(tx: DatabaseClient, source: ReviewedSource, item: CourseObservation, now: string) {
  const { policy, providerId } = source;
  const url = officialUrl(item.url, policy);
  const checkedAt = utcInstant(item.checkedAt);
  if (checkedAt > now || !['verified','unavailable','discontinued'].includes(item.state) ||
      !['course','training','exam','certification'].includes(item.kind) ||
      (item.aliases?.length ?? 0) > 16 || (item.facets?.length ?? 0) > 80 || (item.offers?.length ?? 0) > 32) {
    throw new Error('Invalid course observation');
  }
  const title = boundedText(item.title, 300);
  const locator = boundedText(item.locator, 256);
  const key = item.providerKey == null ? null : boundedText(item.providerKey, 180);
  const aliases = [...new Set([url, ...(item.aliases ?? []).map(value => officialUrl(value, policy))])];
  const slots = aliases.map(() => '?').join(',');
  const matches = await tx.prepare(`
    SELECT id, source_id, provider_key, last_success_at FROM external_learning_items
    WHERE provider_id = ? AND (provider_key = ? OR canonical_url IN (${slots}) OR id IN
      (SELECT item_id FROM learning_item_aliases WHERE provider_id = ? AND alias IN (${slots})))`)
    .all(providerId, key, ...aliases, providerId, ...aliases);
  const existing = matches[0];
  const itemId = existing?.id ?? randomUUID();

  async function evidence(group: string, outcome: string, facts: object, field = locator, time = checkedAt,
                          linkedItem: string | null = itemId) {
    const values = [source.id, linkedItem, url, group, field, source.method, source.version, time, outcome, JSON.stringify(facts)];
    const id = createHash('sha256').update(JSON.stringify(values)).digest('hex');
    await tx.prepare(`INSERT INTO learning_verification_events
      (id,source_id,item_id,candidate_url,claim_group,locator,method,policy_version,checked_at,outcome,facts_json)
      VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING`).run(id, ...values);
    return id;
  }

  const titleOnlyMatch = !existing && !key && await tx.prepare(
    'SELECT id FROM external_learning_items WHERE provider_id=? AND LOWER(title)=LOWER(?) LIMIT 1'
  ).get(providerId, title);
  if (titleOnlyMatch || matches.length > 1 || (existing && (existing.source_id !== source.id ||
      (key && existing.provider_key && key !== existing.provider_key)))) {
    await evidence('identity', 'conflict', { key, title }, locator, checkedAt, null);
    return;
  }
  if (existing && existing.last_success_at > checkedAt) return;
  const details: Record<string, string> = {};
  if (policy.groups.includes('details')) {
    for (const [name, value] of Object.entries(item.details ?? {})) {
      if (detailKeys.has(name)) details[name] = boundedText(value, 500);
    }
  }
  await tx.prepare(`INSERT INTO external_learning_items
    (id,provider_id,source_id,verified_policy_version,provider_key,canonical_url,title,kind,state,details_json,discovered_at,last_success_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO UPDATE SET verified_policy_version=excluded.verified_policy_version,
    provider_key=COALESCE(excluded.provider_key,external_learning_items.provider_key),canonical_url=excluded.canonical_url,
    title=excluded.title,kind=excluded.kind,state=excluded.state,details_json=excluded.details_json,
    last_success_at=excluded.last_success_at`)
    .run(itemId, providerId, source.id, source.version, key, url, title, item.kind, item.state, JSON.stringify(details), now, checkedAt);
  for (const alias of aliases) {
    await tx.prepare('INSERT INTO learning_item_aliases (provider_id,alias,item_id) VALUES (?,?,?) ON CONFLICT (provider_id,alias) DO NOTHING')
      .run(providerId, alias, itemId);
  }
  await evidence('identity', item.state, { key, title, url, aliases, kind: item.kind, details });
  await tx.prepare('DELETE FROM learning_item_facets WHERE item_id=?').run(itemId);
  await tx.prepare('DELETE FROM learning_item_terms WHERE item_id=?').run(itemId);
  await tx.prepare('DELETE FROM learning_offers WHERE item_id=?').run(itemId);
  if (item.state !== 'verified') return;

  const searchFields: [string, string][] = [['title', title], ['provider', source.providerName]];
  if (policy.groups.includes('facets')) {
    for (const facet of item.facets ?? []) {
      if (!['skill','technology','category','role','activity'].includes(facet.type)) throw new Error('Invalid facet');
      const value = boundedText(facet.key, 100).toLowerCase();
      const evidenceId = await evidence('facet', 'verified', { type: facet.type, value });
      await tx.prepare(`INSERT INTO learning_item_facets (item_id,facet_type,facet_key,evidence_id)
        VALUES (?,?,?,?) ON CONFLICT (item_id,facet_type,facet_key) DO NOTHING`).run(itemId, facet.type, value, evidenceId);
      searchFields.push([facet.type, value]);
    }
  }
  for (const [field, value] of searchFields) {
    for (const term of new Set(value.toLowerCase().match(/[\p{L}\p{N}+#.]+/gu) ?? [])) {
      await tx.prepare('INSERT INTO learning_item_terms (item_id,term,field) VALUES (?,?,?) ON CONFLICT DO NOTHING')
        .run(itemId, term, field);
    }
  }
  if (!policy.groups.includes('offers')) return;
  const seen = new Set<string>();
  for (const offer of item.offers ?? []) {
    validateOffer(offer, now);
    const { market, tier, access, credential, fee, amount, priceText, expiresAt } = offer;
    if (offer.checkedAt > checkedAt) throw new Error('Offer newer than source snapshot');
    const group = JSON.stringify([market, tier]);
    const repeated = seen.has(group);
    seen.add(group);
    const outcome = repeated ? 'conflict' : offer.outcome;
    const facts = { market, tier, access, credential, fee, priceText, expiresAt,
      terms: offer.terms && { accessLocator: offer.terms.accessLocator, credentialLocator: offer.terms.credentialLocator,
        issuer: offer.terms.issuer },
      amount: amount && { minor: amount.minor, currency: amount.currency, scale: amount.scale, basis: amount.basis } };
    const observationId = await evidence('offer', outcome, facts, offer.locator, offer.checkedAt);
    if (repeated) {
      await tx.prepare('DELETE FROM learning_offers WHERE item_id=? AND market=? AND tier=?').run(itemId, market, tier);
    }
    await tx.prepare(`INSERT INTO learning_offers (item_id,market,tier,access_model,credential,fee_model,
      currency,amount_minor,amount_scale,amount_basis,price_text,evidence_id,checked_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(itemId, market, tier, access, credential, fee, amount?.currency ?? null, amount?.minor ?? null,
        amount?.scale ?? null, amount?.basis ?? null, priceText ?? null, observationId, offer.checkedAt, expiresAt);
  }
  notifyCatalogChanged();
}

/** Only current, source-authorized facts can reach future search/detail consumers. */
export async function readCatalogBatch(db: DatabaseClient, ids: string[], market: string, now = new Date().toISOString()) {
  if (!ids.length) return [];
  const slots=ids.map(()=>'?').join(',');
  utcInstant(now);
  const rows = await db.prepare(`WITH current_offers AS (
    SELECT o.*, e.locator,e.facts_json FROM learning_offers o
    JOIN learning_verification_events e ON e.id=o.evidence_id WHERE o.item_id IN (${slots}) AND
    (o.market=? OR (o.market='GLOBAL' AND NOT EXISTS (SELECT 1 FROM learning_offers regional
      WHERE regional.item_id=o.item_id AND regional.market=? AND regional.tier=o.tier)))
    AND e.outcome='verified' AND o.expires_at>? AND o.checked_at>?
  ) SELECT i.id,i.title,i.kind,i.details_json,i.canonical_url,i.last_success_at,
    p.name AS provider,s.policy_json,offers.* FROM external_learning_items i JOIN learning_sources s ON s.id=i.source_id
    JOIN learning_providers p ON p.id=i.provider_id LEFT JOIN current_offers offers ON offers.item_id=i.id
    WHERE i.id IN (${slots}) AND i.state='verified'
    AND i.verified_policy_version=s.policy_version AND s.enabled=1 AND s.approval='approved' AND s.expires_at>? AND i.last_success_at>?
    AND EXISTS (SELECT 1 FROM learning_verification_events e WHERE e.item_id=i.id AND e.claim_group='identity'
      AND e.outcome='verified' AND e.checked_at=i.last_success_at AND e.policy_version=s.policy_version)
    ORDER BY offers.market,offers.tier`)
    .all(...ids, market, market, now, new Date(Date.parse(now) - 90 * DAY).toISOString(),
      ...ids, now, new Date(Date.parse(now) - 30 * DAY).toISOString());
  const groups = new Map<string, Record<string, any>[]>();
  for (const row of rows) {
    const group = groups.get(row.id) ?? [];
    group.push(row); groups.set(row.id,group);
  }
  return [...groups.values()].map(group => {
    const item=group[0];
    const offers = group.filter(row => row.item_id !== null)
    .map((row: Record<string, any>) => {
      const offer: OfferObservation = { market: row.market, tier: row.tier, access: row.access_model,
        credential: row.credential, fee: row.fee_model, checkedAt: row.checked_at, expiresAt: row.expires_at,
        priceText: row.price_text ?? undefined, locator: row.locator, outcome: 'verified',
        terms: JSON.parse(row.facts_json).terms,
        amount: row.amount_minor == null ? undefined : { minor: row.amount_minor, currency: row.currency,
          scale: row.amount_scale, basis: row.amount_basis } };
      return { ...offer, classification: classifyOffer(offer, market, now) };
    });
  return { id: item.id, title: item.title, kind: item.kind, url: item.canonical_url, provider: item.provider,
    termsUrl: JSON.parse(item.policy_json).termsUrl, attribution: JSON.parse(item.policy_json).attribution, details: JSON.parse(item.details_json),
    lastVerifiedAt: item.last_success_at, offers };
  });
}

export async function readVerifiedItem(db: DatabaseClient,id: string,market: string,now=new Date().toISOString()) {
  return (await readCatalogBatch(db,[id],market,now))[0] ?? null;
}
