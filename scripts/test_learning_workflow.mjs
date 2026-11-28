// Uses an empty local SQLite file or the disposable, loopback-only discovery_fixture database.
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { mock } from 'node:test';
import snapshot from '../src/server/services/learning/providers/pilot.json' with { type:'json' };
import catalogs from '../src/server/services/learning/providers/catalogSources.json' with {type:'json'};
import catalogSnapshot from '../src/server/services/learning/providers/catalogSnapshot.json' with {type:'json'};

const {default:reviewed}=await import('../src/server/services/learning/providers/reviewedCredentials.json',{with:{type:'json'}});
const original=[...snapshot.sources,...reviewed];
const additions=Object.values(catalogSnapshot).flat().filter(item=>item.state==='verified');
// Exercise the bundled observations as of their review. Real expiry remains enforced by the application.
const reviewTime=Math.max(...[...original.flatMap(s=>s.items),...additions].map(item=>Date.parse(item.checkedAt)));
mock.timers.enable({apis:['Date'],now:reviewTime+1000});
const port=process.argv[2]==='--postgres-port'?Number(process.argv[3]):null;
if(port!==null){
  assert.ok(Number.isInteger(port)&&port>0&&port<65536);
  process.env.POSTGRES_URL='postgresql://discovery_fixture:synthetic_fixture@127.0.0.1:'+port+'/discovery_fixture';
  process.env.DB_PROVIDER='postgres';process.env.PLAYWRIGHT_TEST='0';
}else{
  assert.equal(process.argv.length,2);
  const root=path.resolve('data/test_sandboxes');mkdirSync(root,{recursive:true});
  const dbPath=path.join(mkdtempSync(path.join(root,'workflow-')),'fixture.sqlite');
  Object.assign(process.env,{PLAYWRIGHT_TEST:'1',DB_PROVIDER:'sqlite',PLAYWRIGHT_TEST_DB_PATH:dbPath,SQLITE_PATH:dbPath,STAGING_DB_PATH:dbPath});
}
const {getDb,closeDb,createJobApplication,getUserCareerDataSnapshot,saveResumeVersion,submitAssessmentAttempt,updateUserCourseProgress}=await import('../src/server/db/index.ts');
const {searchLearning}=await import('../src/server/services/learning/recommendations.ts');
const {personalLibrary,changeTracking,recordCredential,resumeCredential}=await import('../src/server/services/learning/personal.ts');
const {learningReply}=await import('../src/server/services/learning/chat.ts');
const {SEED_COURSES}=await import('../src/server/db/checklists.mjs');
const db=getDb(), one=(sql,...args)=>db.prepare(sql).get(...args), run=(sql,...args)=>db.prepare(sql).run(...args);
const stamp=new Date().toISOString(),owner=randomUUID(),other=randomUUID(),attempt=randomUUID();
let passed=0,item,credential,resume;
async function test(label,fn){await fn();console.log('PASS',++passed,label);}
async function searchAll(u,p){const out=[];let after=null;do{const sp=new URLSearchParams(p);if(after)sp.set('after',after);const res=await searchLearning(u,sp);out.push(...res.items);after=res.next;}while(after);return out;}
try{
  if(port)assert.equal((await one('SELECT current_database() AS n')).n,'discovery_fixture');
  else assert.equal((await one('PRAGMA database_list')).file,process.env.SQLITE_PATH);
  for(const id of [owner,other]) await run('INSERT INTO users (id,name,session_token,created_at,updated_at,last_active_at) VALUES (?,?,?,?,?,?)',id,'Synthetic learning test',id,stamp,stamp,stamp);
  await test('the same six study checklists are available and progress is bounded',async()=>{
    const rows=await db.prepare('SELECT id,slug,total_lessons FROM courses ORDER BY id').all();
    for(const seed of SEED_COURSES) assert.ok(rows.some(r=>r.id===seed.id&&r.total_lessons===seed.totalLessons&&r.slug===seed.slug));
    const course=SEED_COURSES[0];
    for(const bad of [-1,0.5,course.totalLessons+1,4])await assert.rejects(updateUserCourseProgress(owner,course.id,bad));
    for(let i=1;i<=course.totalLessons;i++) await updateUserCourseProgress(owner,course.id,i);
    const completed=await updateUserCourseProgress(owner,course.id,course.totalLessons);
    assert.ok(completed.completionDate);assert.equal((await updateUserCourseProgress(owner,course.id,0)).completionDate,null);
  });
  await test('reviewed snapshot imports with actual coverage and stable offering IDs',async()=>{
    const all=await searchLearning(owner,new URLSearchParams());
    const originalUrls=original.flatMap(s=>s.items.map(item=>item.url));
    const newProviders=catalogs.filter(s=>catalogSnapshot[s.id]?.some(item=>item.state==='verified')).map(s=>s.name);
    assert.equal(all.coverage.items,originalUrls.length+additions.length);
    assert.equal(all.coverage.providers,new Set([...original.map(s=>s.name),...newProviders]).size);
    const oldRows=await db.prepare("SELECT i.canonical_url FROM external_learning_items i JOIN learning_sources s ON s.id=i.source_id WHERE s.method='reviewed_import' AND i.state='verified'").all();
    assert.deepEqual(oldRows.map(r=>r.canonical_url).sort(),originalUrls.sort());
    const sql=await searchLearning(owner,new URLSearchParams({q:'Databases and SQL'}));item=sql.items.find(i=>i.title==='Databases and SQL');assert.ok(item);
    const newFree=additions.filter(item=>item.offers?.some(o=>o.access==='free'));
    const newAwards=newFree.filter(item=>item.offers.some(o=>o.credential==='certificate'&&o.fee==='free'));
    const reviewedFree=reviewed.flatMap(s=>s.items).filter(item=>item.offers?.some(o=>o.access==='free'));
    const reviewedAwards=reviewedFree.filter(item=>item.offers.some(o=>o.credential==='certificate'&&o.fee==='free'));
    assert.equal((await searchLearning(owner,new URLSearchParams({price:'free_certificate'}))).total,reviewedAwards.length+newAwards.length);
    assert.equal((await searchLearning(owner,new URLSearchParams({price:'free'}))).total,snapshot.sources[0].items.length+reviewedFree.length+newFree.length);
  });
  await test('real reviewed free and paid credentials have separate evidence and prices',async()=>{
    const free=await searchAll(owner,{price:'free_certificate'});
    const paid=await searchAll(owner,{price:'paid_certificate'});
    assert.ok(free.some(i=>i.url===reviewed.find(source=>source.id==='hugging-face').items[0].url));
    for(const record of additions.filter(item=>item.offers?.some(o=>o.credential==='certificate'&&o.fee==='free')))
      assert.ok(free.some(i=>i.url===record.url));
    assert.ok(paid.some(i=>i.provider==='The Linux Foundation' && i.offers.some(o=>o.amount?.currency==='USD' && o.amount?.minor===44500)));
    assert.ok(!paid.some(i=>free.some(f=>f.id===i.id)));
    assert.ok(![...free,...paid].some(i=>i.provider==='GitHub'));
  });
  await test('manual and provider-linked saved jobs give their owner grounded recommendations', async () => {
    const manual = await createJobApplication(other, {
      jobTitle: 'Cloud engineer', company: 'Synthetic employer', status: 'Saved', descriptionSnippet: 'Kubernetes',
    });
    const linked = await createJobApplication(other, {
      jobTitle: 'Data analyst', company: 'Synthetic employer', status: 'Saved', descriptionSnippet: 'SQL',
      jobId: randomUUID(), jobUrl: 'https://example.invalid/jobs/sql', source: 'Synthetic job provider',
    });
    const saved = await one('SELECT job_id,job_url,source,applied_at FROM job_applications WHERE id=?', manual.id);
    assert.equal(saved.job_id, null);
    assert.equal(saved.job_url, null);
    assert.equal(saved.source, 'Manual');
    assert.ok(saved.applied_at);
    for (const [job, skill] of [[manual, 'kubernetes'], [linked, 'sql']]) {
      const selection = new URLSearchParams({ job: job.id });
      const results = await searchLearning(other, selection, true);
      assert.ok(results.items.some(course => course.reason?.includes('your selected job') && course.covered.includes(skill)));
      await assert.rejects(searchLearning(owner, selection, true), { status: 404 });
    }
  });
  await test('an owned résumé analysis gives independent, grounded skill gaps',async()=>{
    const cv=(await saveResumeVersion(other,null,{personalInfo:{fullName:'Synthetic student'}},'Student fixture')).resumeId;
    await run('INSERT INTO resume_analyses (id,user_id,resume_id,file_type,analyzed_at,ats_score,keyword_score,formatting_score,section_score,analysis_status,missing_keywords,created_at) VALUES (?,?,?,?,?,0,0,0,0,?,?,?)',randomUUID(),other,cv,'text',stamp,'complete',JSON.stringify(['SQL']),stamp);
    assert.ok((await searchLearning(other,new URLSearchParams({resume:cv}),true)).items.some(i=>i.id===item.id));
    await assert.rejects(searchLearning(owner,new URLSearchParams({resume:cv}),true));
  });
  await test('linked earned credential requires completed learning and the documented issuer',async()=>{
    const course=(await searchLearning(other,new URLSearchParams({price:'free_certificate',provider:'Hugging Face'}))).items.find(i=>i.offers.some(o=>o.terms?.issuer==='Hugging Face'));
    assert.ok(course);
    const input={name:'Synthetic linked award',issuer:'Hugging Face',itemId:course.id,submissionKey:randomUUID(),completedOn:'2024-04-25',attested:true};
    await assert.rejects(recordCredential(other,input));
    await changeTracking(other,{action:'complete',itemId:course.id,attested:true,completedOn:input.completedOn});
    await assert.rejects(recordCredential(other,{...input,issuer:'Unrelated issuer'}));
    await recordCredential(other,input);
    const t=(await personalLibrary(db,other)).tracking[0];
    await changeTracking(other,{action:'remove',itemId:t.item_id,revision:t.revision,confirmed:true});
    assert.ok((await personalLibrary(db,other)).credentials[0].withdrawn_at);
  });
  await test('selected skill explains matching and excludes unrelated offerings',async()=>{
    const hits=await searchLearning(owner,new URLSearchParams({skill:'SQL'}),true);
    assert.ok(hits.items.some(i=>i.id===item.id && i.reason.includes('1 of 1')));assert.ok(hits.items.every(i=>i.covered.includes('sql')));
    const sqlReply = await learningReply(owner,'Recommend SQL courses');
    assert.match(sqlReply,/Covers 1 of 1 skill gaps.*sql/i);
    assert.match(sqlReply,/SQL/);
  });
  await test('saved, started and completed are independent of earning a credential',async()=>{
    const change=(action,extra={})=>changeTracking(owner,{itemId:item.id,action,...extra});
    await change('save');await change('start');
    assert.match(await learningReply(owner,'my learning progress'),/in progress/);
    await assert.rejects(change('complete',{completedOn:'2024-01-05'}));
    await assert.rejects(change('complete',{attested:true,completedOn:'2999-01-01'}));
    await change('complete',{attested:true,completedOn:'2024-01-05'});
    const lib=await personalLibrary(db,owner);assert.equal(lib.tracking[0].status,'completed');assert.equal(lib.credentials.length,0);
    assert.match(await learningReply(owner,'my completed courses'),/you marked completed \(self-reported\)/);
    assert.equal((await personalLibrary(db,other)).tracking.length,0);
  });
  const form={submissionKey:randomUUID(),name:'Synthetic earned credential',issuer:'Fixture organization',completedOn:'2024-01-05',attested:true};
  await test('credential validation, separate attestation and retry',async()=>{
    await assert.rejects(recordCredential(owner,{...form,itemId:item.id}));await assert.rejects(recordCredential(owner,{...form,attested:false}));
    await assert.rejects(recordCredential(owner,{...form,credentialUrl:'http://example.invalid/'}));
    credential=(await recordCredential(owner,form)).id;
    assert.equal((await recordCredential(owner,form)).id,credential);
  });
  await test('only the selected owned résumé changes, once, after preview and confirmation',async()=>{
    const data={personalInfo:{fullName:'Synthetic'},certifications:[{id:'previous',name:'Prior external entry',issuer:'Prior issuer',date:'2020'}]};
    resume=(await saveResumeVersion(owner,null,data,'Synthetic baseline')).resumeId;
    const request={id:credential,resumeId:resume};
    await assert.rejects(resumeCredential(other,{...request,action:'preview'}));
    let preview=await resumeCredential(owner,{...request,action:'preview'});assert.equal(preview.entry.date,form.completedOn);
    await assert.rejects(resumeCredential(owner,{...request,action:'insert',revision:preview.revision}));
    await saveResumeVersion(owner,resume,{...data,summary:'User edit'},'Synthetic edit');
    await assert.rejects(resumeCredential(owner,{...request,action:'insert',revision:preview.revision,confirmed:true}));
    preview=await resumeCredential(owner,{...request,action:'preview'});
    const insert=()=>resumeCredential(owner,{...request,action:'insert',confirmed:true,revision:preview.revision});
    const both=await Promise.all([insert(),insert()]);assert.deepEqual(both.map(b=>b.inserted).sort(),[false,true]);
    const saved=JSON.parse((await one('SELECT resume_data FROM resumes WHERE id=?',resume)).resume_data);
    assert.equal(saved.certifications.length,2);assert.deepEqual(saved.certifications[0],data.certifications[0]);assert.equal(saved.summary,'User edit');
  });
  await test('withdrawal and tracking corrections preserve the résumé and previous versions',async()=>{
    await recordCredential(owner,{id:credential,revision:1,action:'withdraw',confirmed:true});
    await assert.rejects(resumeCredential(owner,{id:credential,resumeId:resume,action:'preview'}));
    for(const action of ['reopen','remove']){
      const t=(await personalLibrary(db,owner)).tracking[0];await changeTracking(owner,{itemId:item.id,action,revision:t.revision,confirmed:true});
    }
    assert.equal((await personalLibrary(db,owner)).tracking.length,0);
    assert.ok(Number((await one('SELECT count(*) AS n FROM resume_versions WHERE resume_id=?',resume)).n)>=3);
  });
  await test('passing and replay preserve one assessment result and issue zero certificates',async()=>{
    await run("INSERT INTO assessments (id,user_id,skill,score,total_questions,passed,status,created_at,started_at) VALUES (?,?,'SQL',0,1,0,'in_progress',?,?)",attempt,owner,stamp,stamp);
    await run("INSERT INTO assessment_question_snapshots (id,assessment_id,question_id,question_order,question_text,question_type,difficulty,options_json,correct_answer,created_at) VALUES (?,?,?,1,'Synthetic question','SQL','easy','[\"A\",\"B\"]','A',?)",attempt+'-q',attempt,'fixture-q',stamp);
    const submit=id=>submitAssessmentAttempt({attemptId:attempt,requesterUserId:id,userAnswers:{'fixture-q':'A'}});
    assert.equal((await submit(other)).error,'attempt_not_found');
    assert.equal((await submit(owner)).passed,true);assert.equal((await submit(owner)).score,1);assert.equal((await submit(other)).error,'attempt_not_found');
    assert.equal(Number((await one('SELECT COUNT(*) AS n FROM verified_skills WHERE assessment_id=?',attempt)).n),1);
    assert.equal(Number((await one('SELECT COUNT(*) AS n FROM certificates WHERE assessment_id=?',attempt)).n),0);
  });
  await test('historical archive remains in the owner export only',async()=>{
    await run('INSERT INTO certificates (id,user_id,assessment_id,skill,score,total_questions,certificate_code,issue_date,created_at) VALUES (?,?,?,?,?,?,?,?,?)',randomUUID(),owner,attempt,'Synthetic archived record',1,1,randomUUID(),stamp,stamp);
    assert.equal((await getUserCareerDataSnapshot(owner)).legacyAssessmentRecords,undefined);
    assert.equal((await getUserCareerDataSnapshot(owner,true)).legacyAssessmentRecords.length,1);
    assert.equal((await getUserCareerDataSnapshot(other,true)).legacyAssessmentRecords.length,0);
  });
  await test('suspension hides previously indexed facts on a repeated request',async()=>{
    await db.transaction(async tx=>{
      await tx.prepare("UPDATE learning_sources SET enabled=0 WHERE id='software-carpentry'").run();
      try{assert.equal((await searchLearning(owner,new URLSearchParams({provider:'Software Carpentry'}))).total,0);}
      finally{await tx.prepare("UPDATE learning_sources SET enabled=1 WHERE id='software-carpentry'").run();}
    });
  });
  await test('R2 discovery separates free courses from free certificates, paid exams and free materials',async()=>{
    const freeCert=await searchAll(owner,{price:'free_certificate'});
    const paidCert=await searchAll(owner,{price:'paid_certificate'});
    const freeAll=await searchAll(owner,{price:'free'});
    if(catalogSnapshot['swayam-catalog']?.length){
      assert.ok(paidCert.some(i=>i.provider==='SWAYAM' && i.offers.some(o=>o.classification==='paid_exam')));
      assert.ok(!freeCert.some(i=>i.provider==='SWAYAM'));
    }
    if(catalogSnapshot['greatlearning-sitemap']?.length){
      assert.ok(paidCert.some(i=>i.provider==='Great Learning Academy' && i.offers.some(o=>o.classification==='free_with_paid_certificate')));
      assert.ok(!freeCert.some(i=>i.provider==='Great Learning Academy'));
    }
    if(catalogSnapshot['skillsbuild-credentials']?.length){
      assert.ok(freeCert.some(i=>i.provider==='IBM SkillsBuild'));
    }
    assert.ok(!freeAll.some(i=>Object.prototype.hasOwnProperty.call(i,'rating')||Object.prototype.hasOwnProperty.call(i,'enrolledCount')));
    const shortItems=await searchLearning(owner,new URLSearchParams({duration:'short'}));
    assert.ok(shortItems.items.every(i=>i.durationBucket==='short'));
  });
  await test('R2 recommendations integrate resume, ATS, projects, education and saved jobs with free tie-breaking',async()=>{
    const r2User=randomUUID();
    await run('INSERT INTO users (id,name,session_token,created_at,updated_at,last_active_at) VALUES (?,?,?,?,?,?)',r2User,'R2 Learner',r2User,stamp,stamp,stamp);
    await run("INSERT INTO student_profiles (id,user_id,institution,degree,field_of_study,graduation_year,coursework,created_at,updated_at) VALUES (?,?,?,?,?,2027,?,?,?)",randomUUID(),r2User,'IIT Fixture','B.Tech','Computer Science',JSON.stringify(['Data Structures','Cloud Computing']),stamp,stamp);
    await run("INSERT INTO user_career_goals (id,user_id,target_role,experience_level,created_at,updated_at) VALUES (?,?,?,?,?,?)",randomUUID(),r2User,'Cloud engineer','student',stamp,stamp);
    const cv=(await saveResumeVersion(r2User,null,{personalInfo:{fullName:'R2 Learner'},skills:['Python']},'R2 Baseline')).resumeId;
    await run('INSERT INTO resume_analyses (id,user_id,resume_id,file_type,analyzed_at,ats_score,keyword_score,formatting_score,section_score,analysis_status,missing_keywords,created_at) VALUES (?,?,?,?,?,60,55,70,60,?,?,?)',randomUUID(),r2User,cv,'text',stamp,'complete',JSON.stringify(['Kubernetes','Docker']),stamp);
    await createJobApplication(r2User,{jobTitle:'Cloud engineer',company:'Fixture Cloud',status:'Saved',descriptionSnippet:'Azure Linux'});
    const recs=await searchLearning(r2User,new URLSearchParams(),true);
    assert.ok(recs.total>0);
    assert.ok(recs.items.every(i=>i.reason && (i.covered.length>0 || i.roleMatch)));
    const {catalogStatus}=await import('./discover_learning.mjs');
    const st=await catalogStatus(db,{now:new Date().toISOString()});
    assert.equal(st.totals.verifiedItems,original.flatMap(s=>s.items).length+additions.length);
  });
  console.log((port?'PostgreSQL':'SQLite')+' learning workflow: '+passed+' groups passed.');
}finally{await closeDb();mock.timers.reset();}
