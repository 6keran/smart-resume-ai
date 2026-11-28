// Reachability checks use the same publisher robots, pacing and redirect policy as discovery.
import { readFile } from 'node:fs/promises';
import { catalogClient } from './learning_public_http.mjs';
const directory = new URL('../src/server/services/learning/providers/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'));
const args = process.argv.slice(2);
if (args.length && !(args.length === 1 && args[0] === '--r1')) throw new Error('Use --r1 or omit options to check all sources.');

const manifest = await read('catalogSources.json');
const snapshot = await read('catalogSnapshot.json');
const sources = manifest.map(source => ({ ...source, items: snapshot[source.id] ?? [] }));
if (!args.length) {
  const pilot = await read('pilot.json');
  for (const provider of [...pilot.sources, ...await read('reviewedCredentials.json')]) {
    sources.push({ ...provider, origins: ['https://' + provider.domain],
      expiresAt: new Date(Date.parse(provider.checkedAt ?? pilot.checkedAt) + 90 * 86400000).toISOString() });
  }
}

let reachable = 0, failures = 0;
const total = sources.reduce((sum, source) => sum + source.items.length, 0);
for (const source of sources) {
  try {
    if (source.expiresAt <= new Date().toISOString()) throw new Error('Publisher access review expired.');
    const check = catalogClient(source);
    for (const item of source.items) {
      if (source.paths && !source.paths.some(prefix => item.url.startsWith(prefix))) throw new Error('URL outside reviewed source paths.');
      const {status} = await check(item.url, {method: 'HEAD', maximum: 10000});
      console.log(status, source.name, item.url);
      if (status === 200) reachable++;
      else failures++;
    }
  } catch (error) {
    failures++;
    console.error(source.id, error.message);
  }
}
console.log('Reachable official URLs:', reachable, '/ listed:', total, 'Problems:', failures);
process.exitCode = failures || !total || reachable !== total ? 1 : 0;
