// Run the reviewed import queue from a scheduler or terminal, without an HTTP request.
import { setTimeout as delay } from 'node:timers/promises';
import { getPostgresUrl } from '../src/server/db/connection.mjs';

if (process.argv.slice(2).join(' ') !== '--postgres' || !getPostgresUrl()) {
  throw new Error('Specify --postgres with a configured PostgreSQL connection URL.');
}
const {getDb,closeDb}=await import('../src/server/db/index.ts');
const {importPilot}=await import('../src/server/services/learning/providers/pilot.ts');
const db=getDb();
try{
  const deadline=Date.now()+120000;
  while(true){
    await importPilot(db);
    const jobs=await db.prepare(`SELECT j.status,j.due_at,s.next_run_at FROM learning_discovery_jobs j JOIN learning_sources s ON s.id=j.source_id
      WHERE j.status IN ('pending','leased') AND s.enabled=1 AND s.approval='approved' AND s.method='reviewed_import' AND s.expires_at>?`).all(new Date().toISOString());
    if(!jobs.length || Date.now()>=deadline)break;
    await delay(1100);
  }
  const summary=await db.prepare(`SELECT s.id,s.approval,s.enabled,j.status,j.last_outcome FROM learning_sources s
    LEFT JOIN learning_discovery_jobs j ON j.source_id=s.id WHERE s.method='reviewed_import' ORDER BY s.id`).all();
  console.table(summary);
  if(summary.some(s=>s.status==='failed'||s.status==='pending'||s.status==='leased'))process.exitCode=1;
}finally{await closeDb();}
