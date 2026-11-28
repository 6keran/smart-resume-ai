// Offline synthetic source fixtures. Only the separately identified bootstrap check uses shipped publisher data.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import manifest from '../src/server/services/learning/providers/catalogSources.json' with {type:'json'};
import snapshot from '../src/server/services/learning/providers/catalogSnapshot.json' with {type:'json'};
import { readLearningSchema } from '../src/server/db/learningSchema.mjs';
import { getDb } from '../src/server/db/adapter.ts';
import { readVerifiedItem } from '../src/server/services/learning/catalog.ts';
import { installCatalogSources } from '../src/server/services/learning/providers/catalogRegistry.ts';
import { registerSource, approveSource } from '../src/server/services/learning/sourcePolicy.ts';
import { classifyOffer } from '../src/server/services/learning/verification.ts';
import { liveCatalog } from './learning_catalog_adapters.mjs';
import { catalogClient, CatalogAccessError, robotsPolicy } from './learning_public_http.mjs';
import { refreshCatalogs, writeSnapshot } from './discover_learning.mjs';

const stamp='2026-11-28T06:00:00.000Z';
const clock=()=>stamp;
const source=id=>manifest.find(s=>s.id===id);
const microsoft=source('microsoft-beginner-curricula');
const python=source('python-howtos');
const agents=source('hugging-face-agents');
const ok=text=>({status:200,text});
const readPage=(adapter,src,cursor=null,extra={})=>adapter.readPage({entryUrl:src.entry,cursor,signal:new AbortController().signal,...extra});
const index=(keys,extra='')=>'<section id="python-howtos">'+keys.map(k=>'<a href="'+k+'.html#section">Example '+k+'</a>').join('')+extra+'</section>';
const tutorial=key=>ok('<html lang="en"><h1>Example <code>'+key+'</code><a href="#heading">¶</a></h1></html>');
const agentIntro='AI Agents Course. Discover the course’s syllabus. This free course covers AI agents. ';
const award='The Certification Process You can choose the audit track. The certification process is completely free: '
  +'To get a certificate of completion: complete Unit 1, one of the use case assignments and the final challenge. '
  +'There is no deadline for the certification process. What is the recommended pace?';
let passed=0;
async function check(label,fn){
  await fn();
  console.log('PASS',++passed,label);
}

await check('Microsoft accepts only active owned licensed curricula and reads the official README',async()=>{
  const name='fixture-for-beginners', url='https://github.com/microsoft/'+name;
  const repo={id:101,name,html_url:url,owner:{login:'Microsoft'},license:{spdx_id:'MIT'},fork:false,private:false,archived:false,
    description:'A 4-week, 8-lesson fixture curriculum.',topics:['python']};
  const repos=[repo,repo,{...repo,archived:true,id:102},{...repo,license:null,id:103},{...repo,fork:true,id:104},
    {...repo,private:true,id:105},{...repo,owner:{login:'another-publisher'},id:106},{...repo,html_url:'https://wrong.example.test/',id:107}];
  const requests=[];
  const read=async(address,options)=>{
    requests.push([address,options.method]);
    if(address.startsWith(microsoft.listing+'?'))return ok(JSON.stringify({total_count:repos.length,incomplete_results:false,items:repos}));
    if(address===url){assert.equal(options.method,'HEAD');return ok('');}
    assert.equal(address,'https://api.github.com/repos/microsoft/'+name+'/readme');
    return ok(JSON.stringify({encoding:'base64',size:37,content:Buffer.from('# Example Systems for Beginners\nEight lessons.').toString('base64')}));
  };
  const page=await readPage(liveCatalog(microsoft,{read,clock}),microsoft);
  assert.equal(page.items.length,1); assert.equal(page.nextCursor,null);
  const [item]=page.items;
  assert.equal(item.providerKey,'101');assert.equal(item.title,'Example Systems for Beginners');
  assert.equal(item.details.duration,'4 weeks');assert.equal(item.details.license,'MIT');
  assert.deepEqual(item.facets.map(f=>f.key),['python','example systems']);
  assert.equal(item.offers[0].access,'free');assert.equal(classifyOffer(item.offers[0],'IN',stamp),'unknown');
  assert.equal(requests.length,3);
});

await check('incomplete repository search, conflicting keys and conflicting canonical URLs stop publication',async()=>{
  const make=async rows=>readPage(liveCatalog(microsoft,{read:async()=>ok(JSON.stringify(rows)),clock}),microsoft);
  await assert.rejects(make({items:[],incomplete_results:true,total_count:0}),{reason:'transient'});
  await assert.rejects(make({items:[],incomplete_results:false,total_count:8}),{reason:'transient'});
  const repo=(id,name)=>({id,name,html_url:'https://github.com/microsoft/'+name,owner:{login:'microsoft'},
    license:{spdx_id:'MIT'},private:false,fork:false,archived:false});
  for(const rows of [[repo(1,'x-for-beginners'),repo(1,'y-for-beginners')],[repo(1,'x-for-beginners'),repo(2,'x-for-beginners')]])
    await assert.rejects(make({items:rows,incomplete_results:false,total_count:2}),/conflict/i);
});

await check('Python deduplicates fragments, ignores off-site links and verifies the canonical heading',async()=>{
  const called=[];
  const html=index(['alpha','alpha'],'<a href="//elsewhere.example.test/3/howto/out.html">Outside</a><a href="index.html#top">Top</a>');
  const read=async url=>{called.push(url);return url===python.listing?ok(html):tutorial('alpha');};
  const page=await readPage(liveCatalog(python,{read,clock}),python);
  assert.deepEqual(called,[python.listing,python.entry+'alpha.html']);
  assert.equal(page.items.length,1);assert.equal(page.nextCursor,null);
  assert.equal(page.items[0].details.language,'en');assert.equal(page.items[0].offers[0].credential,'unknown');
  const changed=liveCatalog(python,{clock,read:async url=>url===python.listing?ok(html):tutorial('changed')});
  await assert.rejects(readPage(changed,python),/title requires review/);
});

await check('a narrower approval skips detail requests before contacting either content or README APIs',async()=>{
  const seen=[];
  const read=async url=>{seen.push(url);return ok(index(['alpha']));};
  const page=await readPage(liveCatalog(python,{read,clock}),python,null,{allowedPaths:[python.entry+'other/']});
  assert.deepEqual(page.items,[]);assert.deepEqual(seen,[python.listing]);
  const repo={id:17,name:'example-for-beginners',html_url:'https://github.com/microsoft/example-for-beginners',
    owner:{login:'microsoft'},license:{spdx_id:'MIT'},private:false,fork:false,archived:false};
  seen.length=0;
  const msRead=async url=>{seen.push(url);return ok(JSON.stringify({total_count:1,incomplete_results:false,items:[repo]}));};
  const ms=await readPage(liveCatalog(microsoft,{read:msRead,clock}),microsoft,null,{allowedPaths:[microsoft.entry+'other/']});
  assert.deepEqual(ms.items,[]);assert.equal(seen.length,1);assert.ok(seen[0].startsWith(microsoft.listing+'?'));
});

await check('free certification needs current course, fee, award and deadline evidence together',async()=>{
  const offering=async body=>(await readPage(liveCatalog(agents,{clock,read:async()=>ok('<article>'+body+'</article>')}),agents)).items[0];
  const current=await offering(agentIntro+award);
  assert.equal(classifyOffer(current.offers[0],'GLOBAL',stamp),'free_with_free_certificate');
  assert.equal(current.offers[0].terms.issuer,agents.name);
  for(const changed of [award.replace('completely free','available'),award.replace('no deadline','a deadline'),
      award.replace('completely free:', 'completely free until next month:'),award.replace('final challenge','last unit'),
      award.replace('What is the recommended pace?', 'A fee applies. What is the recommended pace?')]){
    const item=await offering(agentIntro+changed);
    assert.equal(item.offers[0].access,'free');assert.equal(item.offers[0].credential,'unknown');
    assert.equal(classifyOffer(item.offers[0],'GLOBAL',stamp),'unknown');
  }
  assert.deepEqual((await offering(agentIntro.replace('This free course','This course')+award)).offers,[]);
  await assert.rejects(offering('An unrelated page'),/identity requires review/);
});

await check('seven cost and award classes retain verified fees, markets, dates and amount basis',async()=>{
  const base={market:'GLOBAL',tier:'Synthetic tier',locator:'Synthetic evidence',checkedAt:stamp,expiresAt:'2026-12-05T06:00:00.000Z',
    outcome:'verified',terms:{accessLocator:'fixture access',credentialLocator:'fixture award',issuer:'Fixture issuer'}};
  const cases=[['free','certificate','free','free_with_free_certificate'],['free','certificate','paid','free_with_paid_certificate'],
    ['audit','certificate','paid','audit_with_paid_certificate'],['paid','certificate','included','paid_including_certificate'],
    ['free','none','none','free_material'],['unknown','exam','paid','paid_exam'],['free','unknown','unknown','unknown']];
  for(const [access,credential,fee,kind] of cases)assert.equal(classifyOffer({...base,access,credential,fee},'IN',stamp),kind);
  const paid={...base,market:'IN',access:'free',credential:'certificate',fee:'paid',amount:{minor:1000,currency:'INR',scale:2,basis:'certificate'}};
  assert.equal(classifyOffer(paid,'US',stamp),'unknown');assert.equal(classifyOffer(paid,'IN',paid.expiresAt),'unknown');
  assert.equal(classifyOffer({...paid,fee:'free'},'IN',stamp),'unknown');
});

await check('robots groups, tied allow rules, crawl delays and origin restrictions are enforced before a request',async()=>{
  const url='https://fixture.example.test/catalog/allowed', origin=new URL(url).origin, calls=[];
  const robots='User-agent: *\nDisallow: /\nUser-agent: SmartResumeAI-SourceReview\nDisallow: /catalog/*\nAllow: /catalog/allowed$\nCrawl-delay: 3';
  assert.equal(robotsPolicy('User-agent: *\nAllow: /a\nDisallow: /a','/a').allowed,true);
  const read=catalogClient({origins:[origin]},async(address,cap,method,options)=>{
    calls.push({address,method,interval:options.intervalMs});
    return ok(address.endsWith('robots.txt')?robots:'fixture');
  });
  await read(url,{method:'HEAD'});assert.equal(calls.at(-1).interval,3000);
  await assert.rejects(read(url+'-blocked'),{reason:'blocked'});
  await assert.rejects(read('https://other.example.test/catalog/allowed'),{reason:'blocked'});
  assert.deepEqual(calls.map(c=>c.address),[origin+'/robots.txt',url]);
});

await check('redirects and permission blocks stop, 404/410 are item outcomes, and throttles expose backoff',async()=>{
  const url='https://fixture.example.test/catalog/a', src={origins:[new URL(url).origin]};
  for(const status of [301,302,401,403,404,410,429,503]){
    const calls=[];
    const read=catalogClient(src,async address=>{calls.push(address);return address.endsWith('robots.txt')?{status:404,text:''}:
      {status,text:'',retryAfter:'150',location:'https://moved.example.test/catalog/a'};});
    if([404,410].includes(status))assert.equal((await read(url)).status,status);
    else if(status===429||status===503)await assert.rejects(read(url),{reason:'transient',seconds:150});
    else await assert.rejects(read(url),{reason:'blocked'});
    assert.equal(calls.length,2);
  }
  for(const robots of [{status:403,text:''},ok('<html>Sign in</html>')]){
    const read=catalogClient(src,async address=>{assert.ok(address.endsWith('/robots.txt'));return robots;});
    await assert.rejects(read(url),{reason:'blocked'});
  }
});

await check('R2 general-purpose extractors and Indian MOOC/AICTE/NPTEL adapters handle fees and duplicate prevention',async()=>{
  const swayamSrc=source('swayam-catalog');
  const aicteSrc=source('aicte-swayam');
  const payloadObj={data:{payload:{
    category_list:[{code:'C1',value:'Computer Science'}],
    courses:[
      {course_id:'sw_cs_1',latest_offered_course_id:'noc26_cs01',nc_code:'CEC',title:'Python for Data Science',duration_weeks:8,course_language:'English',instructor_name:'Dr. Fixture',instructor_institute:'IIT Fixture',credits:4,course_level:'Undergraduate',category:['C1']},
      {course_id:'sw_aicte_1',latest_offered_course_id:'aicte26_01',nc_code:'AICTE',title:'Cloud Basics for Engineers',duration_weeks:4,course_language:'English',instructor_institute:'AICTE Hub',credits:2,course_level:'Introductory',category:['C1']},
      {course_id:'sw_aicte_1',latest_offered_course_id:'aicte26_01',nc_code:'AICTE',title:'Cloud Basics for Engineers',duration_weeks:4,course_language:'English',instructor_institute:'AICTE Hub',credits:2,course_level:'Introductory',category:['C1']},
    ],
  }}};
  const innerJson=JSON.stringify(payloadObj);
  const encodedStr=JSON.stringify(innerJson); // quoted string for __next_f.push([1,"..."])
  const swayamHtml=`<script>self.__next_f.push([1,${encodedStr}])</script>`;
  const swayamAdapter=liveCatalog(swayamSrc,{clock,read:async url=>url===swayamSrc.listing?ok(swayamHtml):ok('')});
  const sPage=await readPage(swayamAdapter,swayamSrc);
  assert.equal(sPage.items.length,1);
  assert.equal(classifyOffer(sPage.items[0].offers[0],'GLOBAL',stamp),'paid_exam');
  const aicteAdapter=liveCatalog(aicteSrc,{clock,read:async url=>url===aicteSrc.listing?ok(swayamHtml):ok('')});
  const aPage=await readPage(aicteAdapter,aicteSrc);
  assert.equal(aPage.items.length,1);
  assert.equal(aPage.items[0].title,'Cloud Basics for Engineers');

  const nptelSrc=source('nptel-catalog');
  const nptelHtml=`<div class="course-card"><a href="/courses/106106182"><div class="name">NOC:Deep Learning</div><div class="discipline">Computer Science</div><span>Prof. Test</span><span>IIT Madras</span></a></div>`;
  const nptelJson=JSON.stringify({nodes:[{type:'data',data:[{title:1,selfPaced:true,professor:2,instituteName:3},'NOC:Deep Learning','Prof. Test','IIT Madras']}]});
  const nptelAdapter=liveCatalog(nptelSrc,{clock,read:async url=>url===nptelSrc.listing?ok(nptelHtml):ok(nptelJson)});
  const nPage=await readPage(nptelAdapter,nptelSrc);
  assert.equal(nPage.items[0].title,'Deep Learning');
  assert.equal(classifyOffer(nPage.items[0].offers[0],'GLOBAL',stamp),'paid_exam');
});

await check('R2 global catalog, JSON-LD, sitemap and Next.js adapters distinguish free vs paid certificates accurately',async()=>{
  const glSrc=source('greatlearning-sitemap');
  const glAdapter=liveCatalog(glSrc,{clock,read:async url=>url===glSrc.listing
    ? ok('<urlset><url><loc>https://www.mygreatlearning.com/academy/learn-for-free/courses/sql-for-data-science</loc></url></urlset>')
    : ok('<html lang="en"><h1>SQL for Data Science</h1><meta name="description" content="Learn SQL queries."><body>Beginner level 2.5 learning hrs Instructor: Jane Doe Skills you will gain SQL, Joins</body></html>')});
  const glPage=await readPage(glAdapter,glSrc);
  assert.equal(classifyOffer(glPage.items[0].offers[0],'GLOBAL',stamp),'free_with_paid_certificate');

  const ccSrc=source('cognitiveclass-sitemap');
  const ccAdapter=liveCatalog(ccSrc,{clock,read:async url=>{
    if(url===ccSrc.listing)return ok('<urlset><url><loc>https://cognitiveclass.ai/courses/free-cert-course</loc></url><url><loc>https://cognitiveclass.ai/courses/no-cert-course</loc></url></urlset>');
    const hasCert=url.endsWith('free-cert-course');
    const ld=JSON.stringify({'@type':'Course',name:hasCert?'Python 101':'Open Notes',description:'Learn Python',inLanguage:'en',educationalLevel:'Beginner',offers:{price:0,category:'Free'},teaches:['Python']});
    return ok(`<html lang="en"><script type="application/ld+json">${ld}</script><body>${hasCert?'Certificate Certificate Offered':'No Certificate Offered'} Estimated Effort 3 Hours</body></html>`);
  }});
  const ccItems=(await readPage(ccAdapter,ccSrc)).items;
  const certItem=ccItems.find(i=>i.providerKey==='free-cert-course');
  const noCertItem=ccItems.find(i=>i.providerKey==='no-cert-course');
  assert.equal(classifyOffer(certItem.offers[0],'GLOBAL',stamp),'free_with_free_certificate');
  assert.equal(classifyOffer(noCertItem.offers[0],'GLOBAL',stamp),'free_material');

  const msSrc=source('mslearn-catalog-api');
  const msAdapter=liveCatalog({...msSrc,maxItems:4,pageSize:4},{clock,read:async url=>url===msSrc.listing
    ? ok(JSON.stringify({
        learningPaths:[{uid:'lp.azure',title:'Azure Fundamentals Path',url:'https://learn.microsoft.com/en-us/training/paths/azure-fundamentals/?wt.mc_id=test',duration_in_minutes:180,levels:['beginner'],products:['azure']}],
        certifications:[{uid:'cert.az900',title:'Microsoft Certified: Azure Fundamentals',url:'https://learn.microsoft.com/en-us/credentials/certifications/azure-fundamentals/',levels:['beginner'],products:['azure'],certification_type:'fundamentals'}],
      }))
    : ok('')});
  const msItems=(await readPage(msAdapter,{...msSrc,maxItems:4,pageSize:4})).items;
  assert.equal(classifyOffer(msItems.find(i=>i.kind==='course').offers[0],'GLOBAL',stamp),'free_material');
  assert.equal(classifyOffer(msItems.find(i=>i.kind==='certification').offers[0],'GLOBAL',stamp),'paid_exam');

  const sbSrc=source('skillsbuild-credentials');
  const sbNext=JSON.stringify({props:{pageProps:{pageData:{digitalCredentialsPage:{digitalCredentialsSection:{credentials:[{adultLearnersCredentials:{nodes:[{id:'sb1',title:'Cloud Computing Fundamentals',badgeFields:{description:'Learn cloud basics.',duration:'6 hours',languages:'English'},badgesDomains:{nodes:[{name:'Cloud'}]},badgesSkillAreas:{nodes:[{name:'Cloud Computing'}]},badgesTypes:{nodes:[{name:'Foundations'}]}}]} }]}}}}}});
  const sbAdapter=liveCatalog({...sbSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===sbSrc.listing?ok(`<script id="__NEXT_DATA__" type="application/json">${sbNext}</script>`):ok('')});
  const sbItems=(await readPage(sbAdapter,{...sbSrc,maxItems:2,pageSize:2})).items;
  assert.equal(classifyOffer(sbItems[0].offers[0],'GLOBAL',stamp),'free_with_free_certificate');

  const exSrc=source('skillshop-exceedlms');
  const exAdapter=liveCatalog({...exSrc,categories:['7836-grow-with-google'],maxItems:2,pageSize:2},{clock,read:async url=>url.includes('catalog/list')
    ? ok('<a href="/student/path/123-google-ads">Ads</a>')
    : ok('<html lang="en"><title>Google Ads Basics : Google</title><body>About this course Learn Ads fundamentals Duration 2.5h Difficulty Beginner On completion of this course, you will earn a Badge/Award</body></html>')});
  assert.equal(classifyOffer((await readPage(exAdapter,{...exSrc,categories:['7836-grow-with-google'],maxItems:2,pageSize:2})).items[0].offers[0],'GLOBAL',stamp),'free_with_free_certificate');

  const saylorSrc=source('saylor-moodle');
  const saylorAdapter=liveCatalog({...saylorSrc,categories:['9'],maxItems:2,pageSize:2},{clock,read:async url=>url.includes('index.php')
    ? ok('<a href="https://learn.saylor.org/course/cs101">CS101</a>')
    : ok('<html lang="en"><title>Course: CS101 | Saylor University</title><body>Time: 40 hours Free Certificate Learn core programming principles and software design in CS101. Course Syllabus</body></html>')});
  assert.equal(classifyOffer((await readPage(saylorAdapter,{...saylorSrc,categories:['9'],maxItems:2,pageSize:2})).items[0].offers[0],'GLOBAL',stamp),'free_with_free_certificate');

  const mitSrc=source('mit-ocw');
  const mitAdapter=liveCatalog({...mitSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===mitSrc.listing
    ? ok('<sitemapindex><sitemap><loc>https://ocw.mit.edu/courses/6-001/sitemap.xml</loc></sitemap></sitemapindex>')
    : ok(JSON.stringify({course_title:'Structure and Interpretation of Computer Programs',course_description:'Foundational CS course.',level:['Undergraduate'],topics:[['Computer Science']],instructors:[{title:'Hal Abelson'}]}))});
  assert.equal(classifyOffer((await readPage(mitAdapter,{...mitSrc,maxItems:2,pageSize:2})).items[0].offers[0],'GLOBAL',stamp),'free_material');

  const webSrc=source('webdev-learn');
  const webAdapter=liveCatalog({...webSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===webSrc.listing
    ? ok('<a href="/learn/css">Learn CSS</a>')
    : ok('<html lang="en"><title>Learn CSS | web.dev</title><meta name="description" content="Modern CSS guide."></html>')});
  assert.equal(classifyOffer((await readPage(webAdapter,{...webSrc,maxItems:2,pageSize:2})).items[0].offers[0],'GLOBAL',stamp),'free_material');

  const fsoSrc=source('fullstackopen-helsinki');
  const fsoAdapter=liveCatalog(fsoSrc,{clock,read:async url=>url.includes('/about/')
    ? ok('The course is totally free of charge and you can get a certificate and even ECTS credits for free.')
    : ok('<html lang="en"><h1>Full Stack Open</h1></html>')});
  assert.equal(classifyOffer((await readPage(fsoAdapter,fsoSrc)).items[0].offers[0],'GLOBAL',stamp),'free_with_free_certificate');

  const hfSrc=source('huggingface-learn');
  const hfAdapter=liveCatalog({...hfSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===hfSrc.listing
    ? ok('<a href="/learn/llm-course">LLM</a>')
    : ok('<html lang="en"><title>LLM Course · Hugging Face</title><body>Welcome to this free course covering LLMs.</body></html>')});
  const hfItems=(await readPage(hfAdapter,{...hfSrc,maxItems:2,pageSize:2})).items;
  assert.equal(hfItems[0].offers[0].access,'free');

  const alisonSrc=source('alison-catalog');
  const alisonAdapter=liveCatalog({...alisonSrc,categories:['engineering'],maxItems:2,pageSize:2},{clock,read:async url=>url.includes('/courses/')
    ? ok('<a href="https://alison.com/course/thermodynamics-basics">Thermo</a>')
    : ok('<html lang="en"><h1>Thermodynamics Basics</h1><meta name="description" content="Learn thermodynamics fundamentals."><body>Intermediate 2-3 Hours CPD Accredited Free Online Course</body></html>')});
  const alisonItems=(await readPage(alisonAdapter,{...alisonSrc,categories:['engineering'],maxItems:2,pageSize:2})).items;
  assert.equal(classifyOffer(alisonItems[0].offers[0],'GLOBAL',stamp),'free_with_paid_certificate');

  const awsSrc=source('aws-certification');
  const awsAdapter=liveCatalog({...awsSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===awsSrc.listing
    ? ok('<a href="/certification/certified-cloud-practitioner/">CLF</a>')
    : ok('<html lang="en"><title>AWS Certified Cloud Practitioner | AWS</title><meta name="description" content="Cloud exam."><body>Foundational 90 minutes CLF-C02 Cost: 100 USD</body></html>')});
  const awsItems=(await readPage(awsAdapter,{...awsSrc,maxItems:2,pageSize:2})).items;
  assert.equal(classifyOffer(awsItems[0].offers[0],'GLOBAL',stamp),'paid_exam');
  assert.equal(awsItems[0].offers[0].amount.minor,10000);

  const compSrc=source('comptia-certifications');
  const compAdapter=liveCatalog({...compSrc,maxItems:2,pageSize:2},{clock,read:async url=>url===compSrc.listing
    ? ok('<a href="/en-us/certifications/security/">Security+</a>')
    : ok('<html lang="en"><title>Security+ Certification | CompTIA</title><meta name="description" content="Cybersecurity cert."><body>Intermediate SY0-701</body></html>')});
  const compItems=(await readPage(compAdapter,{...compSrc,maxItems:2,pageSize:2})).items;
  assert.equal(classifyOffer(compItems[0].offers[0],'GLOBAL',stamp),'paid_exam');

  const faoSrc=source('fao-elearning');
  const faoAdapter=liveCatalog({...faoSrc,categories:['32'],maxItems:2,pageSize:2},{clock,read:async url=>url.includes('index.php')
    ? ok('<a href="https://elearning.fao.org/course/view.php?id=530">Food Safety</a>')
    : ok('<html lang="en"><title>Course: Food Safety Systems | FAO elearning Academy</title><meta name="description" content="Food safety training."><body>4 hours Digital Badge certification</body></html>')});
  const faoItems=(await readPage(faoAdapter,{...faoSrc,categories:['32'],maxItems:2,pageSize:2})).items;
  assert.equal(classifyOffer(faoItems[0].offers[0],'GLOBAL',stamp),'free_with_free_certificate');
});

await check('an incomplete snapshot leaves the previous file intact and releases its writer lock',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'r1-catalog-fixture-')), file=path.join(dir,'snapshot.json');
  const currentSource={...python,reviewedAt:'2020-01-01T00:00:00.000Z',expiresAt:'2099-01-01T00:00:00.000Z'};
  const initial='{"previous":[]}\n';
  try{
    await writeFile(file,initial);
    const broken=()=>({pageTimeoutMs:2000,readPage:async()=>{throw new Error('Synthetic failure');}});
    await assert.rejects(writeSnapshot([currentSource],file,broken),/Synthetic failure/);
    assert.equal(await readFile(file,'utf8'),initial);
    const valid=src=>liveCatalog(src,{read:async url=>url===src.listing?ok(index(['alpha'])):tutorial('alpha')});
    await writeSnapshot([currentSource],file,valid);
    assert.equal(JSON.parse(await readFile(file,'utf8'))[python.id][0].providerKey,'alpha');
  }finally{await rm(file,{force:true});await rmdir(dir);}
});

const args=process.argv.slice(2), port=Number(args[1]);
assert.ok(!args.length || (args.length===2 && args[0]==='--postgres-port' && Number.isInteger(port) && port>0 && port<65536));
const schema='catalog_fixture_'+randomUUID().replaceAll('-','');
let pgAdmin, sqliteFile;
if(args.length){
  const connection=new URL('postgresql://discovery_fixture:synthetic_fixture@127.0.0.1:'+port+'/discovery_fixture');
  pgAdmin=new pg.Client({connectionString:connection.href,ssl:false,connectionTimeoutMillis:3000});
  await pgAdmin.connect();await pgAdmin.query('CREATE SCHEMA '+schema);
  connection.searchParams.set('options','-c search_path='+schema);
  Object.assign(process.env,{POSTGRES_URL:connection.href,DB_PROVIDER:'postgres',PLAYWRIGHT_TEST:'0'});
}else{
  const root=path.resolve('data/test_sandboxes');await mkdir(root,{recursive:true});
  sqliteFile=path.join(await mkdtemp(path.join(root,'catalog-fixture-')),'fixture.sqlite');
  Object.assign(process.env,{PLAYWRIGHT_TEST:'1',DB_PROVIDER:'sqlite',PLAYWRIGHT_TEST_DB_PATH:sqliteFile});
}
const db=getDb(), one=(sql,...values)=>db.prepare(sql).get(...values), run=(sql,...values)=>db.prepare(sql).run(...values);
const now=new Date(Math.max(Date.parse(stamp),...Object.values(snapshot).flat().map(item=>Date.parse(item.checkedAt)))+1000);
const dbClock=()=>now.toISOString();
const advance=seconds=>now.setTime(now.valueOf()+seconds*1000);
const src={...python,id:'fixture-source',providerId:'fixture-provider',entry:'https://fixture.example.test/3/howto/',
  listing:'https://fixture.example.test/3/howto/index.html',paths:['https://fixture.example.test/3/howto/'],expiresAt:'2099-01-01T00:00:00.000Z'};
let keys=['alpha','bravo'], failBravo=false, denied=false;
const status=new Map();
const read=async url=>{
  if(denied)throw new CatalogAccessError('blocked','Synthetic provider blocked access');
  if(url===src.listing)return ok(index(keys));
  const key=path.posix.basename(new URL(url).pathname,'.html');
  if(failBravo && key==='bravo')throw new CatalogAccessError('transient','Synthetic service unavailable',120);
  if(status.has(key))return {status:status.get(key),text:''};
  return tutorial(key);
};
const refresh=()=>refreshCatalogs(db,[src],{clock:dbClock,maxPages:1,makeAdapter:(source,options)=>liveCatalog(source,{...options,read})});
const job=()=>one('SELECT status,attempts,page_count,last_outcome,due_at FROM learning_discovery_jobs WHERE source_id=? ORDER BY due_at DESC LIMIT 1',src.id);
const course=key=>one('SELECT id,state FROM external_learning_items WHERE source_id=? AND provider_key=?',src.id,key);
let alphaId;
try{
  if(pgAdmin)assert.equal((await one('SELECT current_schema() AS n')).n,schema);
  else assert.equal((await one('PRAGMA database_list')).file,sqliteFile);
  await db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES ('synthetic-owner')");
  await db.exec(readLearningSchema());
  await check('shipped source bootstrap is selective, idempotent and preserves a reviewer suspension',async()=>{
    await installCatalogSources(db,dbClock(),new Set([agents.id]));
    assert.equal(Number((await one('SELECT count(*) AS n FROM learning_sources')).n),1);
    await installCatalogSources(db,dbClock());
    const initial=await db.prepare('SELECT id,source_id FROM external_learning_items ORDER BY id').all();
    assert.equal(initial.length,Object.values(snapshot).flat().length);
    const id=initial.find(item=>item.source_id===agents.id).id;
    assert.equal((await readVerifiedItem(db,id,'GLOBAL',dbClock())).offers[0].classification,'free_with_free_certificate');
    await run("UPDATE learning_sources SET enabled=0,approval='paused' WHERE id=?",agents.id);
    await installCatalogSources(db,dbClock());
    assert.equal(await readVerifiedItem(db,id,'GLOBAL',dbClock()),null);
    assert.deepEqual(await db.prepare('SELECT id,source_id FROM external_learning_items ORDER BY id').all(),initial);
  });
  await run("INSERT INTO learning_providers VALUES (?,'Synthetic provider','fixture.example.test','publisher')",src.providerId);
  await registerSource(db,src.id,src.providerId,'official_catalog',src.entry);
  const policy={owner:'Synthetic reviewer',termsUrl:src.entry+'terms',reviewedAt:dbClock(),attribution:'Fixture publisher',
    retention:'Synthetic facts',allowedPaths:src.paths,trackingParams:[],groups:['identity','facets','offers','details'],intervalSeconds:2};
  assert.equal(await approveSource(db,src.id,1,policy,src.expiresAt,dbClock()),true);
  await check('weekly scheduling is idempotent and publishes one page with its durable cursor',async()=>{
    assert.equal((await refresh()).published,1);alphaId=(await course('alpha')).id;
    assert.equal((await one('SELECT cursor_value FROM learning_sources WHERE id=?',src.id)).cursor_value,'alpha');
    assert.equal((await refresh()).published,0);
    assert.equal(Number((await one('SELECT count(*) AS n FROM learning_discovery_jobs WHERE source_id=?',src.id)).n),1);
    await run("INSERT INTO user_learning_tracking (id,user_id,item_id,saved,updated_at) VALUES ('bookmark','synthetic-owner',?,1,?)",alphaId,dbClock());
  });
  await check('a saved item needs fresh identity evidence to remain in the directory',async()=>{
    assert.ok(await readVerifiedItem(db,alphaId,'GLOBAL',dbClock()));
    const staleAt=new Date(now.valueOf()+31*86400000).toISOString();
    assert.equal(await readVerifiedItem(db,alphaId,'GLOBAL',staleAt),null);
    assert.equal((await one("SELECT saved FROM user_learning_tracking WHERE id='bookmark'")).saved,1);
  });
  await check('transient failure survives worker restart, honors Retry-After and resumes the same item',async()=>{
    advance(3);failBravo=true;assert.equal((await refresh()).retry,1);
    const pending=await job();assert.equal(pending.status,'pending');assert.equal(pending.attempts,1);
    assert.equal(Date.parse(pending.due_at)-now.valueOf(),120000);
    failBravo=false;advance(119);assert.equal((await refresh()).published,0);
    advance(2);assert.equal((await refresh()).published,1);
    assert.equal((await job()).status,'done');assert.equal((await job()).page_count,2);
    assert.equal((await course('alpha')).id,alphaId);assert.equal((await course('bravo')).state,'verified');
    assert.equal((await refresh()).published,0);
  });
  await check('the next scan finds earlier keys, retires 404/410 items and retains saved history',async()=>{
    advance(7*86400);keys=['aardvark','alpha'];status.set('alpha',404);status.set('bravo',410);
    for(let i=0;i<3;i++){assert.equal((await refresh()).published,1);advance(3);}
    assert.equal((await course('aardvark')).state,'verified');assert.equal((await course('alpha')).state,'unavailable');
    assert.equal((await course('bravo')).state,'discontinued');assert.equal(await readVerifiedItem(db,alphaId,'GLOBAL',dbClock()),null);
    assert.equal((await one("SELECT item_id FROM user_learning_tracking WHERE id='bookmark'")).item_id,alphaId);
    assert.equal(Number((await one('SELECT count(*) AS n FROM learning_discovery_jobs WHERE source_id=?',src.id)).n),2);
  });
  await check('loss of catalog eligibility hides a reachable removed item, and a block pauses future runs',async()=>{
    advance(7*86400);keys=['alpha'];status.clear();
    for(let i=0;i<3;i++){assert.equal((await refresh()).published,1);advance(3);}
    assert.equal((await course('aardvark')).state,'unavailable');assert.equal((await course('alpha')).id,alphaId);
    assert.equal((await course('alpha')).state,'verified');
    advance(7*86400);denied=true;
    const second={...agents,id:'fixture-awards',providerId:src.providerId,entry:'https://fixture.example.test/agents/',
      listing:'https://fixture.example.test/agents/intro',paths:['https://fixture.example.test/agents/'],expiresAt:src.expiresAt};
    await registerSource(db,second.id,second.providerId,'official_catalog',second.entry);
    await approveSource(db,second.id,1,{...policy,allowedPaths:second.paths},second.expiresAt,dbClock());
    const result=await refreshCatalogs(db,[src,second],{clock:dbClock,maxPages:2,
      makeAdapter:(s,options)=>liveCatalog(s,{...options,read:s.id===src.id?read:async()=>ok(agentIntro+award)})});
    assert.equal(result.failed,1);assert.equal(result.published,1);
    assert.equal(result.sources[second.id],'published');
    assert.equal((await one('SELECT approval FROM learning_sources WHERE id=?',src.id)).approval,'paused');
    assert.equal((await refresh()).sources[src.id],'review_required');
    assert.equal(await readVerifiedItem(db,alphaId,'GLOBAL',dbClock()),null);
  });
  console.log((pgAdmin?'PostgreSQL':'SQLite')+' R1 catalog suite: '+passed+'/'+passed+' passed.');
}finally{
  await db.close();
  if(pgAdmin){await pgAdmin.query('DROP SCHEMA '+schema+' CASCADE');await pgAdmin.end();}
  if(sqliteFile){
    for(const ext of ['','-wal','-shm','-journal'])await rm(sqliteFile+ext,{force:true});
    await rmdir(path.dirname(sqliteFile));
  }
}
