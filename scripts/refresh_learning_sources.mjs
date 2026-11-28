// Operator command. Fetch only the reviewed public metadata sources and official landing pages.
import { request } from './learning_public_http.mjs';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

async function ok(address) {
  const response=await request(address);
  if(response.status!==200) throw Error('Source returned HTTP '+response.status+' for '+new URL(address).hostname);
  return response.text;
}
async function requireOpenPaths(host) {
  const rules=await request('https://'+host+'/robots.txt',150000);
  // An explicit restriction or unfamiliar robots policy goes back to human review.
  if(rules.status!==404 && (rules.status!==200 || /^(?:Disallow|Crawl-delay):\s*[^\s#]/im.test(rules.text))) throw Error('Review current robots policy for '+host);
}
const checkedAt=new Date().toISOString();
const ph='https://programminghistorian.org';
const sql='https://swcarpentry.github.io/sql-novice-survey/';
const args=process.argv.slice(2);
const page=args.length===0?0:Number(args[1]);
if((args.length && (args.length!==2 || args[0]!=='--page')) || !Number.isSafeInteger(page) || page<0 || page>100) throw Error('Use --page 0 through 100.');
const source='https://api.crossref.org/works?filter=prefix:10.46430&rows=36'+(page?'&offset='+page*36:'');
await requireOpenPaths('programminghistorian.org');
await requireOpenPaths('swcarpentry.github.io');
const policy=await ok(ph+'/en/about');
if(!/CC-BY/i.test(policy) || !/without subscription fee/i.test(policy)) throw Error('Review current publisher rights and access');
const license='https://github.com/swcarpentry/sql-novice-survey/blob/main/LICENSE.md';
const rights=JSON.parse(await ok('https://api.github.com/repos/swcarpentry/sql-novice-survey/license'));
if(rights.encoding!=='base64' || !/CC BY 4\.0/i.test(Buffer.from(rights.content,'base64').toString('utf8'))) throw Error('Review current Carpentries license');
const records=JSON.parse(await ok(source)).message.items;
const items=[];
const skills=['Python','SQL','MySQL','R','PowerShell','QGIS','Git','Markdown','GIS','OpenRefine','JavaScript','HTML','OCR','XML','TEI','Omeka','Pandoc'];
for(const row of records){
  const url=row.resource?.primary?.URL;
  if(!url || !/^https:\/\/programminghistorian\.org\/(en\/lessons|es\/lecciones|fr\/lecons|pt\/licoes)\/[\w-]+$/.test(url)) continue;
  const title=row.title?.[0], authors=(row.author??[]).map(a=>[a.given,a.family].filter(Boolean).join(' ')).filter(Boolean);
  if(!title || /[<>]/.test(title) || !authors.length) continue;
  const response=await request(url);
  if(response.status===404 || response.status===410) {
    items.push({providerKey:row.DOI,url,title,kind:'training',state:response.status===410?'discontinued':'unavailable',locator:'Official HTTP '+response.status,checkedAt});
    continue;
  }
  if(response.status!==200) throw Error('Official link check stopped at HTTP '+response.status);
  if(!/<h1\b/i.test(response.text) || !response.text.toLowerCase().includes(row.DOI.toLowerCase())) continue;
  const language=new URL(url).pathname.split('/')[1];
  items.push({providerKey:row.DOI,url,title,kind:'training',state:'verified',locator:'Crossref DOI '+row.DOI,checkedAt,
    details:{language,format:'Self-paced tutorial',attribution:authors.join(', '),license:'CC BY',access:'Free to read'},
    facets:[{type:'category',key:'Digital humanities'},...skills.filter(s=>title.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(s.toLowerCase())).map(key=>({type:'skill',key}))],
    offers:[{market:'GLOBAL',tier:'Published tutorial',access:'free',credential:'unknown',fee:'unknown',outcome:'verified',
      locator:'Publisher Diamond Open Access policy',checkedAt,expiresAt:new Date(Date.parse(checkedAt)+30*86400000).toISOString()}]});
}
if(!items.length) throw Error('Publisher records could not be verified');
if(!/Databases and SQL/.test(await ok(sql))) throw Error('SQL lesson identity changed');
const output={checkedAt,sources:[
  {id:'programming-historian',name:'Programming Historian',domain:'programminghistorian.org',entry:ph+'/en/lessons/',terms:ph+'/en/about',attribution:'Programming Historian and the credited lesson authors · CC BY',items},
  {id:'software-carpentry',name:'Software Carpentry',domain:'swcarpentry.github.io',entry:sql,terms:license,attribution:'Software Carpentry contributors · CC BY 4.0',
    items:[{providerKey:'sql-novice-survey',url:sql,title:'Databases and SQL',kind:'training',state:'verified',locator:'Official lesson title and setup',checkedAt,
      details:{language:'en',format:'Online lesson',license:'CC BY 4.0'},facets:[{type:'skill',key:'SQL'},{type:'category',key:'Data analysis'}]}]}]};
const dest=fileURLToPath(new URL('../src/server/services/learning/providers/pilot.json',import.meta.url));
const temp=dest+'.'+randomUUID()+'.tmp';
const previous=await readFile(dest,'utf8').then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
const merged=new Map((previous?.sources.find(s=>s.id==='programming-historian')?.items??[]).map(item=>[item.providerKey,item]));
for(const item of items)merged.set(item.providerKey,item);
output.sources[0].items=[...merged.values()];
await writeFile(temp,JSON.stringify(output,null,2)+'\n',{flag:'wx'});
await rename(temp,dest);
console.log('Verified',items.filter(i=>i.state==='verified').length+1,'official offerings from',output.sources.length,'publishers at',checkedAt);
