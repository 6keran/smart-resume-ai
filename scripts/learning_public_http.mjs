import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { BlockList } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { gunzipSync, inflateSync } from 'node:zlib';
import catalogs from '../src/server/services/learning/providers/catalogSources.json' with { type: 'json' };
const hosts=new Set(['api.crossref.org','programminghistorian.org','swcarpentry.github.io','api.github.com','learn.microsoft.com','huggingface.co','training.linuxfoundation.org','www.simplilearn.com']);
for (const source of catalogs) for (const origin of source.origins) hosts.add(new URL(origin).hostname);
const blocked=new BlockList();
for(const [ip,n] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],
  ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]]) blocked.addSubnet(ip,n,'ipv4');
for(const [ip,n] of [['::',128],['::1',128],['fc00::',7],['fe80::',10],['ff00::',8]]) blocked.addSubnet(ip,n,'ipv6');
const last=new Map();
function decodePayload(buffer, encoding, maximum) {
  if (!buffer.length || !encoding || encoding === 'identity') return buffer.toString('utf8');
  const norm = String(encoding).toLowerCase().trim();
  const out = norm === 'gzip' ? gunzipSync(buffer, { maxOutputLength: maximum })
    : norm === 'deflate' ? inflateSync(buffer, { maxOutputLength: maximum })
    : buffer;
  if (out.length > maximum) throw Error('Metadata too large');
  return out.toString('utf8');
}
async function fetchOnce(address, maximum, method, options) {
  const url=new URL(address);
  if(url.protocol!=='https:' || url.port || url.username || url.password || !hosts.has(url.hostname)) throw Error('Unreviewed origin');
  const slot = Math.max(Date.now(), (last.get(url.hostname) ?? 0) + Math.max(1050, options.intervalMs ?? 0));
  last.set(url.hostname, slot);
  await delay(Math.max(0,slot-Date.now()), undefined, {signal:options.signal});
  const addresses=await lookup(url.hostname,{family:4,all:true});
  if(!addresses.length || addresses.some(x=>blocked.check(x.address,'ipv4'))) throw Error('Unapproved network address');
  return new Promise((resolve,reject)=>{
    const timeout = AbortSignal.timeout(options.timeoutMs ?? 25000);
    const req=https.request(url,{method,agent:false,autoSelectFamily:false,family:4,signal:options.signal ? AbortSignal.any([options.signal,timeout]) : timeout,
      lookup:(_host,_options,callback)=>callback(null,addresses[0].address,4),
      headers:{'User-Agent':'SmartResumeAI-SourceReview/1.0','Accept-Encoding':'gzip, deflate, identity'}},res=>{
      let bytes=0; const chunks=[];
      res.on('data',chunk=>{bytes+=chunk.length; if(bytes>maximum) res.destroy(Error('Metadata too large')); else chunks.push(chunk);});
      res.on('error',reject);
      res.on('end',()=>{
        try{
          const text=decodePayload(Buffer.concat(chunks), res.headers['content-encoding'], maximum);
          resolve({status:res.statusCode,text,
            retryAfter:res.headers['retry-after'], remaining:res.headers['x-ratelimit-remaining'], reset:res.headers['x-ratelimit-reset'],
            location:res.headers.location, contentType:res.headers['content-type'], finalUrl:url.href});
        }catch(err){ reject(err); }
      });
    }); req.on('error',reject); req.end();
  });
}
export async function request(address, maximum=1500000, method='GET', options={}) {
  for(let attempt=0; ; attempt++){
    try { return await fetchOnce(address,maximum,method,options); }
    catch(error) {
      const transient = ['TimeoutError', 'AbortError'].includes(error.name) || ['ABORT_ERR', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE', 'ENOTFOUND'].includes(error.code);
      if(options.singleAttempt || options.signal?.aborted || attempt>=2 || !transient) {
        throw Error('Link check failed at '+address,{cause:error});
      }
      await delay(2000*(attempt+1));
    }
  }
}

const identity = 'smartresumeai-sourcereview';
export function robotsPolicy(text, path) {
  const groups = [];
  let agents = [], directives = [];
  function finish() {
    if (agents.length) groups.push({agents, directives});
    agents = []; directives = [];
  }
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase(), value = match[2].trim();
    if (key === 'user-agent') {
      if (directives.length) finish();
      agents.push(value.toLowerCase());
    } else if (agents.length) directives.push([key,value]);
  }
  finish();
  const specificity = group => Math.max(-1,...group.agents.map(a =>
    a === '*' ? 0 : a && identity.includes(a) ? a.length : -1));
  const best = Math.max(-1,...groups.map(specificity));
  let length = -1, allowed = true, intervalMs = 1050;
  for (const group of groups.filter(g => best >= 0 && specificity(g) === best)) {
    for (const [key,value] of group.directives) {
      if (key === 'crawl-delay') {
        const seconds = Number(value);
        if (!Number.isFinite(seconds) || seconds < 0) return {allowed:false, intervalMs};
        intervalMs = Math.max(intervalMs, Math.ceil(seconds * 1000));
      }
      if (!value || !['allow','disallow'].includes(key)) continue;
      const end = value.endsWith('$');
      // Match wildcard-delimited literal pieces without constructing a regex from publisher input.
      const pieces = (end ? value.slice(0,-1) : value).split('*');
      if (!path.startsWith(pieces[0])) continue;
      let at=pieces[0].length, matches=true;
      for(let i=1;i<pieces.length;i++){
        const piece=pieces[i];
        const pos=end && i===pieces.length-1 ? path.length-piece.length : path.indexOf(piece,at);
        if(pos<at || !path.startsWith(piece,pos)){matches=false;break;}
        at=pos+piece.length;
      }
      if(!matches || (end && at!==path.length)) continue;
      const size=Buffer.byteLength(value.replaceAll('*',''));
      if(size>length || (size===length && key==='allow')){length=size;allowed=key==='allow';}
    }
  }
  return {allowed, intervalMs};
}

export class CatalogAccessError extends Error {
  constructor(reason, message, seconds = 0, options) { super(message,options); this.reason = reason; this.seconds = seconds; }
}

function unsuccessful(response, address) {
  const {status} = response;
  if(status===429 || (status===403 && response.remaining==='0') || status>=500 || status===408) {
    const header = response.retryAfter;
    const seconds = header && /^\d+$/.test(header) ? Number(header) : Math.max(0,Math.ceil((Date.parse(header)-Date.now())/1000)) || 0;
    const quota = response.remaining==='0' ? Math.max(0, Number(response.reset) - Math.floor(Date.now()/1000)) || 60 : 0;
    throw new CatalogAccessError('transient', 'Provider HTTP '+status+' at '+address, Math.max(seconds,quota,30));
  }
  throw new CatalogAccessError('blocked','Provider HTTP '+status+' requires review at '+address);
}

/** An operator-controlled source supplies the origins. Redirect destinations require a new review unless allowlisted. */
export function catalogClient(source, transport = request) {
  const cache = new Map();
  const defaultCap = source.maxResponseBytes ?? 2_500_000;
  const allowRedirects = Boolean(source.allowOriginRedirects);
  async function fetch(url, cap, method, options) {
    try { return await transport(url, cap, method, {...options, timeoutMs: options.timeoutMs ?? source.requestTimeoutMs ?? 25000, singleAttempt: transport !== request}); }
    catch(error) { throw new CatalogAccessError('transient','Network request failed at '+url,30,{cause:error}); }
  }
  async function checkRobots(url, signal, intervalMs) {
    if (!source.origins.includes(url.origin) || url.protocol!=='https:' || url.username || url.password || url.port || url.hash)
      throw new CatalogAccessError('blocked','Origin outside source review');
    if (source.skipRobotsCheck) return { allowed: true, intervalMs: Math.max(1050, intervalMs) };
    let rules=cache.get(url.origin);
    if(!rules || rules.until<=Date.now()) {
      const robots=await fetch(url.origin+'/robots.txt',600000,'GET',{signal,intervalMs});
      if(robots.status!==200 && robots.status!==404) unsuccessful(robots,url.origin+'/robots.txt');
      if(robots.status===200 && /<html\b|<!doctype html/i.test(robots.text.slice(0,500)))
        throw new CatalogAccessError('blocked','Crawler policy requires review');
      rules={text:robots.status===200?robots.text:'',until:Date.now()+900000};
      cache.set(url.origin,rules);
    }
    const policy=robotsPolicy(rules.text,url.pathname+url.search);
    if(!policy.allowed || policy.intervalMs>30000) throw new CatalogAccessError('blocked','Crawler policy requires review for '+url.href);
    return policy;
  }
  return async function read(address, {method='GET', maximum=defaultCap, signal, intervalMs=1050}={}) {
    let current = new URL(address);
    for (let hop = 0; hop <= (allowRedirects ? 2 : 0); hop++) {
      const policy = await checkRobots(current, signal, intervalMs);
      const response = await fetch(current.href, maximum, method, {signal, intervalMs: Math.max(policy.intervalMs, intervalMs)});
      if (allowRedirects && [301,302,303,307,308].includes(response.status) && response.location && hop < 2) {
        let next;
        try { next = new URL(response.location, current); } catch { unsuccessful(response, current.href); }
        next.hash = '';
        current = next;
        continue;
      }
      if (![200,404,410].includes(response.status)) unsuccessful(response, current.href);
      return { ...response, finalUrl: response.finalUrl ?? current.href };
    }
    throw new CatalogAccessError('blocked', 'Redirect limit exceeded at '+address);
  };
}
