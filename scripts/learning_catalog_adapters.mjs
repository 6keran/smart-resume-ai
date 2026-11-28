import { ProviderFailure } from '../src/server/services/learning/providers/index.ts';
import { CatalogAccessError, catalogClient } from './learning_public_http.mjs';
import {
  buildFacets,
  cleanTitle,
  extractHtmlMeta,
  extractJsonLdCourse,
  makeOffer,
  normalizeDifficulty,
  parseLearningHours,
  parseSitemapUrls,
  plainText,
} from './learning_extractors.mjs';

const DAY = 86_400_000;

function freeReading(checkedAt, locator) {
  return {
    market: 'GLOBAL',
    tier: 'Published learning material',
    access: 'free',
    credential: 'unknown',
    fee: 'unknown',
    outcome: 'verified',
    locator,
    checkedAt,
    expiresAt: new Date(Date.parse(checkedAt) + 30 * DAY).toISOString(),
  };
}

function published(candidate, stamp, extra) {
  return {
    providerKey: candidate.key,
    url: candidate.url,
    title: candidate.title,
    kind: candidate.kind ?? 'training',
    state: 'verified',
    checkedAt: stamp,
    ...extra,
  };
}

function unavailable(item, status, stamp) {
  return published(item, stamp, {
    kind: item.kind ?? 'training',
    state: status === 410 ? 'discontinued' : 'unavailable',
    locator: 'Official URL returned HTTP ' + status,
  });
}

function listing(response) {
  if (response.status !== 200) throw new CatalogAccessError('blocked', 'Official catalog is unavailable');
  return response.text;
}

function facets(words) {
  return [...new Set(words.filter(Boolean).map((word) => word.toLowerCase()))].map((key) => ({ type: 'skill', key }));
}

function selectBalanced(items, limit, groupFn, known = []) {
  if (!limit || items.length <= limit) return items;
  const knownKeys = new Set(known.map((k) => k.key));
  const preserved = [];
  const remaining = [];
  for (const item of items) {
    if (knownKeys.has(item.key)) preserved.push(item);
    else remaining.push(item);
  }
  const buckets = new Map();
  for (const item of remaining) {
    const key = String(groupFn(item) ?? 'general');
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }
  const picked = [...preserved];
  const targetNew = limit;
  let addedNew = 0;
  let index = 0;
  while (addedNew < targetNew) {
    let added = false;
    for (const list of buckets.values()) {
      if (index < list.length) {
        picked.push(list[index]);
        added = true;
        addedNew++;
        if (addedNew >= targetNew) break;
      }
    }
    if (!added) break;
    index++;
  }
  return picked;
}

function stripTrackingParams(rawUrl, extraStrip = ['wt.mc_id', 'referrer']) {
  const url = new URL(rawUrl);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(key) || extraStrip.includes(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }
  return url;
}

// ============================================================================
// R1 ADAPTERS (preserved verbatim in contract and output)
// ============================================================================

function pythonIndex(source, html) {
  const section = /<section\b[^>]*\bid=["']python-howtos["'][^>]*>([^]*?)<\/section>/i.exec(html)?.[1];
  if (!section) throw new Error('Python HOWTO directory structure changed');
  const rows = [];
  for (const a of section.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([^]*?)<\/a>/gi)) {
    let url;
    try {
      url = new URL(a[1], source.listing);
    } catch {
      continue;
    }
    url.hash = '';
    const key = /^\/3\/howto\/([a-z0-9_-]+)\.html$/i.exec(url.pathname)?.[1];
    const name = cleanTitle(a[2]);
    if (
      url.origin === new URL(source.entry).origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      key &&
      key !== 'index' &&
      name
    ) {
      rows.push({ key, url: url.href, title: name });
    }
  }
  return rows;
}

async function pythonItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const heading = cleanTitle(/<h1\b[^>]*>([^]*?)<\/h1>/i.exec(page.text)?.[1]);
  if (!heading || heading.toLowerCase() !== candidate.title.toLowerCase()) {
    throw new Error('Python HOWTO title requires review at ' + candidate.url);
  }
  const language = /<html\b[^>]*\blang=["']([a-z]{2}(?:-[A-Z]{2})?)["']/i.exec(page.text)?.[1];
  const details = { format: 'Published tutorial', license: 'Python Software Foundation License', attribution: source.name };
  const description = plainText(/<meta\s+name=["']description["']\s+content="([^"]+)"/i.exec(page.text)?.[1]);
  const summary = description.endsWith('...') ? description.match(/^(.+[.!?])\s+[^]*$/)?.[1] : description;
  if (summary && summary.length <= 500 && !/[<>]/.test(summary)) details.summary = summary;
  if (language) details.language = language;
  return published(candidate, stamp, {
    locator: 'Official Python HOWTO index and matching page heading',
    details,
    facets: facets(['Python']),
    offers: [freeReading(stamp, 'Public full tutorial and PSF royalty-free documentation license')],
  });
}

async function repositoryIndex(source, read, signal) {
  const found = [];
  for (let page = 1; page <= 10; page++) {
    const url = new URL(source.listing);
    url.search = new URLSearchParams({
      q: 'org:' + source.organization + ' for-beginners in:name fork:false',
      per_page: '100',
      page: String(page),
    }).toString();
    const result = JSON.parse(listing(await read(url.href, { signal, maximum: 2_000_000 })));
    const expected = Math.min(100, Math.max(0, result.total_count - (page - 1) * 100));
    if (
      result.incomplete_results !== false ||
      !Array.isArray(result.items) ||
      !Number.isInteger(result.total_count) ||
      result.total_count < 0 ||
      result.total_count > 1000 ||
      result.items.length !== expected
    ) {
      throw new CatalogAccessError('transient', 'Incomplete or oversized GitHub catalog search', 60);
    }
    for (const repo of result.items) {
      if (
        repo.owner?.login?.toLowerCase() !== source.organization ||
        repo.private !== false ||
        repo.archived !== false ||
        repo.fork !== false ||
        repo.license?.spdx_id !== 'MIT' ||
        !Number.isSafeInteger(repo.id) ||
        repo.id <= 0 ||
        typeof repo.name !== 'string' ||
        !/^[\w.-]{1,100}$/.test(repo.name) ||
        !repo.name.toLowerCase().endsWith(source.nameSuffix)
      ) {
        continue;
      }
      const urlStr = 'https://github.com/' + source.organization + '/' + repo.name;
      if (repo.html_url !== urlStr) continue;
      found.push({
        key: String(repo.id),
        url: urlStr,
        title: repo.name,
        kind: 'course',
        repo: repo.name,
        topics: repo.topics ?? [],
        description: repo.description ?? '',
      });
    }
    if (page * 100 >= result.total_count) break;
  }
  return found;
}

async function repositoryItem(source, candidate, read, signal, stamp) {
  const link = await read(candidate.url, { method: 'HEAD', signal });
  if (link.status !== 200) return unavailable(candidate, link.status, stamp);
  const endpoint = 'https://api.github.com/repos/' + source.organization + '/' + candidate.repo + '/readme';
  const result = await read(endpoint, { signal, maximum: 650_000 });
  if (result.status !== 200) return null;
  const file = JSON.parse(result.text);
  if (file.encoding !== 'base64' || typeof file.content !== 'string' || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 420_000) {
    return null;
  }
  const markdown = Buffer.from(file.content, 'base64').toString('utf8');
  if (!/\b(course|curriculum|lessons?)\b/i.test(markdown.slice(0, 16_000))) return null;
  const h1 = /^#\s+([^\r\n]+)/m.exec(markdown)?.[1] ?? /<h1\b[^>]*>([^]*?)<\/h1>/i.exec(markdown)?.[1];
  const name =
    cleanTitle(h1?.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')) ??
    candidate.title.replaceAll('-', ' ');
  const details = {
    format: 'Public curriculum',
    level: 'Beginner',
    license: 'MIT',
    attribution: source.name + ' and the credited repository contributors',
  };
  const weeks = /\b(\d{1,2})[- ]weeks?\b/i.exec(candidate.description);
  const lessons = /\b(\d{1,3})[- ]lessons?\b/i.exec(candidate.description);
  if (weeks) details.duration = weeks[1] + ' weeks';
  const description = plainText(candidate.description);
  if (description && description.length <= 500 && !/[<>]/.test(description)) details.summary = description;
  else if (lessons) details.summary = source.name + ' lists ' + Number(lessons[1]) + ' lessons in this curriculum.';
  const topics = new Set(candidate.topics.filter((t) => typeof t === 'string').map((t) => t.toLowerCase()));
  const subject = /^(.+?)\s+(?:curriculum\s+)?for beginners\b/i.exec(name)?.[1].replace(/^[^\p{L}\p{N}.]+/u, '').trim();
  const skills = ['Python', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'machine learning', 'data science', 'generative AI', 'IoT', 'Bash', 'Java', 'C#']
    .filter((s) => topics.has(s.toLowerCase().replaceAll(' ', '-')) || (name.toLowerCase().includes(s.toLowerCase()) && s !== 'Java'));
  if (subject && subject.length <= 100) skills.push(subject);
  return published(
    { ...candidate, title: name },
    stamp,
    {
      kind: 'course',
      locator: source.name + ' public curriculum README and repository license',
      details,
      facets: facets(skills),
      offers: [freeReading(stamp, 'Public MIT-licensed curriculum repository and README')],
    }
  );
}

async function agentsItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const body = plainText(page.text);
  if (!/AI Agents Course/i.test(body) || !/course.s syllabus/i.test(body)) {
    throw new Error('Agents Course identity requires review');
  }
  const section = /The Certification Process You can choose([^]*?)(?:What is the recommended pace\?|$)/i.exec(body)?.[1] ?? '';
  const open = /no deadline for the certification process/i.test(section);
  const free = /this free course/i.test(body);
  const certificate =
    free &&
    open &&
    /certification process is completely free\s*[:.!]/i.test(section) &&
    !/\b(?:fee required|fee applies|requires? (?:a )?payment|paid certificate|no longer free)\b/i.test(section) &&
    /certificate of completion/i.test(section) &&
    /final challenge/i.test(section);
  const details = { format: 'Online course', license: 'Apache-2.0', attribution: 'Hugging Face Agents Course contributors' };
  if (certificate && /complete Unit 1, one of the use case assignments[^.]+final challenge/i.test(section)) {
    details.summary =
      'Hugging Face awards the completion certificate after Unit 1, a use-case assignment and the final challenge. The provider lists no certification deadline.';
  }
  if (/each chapter in this course is designed to be completed in 1 week/i.test(body)) {
    details.duration = 'Recommended pace of one week per chapter';
  }
  const prerequisites = ['Python', 'LLMs'].filter((topic) => body.includes('Basic knowledge of ' + topic));
  if (prerequisites.length) details.prerequisites = 'Basic knowledge of ' + prerequisites.join(' and ') + '.';
  const offers = free ? [freeReading(stamp, 'Provider introduction identifies the course as free')] : [];
  if (certificate) {
    Object.assign(offers[0], {
      tier: 'Certificate of completion',
      credential: 'certificate',
      fee: 'free',
      locator: 'The Certification Process — completion activities and final challenge',
      terms: {
        accessLocator: 'Course introduction: free course',
        credentialLocator: 'The Certification Process: completely free, no deadline',
        issuer: source.name,
      },
    });
  }
  return published(candidate, stamp, {
    kind: 'course',
    locator: 'Official AI Agents Course introduction and syllabus',
    details,
    facets: facets(['AI agents']),
    offers,
  });
}

// ============================================================================
// R2 GENERAL-PURPOSE ADAPTERS
// ============================================================================

/** Extracts SWAYAM (including AICTE, IIMB, CEC, IGNOU, INI, NITTTR, UGC) courses from learn.swayam2.ac.in Next.js payload. */
function parseSwayamPayload(html) {
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)) {
    if (!m[1].includes('\\"courses\\":[{')) continue;
    const decoded = JSON.parse('"' + m[1] + '"');
    const jsonStart = decoded.indexOf('{"data":');
    if (jsonStart < 0) continue;
    let depth = 0;
    let end = -1;
    let inStr = false;
    let esc = false;
    const sub = decoded.slice(jsonStart);
    for (let i = 0; i < sub.length; i++) {
      const ch = sub[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end > 0) return JSON.parse(sub.slice(0, end)).data.payload;
  }
  throw new Error('SWAYAM catalog payload structure changed');
}

async function swayamIndex(source, read, signal, known = []) {
  const html = listing(await read(source.listing, { signal, maximum: 4_500_000 }));
  const payload = parseSwayamPayload(html);
  const categories = new Map((payload.category_list ?? []).map((c) => [c.code, plainText(c.value, 80)]));
  const allowedNc = source.includeCoordinators ? new Set(source.includeCoordinators) : null;
  const excludedNc = source.excludeCoordinators ? new Set(source.excludeCoordinators) : new Set(['NPTEL']);
  const rows = [];
  const seenUrl = new Set();

  for (const c of payload.courses ?? []) {
    if (allowedNc && !allowedNc.has(c.nc_code)) continue;
    if (!allowedNc && excludedNc.has(c.nc_code)) continue;
    const offeredId = plainText(c.latest_offered_course_id || c.course_id || '', 80);
    const title = cleanTitle(c.title);
    if (!offeredId || !/^[a-zA-Z0-9_-]+$/.test(offeredId) || !title) continue;
    const url = `https://onlinecourses.swayam2.ac.in/e-learning/preview/${offeredId}`;
    if (seenUrl.has(url)) continue;
    seenUrl.add(url);
    const catNames = (c.category ?? []).map((code) => categories.get(code) ?? code).filter((v) => v && !/^Domain_\d+$/i.test(v));
    rows.push({
      key: plainText(c.course_id || offeredId, 160),
      url,
      title,
      kind: 'course',
      ncCode: c.nc_code,
      weeks: c.duration_weeks,
      language: c.course_language,
      instructor: plainText(c.instructor_name ?? '', 200) || undefined,
      institution: plainText(c.instructor_institute ?? '', 200) || undefined,
      credits: c.credits,
      courseLevel: plainText(c.course_level ?? '', 80) || undefined,
      semester: [c.semester, c.year].filter(Boolean).join(' '),
      categories: catNames,
    });
  }

  // Balance across diverse disciplines (Engineering, Management, Commerce, Law, Health, Science, Humanities)
  const sorted = [...rows].sort((a, b) => {
    const score = (x) =>
      /\b(mechanical|electrical|civil|chemical|aerospace|biotech|finance|accounting|banking|marketing|human resource|management|commerce|health|law|agriculture|architecture|education|python|data|cloud|analytics|design|operations|supply chain)\b/i.test(
        [x.title, ...x.categories].join(' ')
      )
        ? 1
        : 0;
    return score(b) - score(a) || a.key.localeCompare(b.key);
  });
  return selectBalanced(sorted, source.maxItems, (x) => x.categories[0] || x.ncCode, known);
}

async function swayamItem(source, candidate, read, signal, stamp) {
  const head = await read(candidate.url, { method: 'HEAD', signal });
  if (head.status !== 200) return unavailable(candidate, head.status, stamp);
  const level = normalizeDifficulty(candidate.courseLevel);
  const parts = [
    candidate.institution ? `Offered by ${candidate.institution} via ${candidate.ncCode} on SWAYAM.` : `SWAYAM ${candidate.ncCode} course.`,
    candidate.weeks ? `${candidate.weeks}-week online course` : 'Online course',
    candidate.credits ? `(${candidate.credits} credits)` : '',
    candidate.categories.length ? `covering ${candidate.categories.slice(0, 3).join(', ')}.` : '.',
  ].filter(Boolean);
  const details = {
    summary: plainText(parts.join(' '), 480),
    format: 'Self-paced / Scheduled MOOC',
    delivery: 'Online',
    ...(level ? { level } : {}),
    ...(candidate.weeks ? { duration: `${candidate.weeks} weeks` } : {}),
    ...(candidate.language ? { language: plainText(candidate.language, 60) } : {}),
    ...(candidate.institution ? { institution: candidate.institution } : {}),
    ...(candidate.instructor ? { instructor: candidate.instructor } : {}),
    ...(candidate.semester ? { enrollment: `Latest run: ${candidate.semester}` } : {}),
    certificateType: 'SWAYAM Proctored Exam Certificate',
    examRequirements: 'Complete assignments and register separately for the optional proctored certification exam.',
    certificateConditions: 'Course access is free; optional proctored certification exam requires separate paid registration.',
    attribution: `${source.name} (${candidate.ncCode})${candidate.institution ? ' · ' + candidate.institution : ''}`,
  };
  const facetsOut = buildFacets({
    title: candidate.title,
    summary: details.summary,
    categories: candidate.categories,
  });
  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free course · Paid proctored exam',
      access: 'free',
      credential: 'exam',
      fee: 'paid',
      priceText: 'Free online learning; optional proctored certification exam fee varies (India exam centers).',
      locator: 'SWAYAM catalog and proctored examination policy',
      accessLocator: 'SWAYAM course enrollment is free of cost',
      credentialLocator: 'SWAYAM optional proctored exam fee applies for certification',
      issuer: source.name,
      checkedAt: stamp,
    }),
  ];
  return published(candidate, stamp, {
    kind: 'course',
    locator: 'SWAYAM unique-courses catalog and live preview URL',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Parses NPTEL catalog cards from https://nptel.ac.in/courses and verifies /courses/<id>/__data.json. */
async function nptelIndex(source, read, signal, known = []) {
  const html = listing(await read(source.listing, { signal, maximum: 4_500_000 }));
  const cards = [];
  const seen = new Set();
  for (const m of html.matchAll(/<div\b[^>]*class=["'][^"']*course-card[^"']*["'][^>]*>([\s\S]*?)<\/a>\s*<\/div>/gi)) {
    const block = m[1];
    const href = /href=["'](\/courses\/(\d+))["']/i.exec(block);
    if (!href) continue;
    const url = 'https://nptel.ac.in' + href[1];
    if (seen.has(url)) continue;
    seen.add(url);
    const name = cleanTitle(/<div\b[^>]*class=["'][^"']*name[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(block)?.[1]);
    const discipline = plainText(/<div\b[^>]*class=["'][^"']*discipline[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(block)?.[1], 100);
    const spans = [...block.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)].map((s) => plainText(s[1], 120)).filter(Boolean);
    if (!name) continue;
    cards.push({
      key: href[2],
      url,
      title: name.replace(/^NOC:/i, '').trim(),
      kind: 'course',
      discipline,
      professor: spans[0],
      institute: spans[1],
    });
  }
  if (!cards.length) throw new Error('NPTEL catalog HTML yielded zero course cards');
  const prioritized = [...cards].sort((a, b) => {
    const score = (x) =>
      /\b(mechanical|electrical|civil|chemical|aerospace|biotech|metallurgy|mining|architecture|agriculture|management|economics|law|mathematics|physics|chemistry|environmental|computer science|electronics|design|humanities)\b/i.test(
        [x.title, x.discipline].join(' ')
      )
        ? 1
        : 0;
    return score(b) - score(a) || a.key.localeCompare(b.key);
  });
  return selectBalanced(prioritized, source.maxItems, (c) => c.discipline || 'Engineering', known);
}

function decodeSvelteDataNode(nodeData) {
  if (!Array.isArray(nodeData) || !nodeData.length) return {};
  const table = nodeData;
  const resolve = (val, depth = 0) => {
    if (depth > 4) return undefined;
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < table.length) {
      return resolve(table[val], depth + 1);
    }
    if (Array.isArray(val)) return val.map((v) => resolve(v, depth + 1));
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = resolve(v, depth + 1);
      return out;
    }
    return val;
  };
  return resolve(0);
}

async function nptelItem(source, candidate, read, signal, stamp) {
  const dataRes = await read(candidate.url + '/__data.json', { signal, maximum: 650_000 });
  if (dataRes.status === 404 || dataRes.status === 410) return unavailable(candidate, dataRes.status, stamp);
  if (dataRes.status !== 200) throw new CatalogAccessError('transient', 'NPTEL course data unavailable', 30);

  let parsed = {};
  try {
    const json = JSON.parse(dataRes.text);
    const dataNode = json.nodes?.find((n) => n?.type === 'data');
    if (dataNode?.data) parsed = decodeSvelteDataNode(dataNode.data);
  } catch {
    // Fall back to HEAD check on official page
  }

  const head = await read(candidate.url, { method: 'HEAD', signal });
  if (head.status !== 200) return unavailable(candidate, head.status, stamp);

  const title = cleanTitle(parsed.title) ?? candidate.title;
  const professor = plainText(parsed.professor || candidate.professor || '', 200) || undefined;
  const institute = plainText(parsed.instituteName || candidate.institute || '', 200) || undefined;
  const unitNames = Array.isArray(parsed.units)
    ? parsed.units.map((u) => plainText(u?.name ?? '', 80)).filter(Boolean).slice(0, 5)
    : [];
  const summaryParts = [
    `${candidate.discipline || 'Engineering'} course`,
    institute ? `from ${institute}` : '',
    professor ? `taught by ${professor}.` : '.',
    unitNames.length ? `Topics include ${unitNames.join(', ')}.` : '',
  ].filter(Boolean);

  const details = {
    summary: plainText(summaryParts.join(' '), 480),
    format: parsed.selfPaced ? 'Self-paced video course' : 'Online NPTEL course',
    delivery: 'Online',
    language: 'en',
    license: 'CC BY-NC-SA',
    ...(institute ? { institution: institute } : {}),
    ...(professor ? { instructor: professor } : {}),
    certificateType: 'NPTEL Proctored Exam Certificate',
    examRequirements: 'Submit weekly assignments and pass the optional in-person proctored certification exam.',
    certificateConditions: 'Course videos and content are free under CC BY-NC-SA; optional certification requires a paid proctored exam.',
    attribution: `NPTEL${institute ? ' · ' + institute : ''}`,
  };

  const facetsOut = buildFacets({
    title,
    summary: details.summary,
    extraTerms: unitNames,
    categories: candidate.discipline ? [candidate.discipline] : [],
  });

  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free course · Paid proctored exam',
      access: 'free',
      credential: 'exam',
      fee: 'paid',
      priceText: 'Free online learning; optional proctored certification exam registration fee applies.',
      locator: 'NPTEL FAQ — free course access and paid proctored certification exam',
      accessLocator: 'NPTEL FAQ: web and video courses are free to access under CC BY-NC-SA',
      credentialLocator: 'NPTEL FAQ: register and pay for in-person proctored certification exam',
      issuer: 'NPTEL',
      checkedAt: stamp,
    }),
  ];

  return published(
    { ...candidate, title: title.replace(/^NOC:/i, '').trim() },
    stamp,
    {
      kind: 'course',
      locator: 'NPTEL official course catalog and course __data.json metadata',
      details,
      facets: facetsOut,
      offers,
    }
  );
}

/** Reusable sitemap-based Great Learning Academy adapter respecting robots.txt and /terms certificate fee rules. */
async function greatLearningIndex(source, read, signal, known = []) {
  const xml = listing(await read(source.listing, { signal, maximum: 2_000_000 }));
  const urls = parseSitemapUrls(xml).filter((u) => u.startsWith('https://www.mygreatlearning.com/academy/learn-for-free/courses/'));
  const bucketOf = (slug) => {
    if (/finance|account|bank|tax|invest|excel/i.test(slug)) return 'finance';
    if (/market|seo|brand|sales|social-media|content/i.test(slug)) return 'marketing';
    if (/hr|human-resource|recruit|leader|project|scrum|agile|supply-chain|operations|management|business/i.test(slug)) return 'management';
    if (/design|ui|ux|figma|graphic/i.test(slug)) return 'design';
    if (/mechanical|electrical|civil|cad|autocad|iot|embedded/i.test(slug)) return 'engineering';
    if (/python|sql|data|analytics|power-bi|tableau|machine-learning|ai/i.test(slug)) return 'data_ai';
    return 'software_cloud';
  };
  const rows = urls.map((u) => {
    const slug = u.split('/').filter(Boolean).pop() ?? u;
    return { key: slug, url: u, title: slug.replaceAll('-', ' '), kind: 'course', bucket: bucketOf(slug) };
  });
  const prioritized = [...rows].sort((a, b) => a.key.localeCompare(b.key));
  return selectBalanced(prioritized, source.maxItems ?? 30, (x) => x.bucket, known);
}

async function greatLearningItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 2_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const finalUrl = page.finalUrl || candidate.url;
  if (finalUrl !== candidate.url || !finalUrl.startsWith('https://www.mygreatlearning.com/academy/learn-for-free/courses/')) {
    return null;
  }
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const h1 = cleanTitle(/<h1\b[^>]*>([^]*?)<\/h1>/i.exec(html)?.[1]) ?? meta.title;
  if (!h1) return null;

  const cleanBody = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const hoursMatch = /(\d+(?:\.\d+)?)\s*learning hrs?\b/i.exec(cleanBody);
  const levelMatch = /\b(Beginner|Intermediate|Advanced)\s+level\b/i.exec(cleanBody);
  const instructorMatch = /Instructor:\s*([A-Za-z.\s]{3,80}?)(?:\s+(?:Beginner|Intermediate|Advanced|Sign up|\d))/i.exec(cleanBody);
  const skillsSection = /Skills you will gain\s+([^]*?)(?:What you'll learn|Syllabus|Course Content|About)/i.exec(cleanBody)?.[1] ?? '';
  const extraSkills = skillsSection
    ? skillsSection.split(/\s{2,}|\s*\|\s*|,\s*/).map((s) => plainText(s, 60)).filter((s) => s.length >= 2 && s.length <= 45).slice(0, 8)
    : [];
  const summary =
    meta.description ||
    plainText(/Enroll in this free[^.]{10,280}\./i.exec(cleanBody)?.[0] || `Free online course: ${h1}.`, 480);

  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: meta.language ?? 'en',
    ...(levelMatch ? { level: normalizeDifficulty(levelMatch[1]) } : {}),
    ...(hoursMatch ? { duration: `${hoursMatch[1]} hours`, learningHours: hoursMatch[1] } : {}),
    ...(instructorMatch ? { instructor: plainText(instructorMatch[1], 120) } : {}),
    certificateType: 'Great Learning Academy Certificate',
    certificateConditions: 'Great Learning Terms state courses are free to access while obtaining a certificate incurs a non-refundable fee.',
    attribution: 'Great Learning Academy',
  };

  const facetsOut = buildFacets({
    title: h1,
    summary,
    extraTerms: extraSkills,
  });

  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free course · Paid certificate',
      access: 'free',
      credential: 'certificate',
      fee: 'paid',
      priceText: 'Free course access; certificate requires a fee per Great Learning Terms.',
      locator: 'Great Learning Academy course page and Terms of Service',
      accessLocator: 'Course page: free online course access',
      credentialLocator: 'Great Learning Terms: non-refundable fee applies to obtain a certificate',
      issuer: 'Great Learning Academy',
      checkedAt: stamp,
    }),
  ];

  return published({ ...candidate, url: finalUrl, title: h1 }, stamp, {
    kind: 'course',
    locator: 'Great Learning Academy sitemap and course HTML',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Official Microsoft Learn public Catalog REST API (learningPaths & certifications). */
async function msLearnIndex(source, read, signal, known = []) {
  const raw = listing(await read(source.listing, { signal, maximum: 5_000_000 }));
  const data = JSON.parse(raw);
  const candidates = [];
  const seenUrl = new Set();

  for (const lp of data.learningPaths ?? []) {
    if (!lp.uid || !lp.title || !lp.url) continue;
    let url;
    try {
      url = stripTrackingParams(lp.url);
    } catch {
      continue;
    }
    if (!url.href.startsWith('https://learn.microsoft.com/en-us/training/') || seenUrl.has(url.href)) continue;
    seenUrl.add(url.href);
    candidates.push({
      key: plainText(lp.uid, 160),
      url: url.href,
      title: cleanTitle(lp.title),
      kind: 'course',
      summary: plainText(lp.summary ?? '', 480),
      minutes: lp.duration_in_minutes,
      levels: lp.levels ?? [],
      roles: lp.roles ?? [],
      products: lp.products ?? [],
      isCert: false,
    });
  }

  for (const cert of data.certifications ?? []) {
    if (!cert.uid || !cert.title || !cert.url) continue;
    let url;
    try {
      url = stripTrackingParams(cert.url);
    } catch {
      continue;
    }
    if (
      !url.href.startsWith('https://learn.microsoft.com/en-us/credentials/certifications/') ||
      url.href.includes('github-foundations') ||
      seenUrl.has(url.href)
    ) {
      continue;
    }
    seenUrl.add(url.href);
    candidates.push({
      key: plainText(cert.uid, 160),
      url: url.href,
      title: cleanTitle(cert.title),
      kind: 'certification',
      summary: plainText(cert.subtitle ?? cert.title, 480),
      levels: cert.levels ?? [],
      roles: cert.roles ?? [],
      products: cert.products ?? [],
      certType: cert.certification_type,
      isCert: true,
    });
  }

  const prioritized = [...candidates].sort((a, b) => {
    const score = (x) =>
      (x.isCert ? 2 : 0) +
      (/\b(finance|supply chain|dynamics|power bi|business|human resources|security|compliance|azure|ai|python|data)\b/i.test(x.title) ? 1 : 0);
    return score(b) - score(a) || a.key.localeCompare(b.key);
  });
  return selectBalanced(prioritized, source.maxItems, (x) => (x.isCert ? 'cert:' + (x.products[0] || 'ms') : x.products[0] || 'general'), known);
}

async function msLearnItem(source, candidate, read, signal, stamp) {
  const head = await read(candidate.url, { method: 'HEAD', signal });
  if (head.status !== 200) return unavailable(candidate, head.status, stamp);
  const hours = candidate.minutes ? String(Math.max(0.5, Math.round((candidate.minutes / 60) * 10) / 10)) : undefined;
  const level = normalizeDifficulty((candidate.levels ?? []).join(' '));
  const details = {
    summary: candidate.summary || candidate.title,
    format: candidate.isCert ? 'Certification exam' : 'Self-paced learning path',
    delivery: 'Online',
    language: 'en',
    ...(level ? { level } : {}),
    ...(hours ? { duration: `${hours} hours`, learningHours: hours } : {}),
    ...(candidate.isCert
      ? {
          certificateType: plainText(candidate.certType ? `Microsoft ${candidate.certType} certification` : 'Microsoft Certification', 120),
          examRequirements: 'Pass the required proctored Microsoft certification exam(s).',
          certificateConditions: 'Official Microsoft Learn study modules are free; exam fees vary by country/region.',
        }
      : {
          certificateType: 'No certificate issued (free learning path)',
        }),
    attribution: 'Microsoft Learn',
  };

  const roleTerms = (candidate.roles ?? []).map((r) => String(r).replaceAll('-', ' '));
  const prodTerms = (candidate.products ?? []).map((p) => String(p).replaceAll('-', ' '));
  const facetsOut = buildFacets({
    title: candidate.title,
    summary: details.summary,
    extraTerms: [...prodTerms, ...roleTerms],
  });

  const offers = candidate.isCert
    ? [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Certification exam',
          access: 'free',
          credential: 'exam',
          fee: 'paid',
          priceText: 'Free learning path; certification exam fee depends on region.',
          locator: 'Microsoft Learn Catalog API certification listing',
          accessLocator: 'Microsoft Learn online preparation modules are free',
          credentialLocator: 'Microsoft Certification exam registration requires an exam fee',
          issuer: 'Microsoft',
          checkedAt: stamp,
        }),
      ]
    : [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free learning path',
          access: 'free',
          credential: 'none',
          fee: 'none',
          locator: 'Microsoft Learn Catalog API learningPath listing',
          accessLocator: 'Microsoft Learn self-paced learning path is free',
          credentialLocator: 'Learning paths provide free learning without an external certification exam',
          checkedAt: stamp,
        }),
      ];

  return published(candidate, stamp, {
    kind: candidate.isCert ? 'certification' : 'course',
    locator: 'Microsoft Learn Catalog API (/api/catalog/)',
    details,
    facets: facetsOut,
    offers,
  });
}

/** IBM Cognitive Class sitemap + schema.org JSON-LD + per-course certificate verification. */
async function cognitiveClassIndex(source, read, signal) {
  const xml = listing(await read(source.listing, { signal, maximum: 2_500_000 }));
  const urls = parseSitemapUrls(xml).filter((u) => u.startsWith('https://cognitiveclass.ai/courses/'));
  const rows = urls.map((u) => {
    const slug = u.split('/').filter(Boolean).pop() ?? u;
    return { key: slug, url: u, title: slug.replaceAll('-', ' '), kind: 'course' };
  });
  const prioritized = [...rows].sort((a, b) => {
    const score = (x) =>
      /\b(python|docker|kubernetes|sql|data|machine-learning|ai|llm|cloud|spark|devops|blockchain)\b/i.test(x.key) ? 1 : 0;
    return score(b) - score(a) || a.key.localeCompare(b.key);
  });
  return prioritized.slice(0, source.maxItems ?? 30);
}

async function cognitiveClassItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 2_000_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const html = page.text;
  const ld = extractJsonLdCourse(html);
  const meta = extractHtmlMeta(html);
  const title = ld?.name ?? meta.title;
  if (!title) return null;

  const cleanBody = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const certOffered = /\bCertificate\s+Certificate Offered\b/i.test(cleanBody) && !/\bNo Certificate Offered\b/i.test(cleanBody);
  const noCertOffered = /\bNo Certificate Offered\b/i.test(cleanBody);
  const prereqMatch = /RECOMMENDED SKILLS PRIOR TO TAKING THIS COURSE\s+([^]*?)(?:\s+Certificate|\s+Estimated Effort)/i.exec(cleanBody)?.[1];
  const prereq = prereqMatch && !/^none$/i.test(prereqMatch.trim()) ? plainText(prereqMatch, 220) : undefined;
  const effortMatch = /Estimated Effort\s+(\d+(?:\.\d+)?\s*(?:Hours?|Minutes?))/i.exec(cleanBody)?.[1] ?? ld?.duration;
  const learningHours = parseLearningHours(effortMatch);
  const level = normalizeDifficulty(ld?.level ?? (/Level\s+(Beginner|Intermediate|Advanced)/i.exec(cleanBody)?.[1] ?? ''));
  const summary = ld?.description ?? meta.description ?? `Free online course: ${title}.`;
  const isFree = (ld?.offers ?? []).some((o) => /free/i.test(String(o.category ?? o.price ?? '')));

  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: ld?.language ?? meta.language ?? 'en',
    ...(level ? { level } : {}),
    ...(effortMatch ? { duration: plainText(effortMatch, 60) } : {}),
    ...(learningHours ? { learningHours } : {}),
    ...(prereq ? { prerequisites: prereq } : {}),
    certificateType: certOffered ? 'Cognitive Class Certificate' : noCertOffered ? 'No certificate offered' : 'Unknown',
    attribution: ld?.providerName ? `IBM Cognitive Class · ${ld.providerName}` : 'IBM Cognitive Class',
  };

  const facetsOut = buildFacets({
    title,
    summary,
    extraTerms: ld?.skills ?? [],
  });

  const offers = [];
  if (isFree && certOffered) {
    offers.push(
      makeOffer({
        market: 'GLOBAL',
        tier: 'Free course · Free certificate',
        access: 'free',
        credential: 'certificate',
        fee: 'free',
        priceText: 'Free course and free certificate upon completion.',
        locator: 'Cognitive Class JSON-LD Offer: Free and course metadata: Certificate Offered',
        accessLocator: 'JSON-LD Offer: Free',
        credentialLocator: 'Course metadata: Certificate Offered',
        issuer: 'Cognitive Class',
        checkedAt: stamp,
      })
    );
  } else if (isFree && noCertOffered) {
    offers.push(
      makeOffer({
        market: 'GLOBAL',
        tier: 'Free learning material',
        access: 'free',
        credential: 'none',
        fee: 'none',
        priceText: 'Free learning material; no certificate offered.',
        locator: 'Cognitive Class JSON-LD Offer: Free and course metadata: No Certificate Offered',
        accessLocator: 'JSON-LD Offer: Free',
        credentialLocator: 'Course metadata: No Certificate Offered',
        checkedAt: stamp,
      })
    );
  } else if (isFree) {
    offers.push(freeReading(stamp, 'Cognitive Class JSON-LD Offer: Free'));
  }

  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'Cognitive Class sitemap, JSON-LD Course, and course details HTML',
    details,
    facets: facetsOut,
    offers,
  });
}

/** IBM SkillsBuild Digital Credentials (__NEXT_DATA__ on skillsbuild.org/digital-credentials). */
async function skillsBuildIndex(source, read, signal) {
  const html = listing(await read(source.listing, { signal, maximum: 3_000_000 }));
  const nextStr = /<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([^]*?)<\/script>/i.exec(html)?.[1];
  if (!nextStr) throw new Error('IBM SkillsBuild __NEXT_DATA__ missing');
  const parsed = JSON.parse(nextStr);
  const groups = parsed.props?.pageProps?.pageData?.digitalCredentialsPage?.digitalCredentialsSection?.credentials ?? [];
  const rows = [];
  const seen = new Set();

  for (const g of groups) {
    for (const node of g.adultLearnersCredentials?.nodes ?? []) {
      const title = cleanTitle(node.title);
      if (!title || seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      rows.push({
        key: plainText(node.id || slug, 160),
        url: `https://skillsbuild.org/digital-credentials?badge=${encodeURIComponent(slug)}`,
        title,
        kind: 'certification',
        description: plainText(node.badgeFields?.description ?? '', 480),
        duration: plainText(node.badgeFields?.duration ?? '', 60),
        languages: plainText(node.badgeFields?.languages ?? '', 120),
        domains: (node.badgesDomains?.nodes ?? []).map((d) => plainText(d.name, 60)).filter(Boolean),
        skillAreas: (node.badgesSkillAreas?.nodes ?? []).map((s) => plainText(s.name, 60)).filter(Boolean),
        badgeTypes: (node.badgesTypes?.nodes ?? []).map((t) => plainText(t.name, 80)).filter(Boolean),
      });
    }
  }
  return rows.slice(0, source.maxItems ?? rows.length);
}

async function skillsBuildItem(source, candidate, read, signal, stamp) {
  const head = await read(candidate.url, { method: 'HEAD', signal });
  if (head.status !== 200) return unavailable(candidate, head.status, stamp);
  const learningHours = parseLearningHours(candidate.duration);
  const level = normalizeDifficulty([...candidate.badgeTypes, candidate.description].join(' '));
  const details = {
    summary: candidate.description || `IBM SkillsBuild credential: ${candidate.title}.`,
    format: 'Self-paced online credential pathway',
    delivery: 'Online',
    ...(level ? { level } : {}),
    ...(candidate.duration ? { duration: candidate.duration } : {}),
    ...(learningHours ? { learningHours } : {}),
    ...(candidate.languages ? { language: candidate.languages.includes('English') ? 'en' : candidate.languages } : {}),
    certificateType: plainText(candidate.badgeTypes[0] ? `IBM Digital Credential (${candidate.badgeTypes[0]})` : 'IBM Digital Credential', 120),
    certificateConditions: 'Free learning and digital credential badge issued upon completing the IBM SkillsBuild pathway.',
    attribution: 'IBM SkillsBuild',
  };
  const facetsOut = buildFacets({
    title: candidate.title,
    summary: details.summary,
    extraTerms: [...candidate.domains, ...candidate.skillAreas],
    categories: candidate.domains,
  });
  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free learning · Free digital credential',
      access: 'free',
      credential: 'certificate',
      fee: 'free',
      priceText: 'Free course pathway and IBM digital credential.',
      locator: 'IBM SkillsBuild Digital Credentials catalog',
      accessLocator: 'IBM SkillsBuild free learner portal',
      credentialLocator: 'Digital Credentials catalog: earn industry-recognized IBM digital badge',
      issuer: 'IBM SkillsBuild',
      checkedAt: stamp,
    }),
  ];
  return published(candidate, stamp, {
    kind: 'certification',
    locator: 'IBM SkillsBuild /digital-credentials __NEXT_DATA__ catalog',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Google Skillshop via skillshop.exceedlms.com (explicitly permitted paths /student/path/* & /student/activity/*). */
async function skillshopIndex(source, read, signal) {
  const categories = source.categories ?? ['7836-grow-with-google', '676-youtube', '677-android-enterprise-academy', '678-google-my-business'];
  const rows = [];
  const seen = new Set();

  for (const cat of categories) {
    const listUrl = `https://skillshop.exceedlms.com/student/catalog/list?category_ids=${encodeURIComponent(cat)}`;
    const res = await read(listUrl, { signal, maximum: 1_500_000 });
    if (res.status !== 200) continue;
    for (const m of res.text.matchAll(/href=["'](\/student\/(?:path|activity)\/(\d+-[a-z0-9-]+))(?:\?[^"']*)?["']/gi)) {
      const cleanPath = m[1];
      const key = m[2];
      const url = 'https://skillshop.exceedlms.com' + cleanPath;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        key,
        url,
        title: key.replace(/^\d+-/, '').replaceAll('-', ' '),
        kind: 'course',
        category: cat.replace(/^\d+-/, '').replaceAll('-', ' '),
      });
    }
  }
  return rows.slice(0, source.maxItems ?? 30);
}

async function skillshopItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const finalUrl = page.finalUrl || candidate.url;
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const body = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const title = cleanTitle(meta.title?.replace(/\s*:\s*Google$/i, '')) ?? candidate.title;
  const durMatch = /\bDuration\s+(\d+(?:\.\d+)?\s*[hm])\b/i.exec(body)?.[1];
  const diffMatch = /\bDifficulty\s+(Beginner|Intermediate|Advanced)\b/i.exec(body)?.[1];
  const hasAward = /\b(?:Award For Completion|earn a Badge\/Award|Earn an award)\b/i.test(body);
  const learningHours = durMatch
    ? durMatch.endsWith('m')
      ? String(Math.round((parseFloat(durMatch) / 60) * 10) / 10)
      : String(parseFloat(durMatch))
    : undefined;
  const aboutMatch = /About this course\s+([^]*?)(?:\s+Optional|\s+Core Concepts|\s+Modules|\s+By Google)/i.exec(body)?.[1];
  const summary = plainText(aboutMatch ?? meta.description ?? `Free Google Skillshop training: ${title}.`, 480);

  const details = {
    summary,
    format: 'Self-paced online learning',
    delivery: 'Online',
    language: meta.language ?? 'en',
    ...(diffMatch ? { level: normalizeDifficulty(diffMatch) } : {}),
    ...(durMatch ? { duration: durMatch } : {}),
    ...(learningHours ? { learningHours } : {}),
    certificateType: hasAward ? 'Google Skillshop Completion Award' : 'Unknown',
    attribution: 'Google Skillshop',
  };

  const facetsOut = buildFacets({
    title,
    summary,
    categories: [candidate.category],
  });

  const offers = hasAward
    ? [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free course · Completion badge/award',
          access: 'free',
          credential: 'certificate',
          fee: 'free',
          priceText: 'Free course and free completion award/badge.',
          locator: 'Google Skillshop ExceedLMS course page: Award For Completion',
          accessLocator: 'Public Google Skillshop learning path',
          credentialLocator: 'On completion of this course, you will earn a Badge/Award',
          issuer: 'Google Skillshop',
          checkedAt: stamp,
        }),
      ]
    : [freeReading(stamp, 'Google Skillshop public training page')];

  return published({ ...candidate, url: finalUrl, title }, stamp, {
    kind: 'course',
    locator: 'Google Skillshop ExceedLMS public catalog and course page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Saylor Academy Moodle course catalog + per-course Free Certificate check. */
async function saylorIndex(source, read, signal) {
  const categories = source.categories ?? ['6', '10', '5', '7', '23', '13', '8', '11', '12', '14', '15', '16', '21', '24', '9'];
  const rows = [];
  const seen = new Set();
  for (const cat of categories) {
    const html = listing(await read(`https://learn.saylor.org/course/index.php?categoryid=${cat}`, { signal, maximum: 1_500_000 }));
    for (const m of html.matchAll(/href=["'](https:\/\/learn\.saylor\.org\/course\/([a-z0-9_-]+))["']/gi)) {
      const url = m[1];
      const slug = m[2];
      if (slug === 'index' || slug === 'view' || seen.has(url)) continue;
      seen.add(url);
      rows.push({ key: slug, url, title: slug.toUpperCase(), kind: 'course', categoryId: String(cat) });
    }
  }
  return selectBalanced(rows, source.maxItems ?? 30, (x) => x.categoryId);
}

async function saylorItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const title = cleanTitle((meta.pageTitle ?? meta.title ?? '').replace(/^Course:\s*/i, '').replace(/\s*\|\s*Saylor University$/i, '')) ?? candidate.title;
  const body = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const timeMatch = /Time:\s*(\d+(?:\.\d+)?)\s*hours?/i.exec(body);
  const freeCert = /\bFree Certificate\b/i.test(body);
  const summaryMatch = /Free Certificate\s+([^]{30,450}?)(?:\s+Course Syllabus|\s+Unit\s+1|\s+Log in)/i.exec(body)?.[1];
  const summary = plainText(summaryMatch ?? meta.description ?? `Free self-paced university course: ${title}.`, 480);

  const details = {
    summary,
    format: 'Self-paced open course',
    delivery: 'Online',
    language: meta.language ?? 'en',
    license: 'CC BY (Saylor Academy)',
    ...(timeMatch ? { duration: `${timeMatch[1]} hours`, learningHours: timeMatch[1] } : {}),
    certificateType: freeCert ? 'Saylor Academy Free Certificate' : 'Unknown',
    attribution: 'Saylor Academy',
  };

  const SAYLOR_CATS = {
    '5': 'Biology',
    '6': 'Business Administration',
    '7': 'Chemistry',
    '8': 'Communication',
    '9': 'Computer Science',
    '10': 'Economics',
    '11': 'English',
    '12': 'History',
    '13': 'Mathematics',
    '14': 'Philosophy',
    '15': 'Political Science',
    '16': 'Psychology',
    '21': 'Art History',
    '23': 'Physics',
    '24': 'Sociology',
  };
  const catLabel = candidate.categoryId ? SAYLOR_CATS[String(candidate.categoryId)] : undefined;
  const facetsOut = buildFacets({
    title,
    summary,
    ...(catLabel ? { categories: [catLabel] } : {}),
  });
  const offers = freeCert
    ? [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free course · Free certificate',
          access: 'free',
          credential: 'certificate',
          fee: 'free',
          priceText: 'Free tuition-free course and free certificate.',
          locator: 'Saylor Academy course page: Free Certificate',
          accessLocator: 'Saylor Academy open course',
          credentialLocator: 'Course introduction states: Free Certificate',
          issuer: 'Saylor Academy',
          checkedAt: stamp,
        }),
      ]
    : [freeReading(stamp, 'Saylor Academy open course')];

  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'Saylor Academy course directory and course page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** MIT OpenCourseWare sitemap + per-course data.json adapter. */
async function mitOcwIndex(source, read, signal, known = []) {
  const xml = listing(await read(source.listing, { signal, maximum: 2_000_000 }));
  const courseMaps = parseSitemapUrls(xml).filter((u) => /^https:\/\/ocw\.mit\.edu\/courses\/[^/]+\/sitemap\.xml$/i.test(u));
  const byStem = new Map();
  for (const sm of courseMaps) {
    const base = sm.slice(0, -'/sitemap.xml'.length);
    const slug = base.split('/').filter(Boolean).pop() ?? base;
    const stem = slug.replace(/-(?:fall|spring|summer|january-iap)-\d{4}$/i, '');
    const yearMatch = /-(\d{4})$/.exec(slug);
    const year = yearMatch ? Number(yearMatch[1]) : 0;
    const dept = slug.split('-')[0] || 'general';
    const prev = byStem.get(stem);
    if (!prev || year > prev.year) {
      byStem.set(stem, { key: slug, url: base + '/', title: slug.replaceAll('-', ' '), kind: 'course', year, stem, dept });
    }
  }
  const candidates = [...byStem.values()];
  const prioritized = [...candidates].sort((a, b) => b.year - a.year || a.key.localeCompare(b.key));
  return selectBalanced(prioritized, source.maxItems ?? 25, (x) => x.dept, known);
}

async function mitOcwItem(source, candidate, read, signal, stamp) {
  const res = await read(candidate.url + 'data.json', { signal, maximum: 500_000 });
  if (res.status === 404 || res.status === 410) return unavailable(candidate, res.status, stamp);
  if (res.status !== 200) throw new CatalogAccessError('transient', 'MIT OCW data.json unavailable', 30);
  const data = JSON.parse(res.text);
  const baseTitle = cleanTitle(data.course_title || data.title) ?? candidate.title;
  const tagParts = [data.primary_course_number, [data.term, data.year].filter(Boolean).join(' ')].map((x) => plainText(x ?? '', 40)).filter(Boolean);
  const title = cleanTitle(tagParts.length ? `${baseTitle} (${tagParts.join(' · ')})` : baseTitle) ?? baseTitle;
  const summary = plainText(data.course_description ?? '', 480) || `MIT OpenCourseWare open course: ${title}.`;
  const level = normalizeDifficulty((data.level ?? []).join(' '));
  const topics = [...new Set((data.topics ?? []).flat().map((t) => plainText(t, 60)).filter(Boolean))];
  const instructors = (data.instructors ?? []).map((i) => plainText(i.title ?? '', 80)).filter(Boolean).slice(0, 3);

  const details = {
    summary,
    format: 'Open university courseware',
    delivery: 'Online',
    language: 'en',
    license: 'CC BY-NC-SA 4.0',
    institution: 'MIT OpenCourseWare',
    ...(level ? { level } : {}),
    ...(instructors.length ? { instructor: instructors.join(', ') } : {}),
    certificateType: 'No certificate issued (open courseware)',
    attribution: 'MIT OpenCourseWare (CC BY-NC-SA 4.0)',
  };

  const facetsOut = buildFacets({
    title,
    summary,
    extraTerms: topics,
    categories: topics.slice(0, 3),
  });

  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free open courseware',
      access: 'free',
      credential: 'none',
      fee: 'none',
      priceText: 'Free open course materials under CC BY-NC-SA 4.0; no certificate awarded.',
      locator: 'MIT OpenCourseWare course data.json and CC BY-NC-SA terms',
      accessLocator: 'MIT OCW open educational materials',
      credentialLocator: 'MIT OCW provides open materials without credit or certificates',
      checkedAt: stamp,
    }),
  ];

  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'MIT OpenCourseWare sitemap and official data.json',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Google web.dev/learn courses. */
async function webDevIndex(source, read, signal) {
  const html = listing(await read(source.listing, { signal, maximum: 1_500_000 }));
  const rows = [];
  const seen = new Set();
  for (const m of html.matchAll(/href=["'](\/learn\/([a-z0-9-]+))["']/gi)) {
    const url = 'https://web.dev' + m[1];
    const key = m[2];
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, url, title: `Learn ${key.toUpperCase()}`, kind: 'course' });
  }
  return rows.slice(0, source.maxItems ?? 30);
}

async function webDevItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const meta = extractHtmlMeta(page.text);
  const title = cleanTitle(meta.title ?? meta.pageTitle?.replace(/\s*\|\s*web\.dev$/i, '')) ?? candidate.title;
  const summary = meta.description ?? `Free self-paced web development course: ${title}.`;
  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: meta.language ?? 'en',
    license: 'CC BY 4.0 (Google Developers)',
    certificateType: 'No certificate issued (open course)',
    attribution: 'Google Chrome Developers · web.dev',
  };
  const facetsOut = buildFacets({
    title,
    summary,
    categories: ['Web Development'],
  });
  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free learning material',
      access: 'free',
      credential: 'none',
      fee: 'none',
      priceText: 'Free web development courseware under CC BY 4.0.',
      locator: 'web.dev/learn course page and Google Site Policies',
      accessLocator: 'web.dev open course modules',
      credentialLocator: 'Open web development course without external certificates',
      checkedAt: stamp,
    }),
  ];
  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'web.dev/learn directory and course page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** University of Helsinki Full Stack Open course. */
async function fullStackOpenIndex(source) {
  return [
    { key: 'full-stack-open', url: source.entry, title: 'Full Stack Open', kind: 'course' },
  ];
}

async function fullStackOpenItem(source, candidate, read, signal, stamp) {
  const main = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (main.status !== 200) return unavailable(candidate, main.status, stamp);
  const about = await read('https://fullstackopen.com/en/about/', { signal, maximum: 1_500_000 });
  if (about.status !== 200) throw new CatalogAccessError('transient', 'Full Stack Open /about unavailable', 30);
  const aboutText = plainText(about.text);
  const freeCert = /course is totally free of charge/i.test(aboutText) && /get a certificate.*for free/i.test(aboutText);

  const details = {
    summary: 'Deep dive into modern web development with React, Redux, Node.js, MongoDB, GraphQL, TypeScript, and containers from the University of Helsinki.',
    format: 'Self-paced open university course',
    delivery: 'Online',
    level: 'Intermediate',
    language: 'en',
    institution: 'University of Helsinki',
    prerequisites: 'Good programming skills, basic knowledge of web programming and databases, and basic use of Git.',
    certificateType: 'University of Helsinki Certificate',
    certificateConditions: 'Course and certificate of completion are completely free of charge upon completing the required parts.',
    attribution: 'University of Helsinki',
  };
  const facetsOut = buildFacets({
    title: 'Full Stack Open React Node.js TypeScript GraphQL Docker SQL Testing',
    summary: details.summary,
    categories: ['Web Development'],
  });
  const offers = freeCert
    ? [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free course · Free certificate',
          access: 'free',
          credential: 'certificate',
          fee: 'free',
          priceText: 'Free university course and free completion certificate.',
          locator: 'Full Stack Open /en/about official terms',
          accessLocator: 'The course is totally free of charge',
          credentialLocator: 'You can get a certificate and even ECTS credits for free',
          issuer: 'University of Helsinki',
          checkedAt: stamp,
        }),
      ]
    : [freeReading(stamp, 'Full Stack Open course page')];

  return published(candidate, stamp, {
    kind: 'course',
    locator: 'Full Stack Open official course and /en/about page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Additional Hugging Face Learn open courses (excludes deep-rl-course and agents-course already in R1). */
async function huggingFaceLearnIndex(source, read, signal) {
  const html = listing(await read(source.listing, { signal, maximum: 1_500_000 }));
  const seen = new Set();
  const rows = [];
  const knownTargets = new Map([
    ['llm-course', 'https://huggingface.co/learn/llm-course/chapter1/1'],
    ['mcp-course', 'https://huggingface.co/learn/mcp-course/unit0/introduction'],
    ['computer-vision-course', 'https://huggingface.co/learn/computer-vision-course/unit0/welcome/welcome'],
    ['audio-course', 'https://huggingface.co/learn/audio-course/chapter0/introduction'],
    ['diffusion-course', 'https://huggingface.co/learn/diffusion-course/unit0/1'],
    ['robotics-course', 'https://huggingface.co/learn/robotics-course/unit0/1'],
    ['smol-course', 'https://huggingface.co/learn/smol-course/unit0/1'],
  ]);
  for (const m of html.matchAll(/href=["'](\/learn\/([a-z0-9-]+))["']/gi)) {
    const slug = m[2];
    if (['agents-course', 'deep-rl-course', 'cookbook'].includes(slug) || seen.has(slug)) continue;
    seen.add(slug);
    const targetUrl = knownTargets.get(slug);
    if (!targetUrl) continue;
    rows.push({ key: slug, url: targetUrl, title: slug.replaceAll('-', ' '), kind: 'course' });
  }
  return rows.slice(0, source.maxItems ?? 10);
}

async function huggingFaceLearnItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const meta = extractHtmlMeta(page.text);
  const body = plainText(page.text);
  const title = cleanTitle((meta.pageTitle ?? meta.title ?? '').replace(/\s*·\s*Hugging Face$/i, '').replace(/^Welcome to the 🤗?\s*/i, '').replace(/^Introduction\s*-\s*/i, '')) ?? candidate.title;
  const freeMention = /\b(?:completely free|this free course|free course)\b/i.test(body);
  const summary = meta.description || plainText(/Welcome to[^.]{10,300}\./i.exec(body)?.[0] || `Open Hugging Face course: ${title}.`, 480);

  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: 'en',
    license: 'Apache-2.0 / Open courseware',
    attribution: 'Hugging Face Learn contributors',
  };

  const facetsOut = buildFacets({
    title: `${title} AI Machine Learning`,
    summary,
  });

  const offers = freeMention
    ? [freeReading(stamp, 'Hugging Face course introduction states free access')]
    : [];

  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'Hugging Face Learn catalog and official unit introduction',
    details,
    facets: facetsOut,
    offers,
  });
}

/** Alison multi-discipline free online courses (certificates paid separately per Alison terms). */
async function alisonIndex(source, read, signal) {
  const categories = source.categories ?? ['health', 'engineering', 'business', 'management', 'marketing', 'education', 'language', 'it'];
  const rows = [];
  const seen = new Set();
  for (const cat of categories) {
    const res = await read(`https://alison.com/courses/${encodeURIComponent(cat)}`, { signal, maximum: 2_000_000 });
    if (res.status !== 200) continue;
    for (const m of res.text.matchAll(/href=["'](https:\/\/alison\.com\/course\/([a-z0-9-]+))["']/gi)) {
      const url = m[1];
      const slug = m[2];
      if (slug.endsWith('-old') || seen.has(slug)) continue;
      seen.add(slug);
      rows.push({
        key: slug,
        url,
        title: slug.replaceAll('-', ' '),
        kind: 'course',
        category: cat,
      });
    }
  }
  return selectBalanced(rows, source.maxItems ?? 40, (x) => x.category);
}

async function alisonItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 2_000_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const finalUrl = page.finalUrl || candidate.url;
  if (finalUrl !== candidate.url || !/^https:\/\/alison\.com\/course\/[a-z0-9-]+$/i.test(finalUrl) || finalUrl.endsWith('-old')) {
    return null;
  }
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const title = cleanTitle(/<h1\b[^>]*>([^]*?)<\/h1>/i.exec(html)?.[1]) ?? meta.title ?? candidate.title;
  if (!title) return null;
  const body = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const durMatch = /(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*Hours?)\b/i.exec(body)?.[1];
  const learningHours = durMatch ? parseLearningHours(durMatch.replace(/^\d+(?:\.\d+)?\s*-\s*/, '')) : undefined;
  const levelMatch = /\b(Beginner|Intermediate|Advanced)\b/i.exec(body)?.[1];
  const isCpd = /\bCPD\s+(?:Accredited|Certified|Recognised|Recognized)\b/i.test(body);
  const summary = meta.description || `Free online course on Alison: ${title}.`;

  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: meta.language ?? 'en',
    ...(levelMatch ? { level: normalizeDifficulty(levelMatch) } : {}),
    ...(durMatch ? { duration: plainText(durMatch, 60) } : {}),
    ...(learningHours ? { learningHours } : {}),
    certificateType: isCpd ? 'Alison CPD-Accredited Certificate / Diploma' : 'Alison Certificate / Diploma',
    certificateConditions: 'Course learning is free on Alison; purchasing an official certificate or diploma incurs a fee.',
    attribution: 'Alison',
  };

  const facetsOut = buildFacets({
    title,
    summary,
    categories: [candidate.category.replaceAll('-', ' ')],
  });

  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'Free course · Paid certificate',
      access: 'free',
      credential: 'certificate',
      fee: 'paid',
      priceText: 'Free online learning; official digital/printed certificate or diploma requires purchase.',
      locator: 'Alison course listing: Free Online Course and Certify Now purchase flow',
      accessLocator: 'Alison course page: Free Online Course access',
      credentialLocator: 'Alison Terms & Certify Now: fee applies to purchase official certificate/diploma',
      issuer: 'Alison',
      checkedAt: stamp,
    }),
  ];

  return published({ ...candidate, url: finalUrl, title }, stamp, {
    kind: 'course',
    locator: 'Alison public category directory and course HTML',
    details,
    facets: facetsOut,
    offers,
  });
}

/** AWS Certification official exam catalog (/certification/). */
async function awsCertIndex(source, read, signal) {
  const html = listing(await read(source.listing, { signal, maximum: 2_500_000 }));
  const rows = [];
  const seen = new Set();
  for (const m of html.matchAll(/href=["'](\/certification\/(certified-[a-z0-9-]+)\/?)["']/gi)) {
    const url = 'https://aws.amazon.com' + m[1].replace(/\/?$/, '/');
    const key = m[2];
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ key, url, title: key.replaceAll('-', ' '), kind: 'exam' });
  }
  return rows.slice(0, source.maxItems ?? 16);
}

async function awsCertItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 2_000_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const body = plainText(html);
  const title = cleanTitle(meta.title ?? meta.pageTitle?.replace(/\s*\|\s*AWS.*$/i, '')) ?? candidate.title;
  const levelMatch = /\b(Foundational|Associate|Professional|Specialty)\b/i.exec(body)?.[1];
  const level = levelMatch
    ? /foundational/i.test(levelMatch)
      ? 'Beginner'
      : /associate/i.test(levelMatch)
        ? 'Intermediate'
        : 'Advanced'
    : undefined;
  const codeMatch = /\b([A-Z]{3}-C\d{2})\b/.exec(body)?.[1];
  const durationMatch = /\b(\d{2,3}\s*minutes)\b/i.exec(body)?.[1];
  const costMatch = /\bCost:\s*(\d{2,4})\s*USD\b/i.exec(body)?.[1];
  const summary = meta.description || `Official AWS certification examination: ${title}.`;

  const details = {
    summary,
    format: 'Proctored certification examination',
    delivery: 'Online / Test Center',
    language: 'en',
    ...(level ? { level } : {}),
    ...(durationMatch ? { duration: durationMatch } : {}),
    certificateType: `AWS Certification (${levelMatch || 'Industry'} Credential)`,
    examRequirements: [
      codeMatch ? `Exam code: ${codeMatch}.` : '',
      durationMatch ? `Exam duration: ${durationMatch}.` : '',
      'Register and pass the proctored AWS Certification examination.',
    ]
      .filter(Boolean)
      .join(' '),
    certificateConditions: 'Certification requires passing the paid AWS proctored exam.',
    attribution: 'Amazon Web Services (AWS)',
  };

  const facetsOut = buildFacets({
    title: `${title} AWS Cloud`,
    summary,
    categories: ['Cloud infrastructure'],
  });

  const amountMinor = costMatch ? Number(costMatch) * 100 : undefined;
  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'AWS Certification Exam',
      access: 'unknown',
      credential: 'exam',
      fee: 'paid',
      ...(amountMinor ? { amount: { minor: amountMinor, currency: 'USD', scale: 2, basis: 'exam' } } : {}),
      priceText: costMatch ? `Paid certification exam ($${costMatch} USD list price; regional tax may apply).` : 'Paid certification exam (regional pricing published on AWS).',
      locator: 'AWS Certification official exam overview page',
      accessLocator: 'AWS Certification exam registration via AWS Training & Certification',
      credentialLocator: 'Issued by Amazon Web Services upon passing the certification exam',
      issuer: 'Amazon Web Services (AWS)',
      checkedAt: stamp,
    }),
  ];

  return published({ ...candidate, title }, stamp, {
    kind: 'exam',
    locator: 'AWS Certification official catalog and exam page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** CompTIA official certifications directory (/en-us/certifications/). */
async function comptiaIndex(source, read, signal) {
  const html = listing(await read(source.listing, { signal, maximum: 2_500_000 }));
  const rows = [];
  const seen = new Set();
  for (const m of html.matchAll(/href=["'](?:https:\/\/www\.comptia\.org)?(\/en-us\/certifications\/([a-z0-9-]+)\/?)["']/gi)) {
    const slug = m[2];
    if (['certification-kit', 'become-a-subject-matter-expert'].includes(slug) || seen.has(slug)) continue;
    seen.add(slug);
    rows.push({
      key: slug,
      url: `https://www.comptia.org/en-us/certifications/${slug}/`,
      title: `CompTIA ${slug.replaceAll('-', ' ')}`,
      kind: 'certification',
    });
  }
  const bucketOf = (slug) => {
    if (/business|marketing|sales|project/i.test(slug)) return 'business';
    if (/data/i.test(slug)) return 'data';
    if (/ai/i.test(slug)) return 'ai';
    if (/security|cyber|pentest|cysa|casp/i.test(slug)) return 'security';
    return 'it_infra';
  };
  return selectBalanced(rows, source.maxItems ?? 20, (x) => bucketOf(x.key));
}

async function comptiaItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 2_000_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const body = plainText(html);
  const rawTitle = cleanTitle((meta.pageTitle ?? meta.title ?? '').replace(/\s*\|\s*CompTIA\s*$/i, '')) ?? candidate.title;
  const title = /^CompTIA\b/i.test(rawTitle) ? rawTitle : `CompTIA ${rawTitle}`;
  const summary = meta.description || `Industry certification from CompTIA: ${title}.`;
  const levelMatch = /\b(Beginner|Intermediate|Advanced|Entry[- ]level|Core|Specialty)\b/i.exec(body)?.[1];
  const level = levelMatch
    ? /beginner|entry/i.test(levelMatch)
      ? 'Beginner'
      : /advanced/i.test(levelMatch)
        ? 'Advanced'
        : 'Intermediate'
    : undefined;
  const examCode = /\b([A-Z]{2,4}\d-\d{3})\b/.exec(body)?.[1];

  const details = {
    summary,
    format: 'Industry certification exam',
    delivery: 'Online / Pearson VUE Test Center',
    language: 'en',
    ...(level ? { level } : {}),
    certificateType: 'CompTIA Industry Certification',
    examRequirements: examCode ? `Pass CompTIA exam ${examCode}.` : 'Pass the official CompTIA proctored certification exam.',
    certificateConditions: 'Requires purchasing an exam voucher and passing the proctored CompTIA exam.',
    attribution: 'CompTIA',
  };

  const facetsOut = buildFacets({
    title,
    summary,
    categories: ['Industry certification'],
  });

  const offers = [
    makeOffer({
      market: 'GLOBAL',
      tier: 'CompTIA Certification Exam',
      access: 'unknown',
      credential: 'exam',
      fee: 'paid',
      priceText: 'Paid certification examination voucher (price varies by region and student/academic eligibility).',
      locator: 'CompTIA official certification page',
      accessLocator: 'CompTIA certification voucher purchase',
      credentialLocator: 'CompTIA issues certification upon passing the proctored exam',
      issuer: 'CompTIA',
      checkedAt: stamp,
    }),
  ];

  return published({ ...candidate, title }, stamp, {
    kind: 'certification',
    locator: 'CompTIA official certifications catalog and product page',
    details,
    facets: facetsOut,
    offers,
  });
}

/** UN FAO elearning Academy (Agriculture, Food Safety, Fisheries, Agribusiness, Climate). */
async function faoIndex(source, read, signal) {
  const categories = source.categories ?? ['32', '114', '38', '27', '34', '84', '22'];
  const rows = [];
  const seen = new Set();
  for (const cat of categories) {
    const res = await read(`https://elearning.fao.org/course/index.php?categoryid=${encodeURIComponent(cat)}&lang=en`, {
      signal,
      maximum: 1_500_000,
    });
    if (res.status !== 200) continue;
    for (const m of res.text.matchAll(/href=["'](https:\/\/elearning\.fao\.org\/course\/view\.php\?id=(\d+))["']/gi)) {
      const url = m[1];
      const id = m[2];
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push({ key: 'fao-' + id, url, title: 'FAO Course ' + id, kind: 'course', categoryId: cat });
    }
  }
  return selectBalanced(rows, source.maxItems ?? 20, (x) => x.categoryId);
}

async function faoItem(source, candidate, read, signal, stamp) {
  const page = await read(candidate.url, { signal, maximum: 1_500_000 });
  if (page.status !== 200) return unavailable(candidate, page.status, stamp);
  const finalUrl = page.finalUrl || candidate.url;
  if (!finalUrl.startsWith('https://elearning.fao.org/course/view.php')) {
    return null;
  }
  const html = page.text;
  const meta = extractHtmlMeta(html);
  const rawTitle = cleanTitle((meta.pageTitle ?? meta.title ?? '').replace(/^Course:\s*/i, '').replace(/\s*\|\s*FAO elearning Academy$/i, ''));
  if (!rawTitle || /^FAO elearning Academy$/i.test(rawTitle) || /log in/i.test(rawTitle)) return null;
  const title = rawTitle;
  const body = plainText(html.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<nav[\s\S]*?<\/nav>/gi, ''));
  const durMatch = /(\d+(?:\.\d+)?\s*hours?)\b/i.exec(body)?.[1];
  const learningHours = durMatch ? parseLearningHours(durMatch) : undefined;
  const hasBadge = /\b(?:digital badge|open badge|badge certification)\b/i.test(body);
  const summary = meta.description || `Free UN FAO elearning Academy course covering ${title}.`;

  const details = {
    summary,
    format: 'Self-paced online course',
    delivery: 'Online',
    language: 'en',
    institution: 'Food and Agriculture Organization of the United Nations (FAO)',
    ...(durMatch ? { duration: durMatch } : {}),
    ...(learningHours ? { learningHours } : {}),
    certificateType: hasBadge ? 'FAO Open Digital Badge' : 'Free open agricultural learning',
    attribution: 'FAO elearning Academy',
  };

  const facetsOut = buildFacets({
    title: `${title} Agriculture Food Systems`,
    summary,
    categories: ['Agriculture & Food Systems'],
  });

  const offers = hasBadge
    ? [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free course · Free digital badge',
          access: 'free',
          credential: 'certificate',
          fee: 'free',
          priceText: 'Free UN FAO course and open digital badge upon completing assessment.',
          locator: 'FAO elearning Academy course overview and badge certification notice',
          accessLocator: 'FAO elearning Academy courses are offered free of charge',
          credentialLocator: 'Course grants a free Digital Badge upon passing the final test',
          issuer: 'FAO elearning Academy',
          checkedAt: stamp,
        }),
      ]
    : [
        makeOffer({
          market: 'GLOBAL',
          tier: 'Free agricultural learning',
          access: 'free',
          credential: 'none',
          fee: 'none',
          priceText: 'Free UN FAO online learning module.',
          locator: 'FAO elearning Academy open courseware',
          accessLocator: 'FAO elearning Academy free public course',
          credentialLocator: 'Open access learning material (badge availability not stated on page)',
          checkedAt: stamp,
        }),
      ];

  return published({ ...candidate, title }, stamp, {
    kind: 'course',
    locator: 'FAO elearning Academy Moodle directory and course page',
    details,
    facets: facetsOut,
    offers,
  });
}

const adapters = {
  'github-curricula': {
    enumerate: repositoryIndex,
    observe: repositoryItem,
    accepts: (source, url) => {
      const [, organization, name, ...rest] = url.pathname.split('/');
      return organization === source.organization && /^[\w.-]+$/.test(name ?? '') && !rest.length;
    },
  },
  'sphinx-howtos': {
    enumerate: async (source, read, signal) => pythonIndex(source, listing(await read(source.listing, { signal }))),
    observe: pythonItem,
    accepts: (_source, url) => /^\/3\/howto\/[\w-]+\.html$/i.test(url.pathname),
  },
  'agents-certificate': {
    enumerate: async (source) => [{ key: 'agents-course', title: 'AI Agents Course', url: source.listing, kind: 'course' }],
    observe: agentsItem,
    accepts: (source, url) => url.href === source.listing,
  },
  'swayam-catalog': {
    enumerate: swayamIndex,
    observe: swayamItem,
    accepts: (_source, url) => /^\/e-learning\/preview\/[a-zA-Z0-9_-]+$/.test(url.pathname),
  },
  'nptel-catalog': {
    enumerate: nptelIndex,
    observe: nptelItem,
    accepts: (_source, url) => /^\/courses\/\d+$/.test(url.pathname),
  },
  'greatlearning-sitemap': {
    enumerate: greatLearningIndex,
    observe: greatLearningItem,
    accepts: (_source, url) => /^\/academy\/learn-for-free\/courses\/[\w-]+$/.test(url.pathname),
  },
  'mslearn-catalog-api': {
    enumerate: msLearnIndex,
    observe: msLearnItem,
    accepts: (_source, url) =>
      /^\/en-us\/(?:training\/paths|credentials\/certifications)\/[\w-]+\/?$/.test(url.pathname),
  },
  'cognitiveclass-sitemap': {
    enumerate: cognitiveClassIndex,
    observe: cognitiveClassItem,
    accepts: (_source, url) => /^\/courses\/[\w:+-]+$/i.test(url.pathname),
  },
  'skillsbuild-nextjs': {
    enumerate: skillsBuildIndex,
    observe: skillsBuildItem,
    accepts: (_source, url) => url.pathname === '/digital-credentials',
  },
  'skillshop-exceedlms': {
    enumerate: skillshopIndex,
    observe: skillshopItem,
    accepts: (_source, url) => /^\/student\/(?:path|activity|collection)\/[\w-]+$/i.test(url.pathname),
  },
  'saylor-moodle': {
    enumerate: saylorIndex,
    observe: saylorItem,
    accepts: (_source, url) => /^\/course\/[a-z0-9_-]+$/i.test(url.pathname),
  },
  'mit-ocw-sitemap': {
    enumerate: mitOcwIndex,
    observe: mitOcwItem,
    accepts: (_source, url) => /^\/courses\/[^/]+\/$/.test(url.pathname),
  },
  'webdev-learn': {
    enumerate: webDevIndex,
    observe: webDevItem,
    accepts: (_source, url) => /^\/learn\/[a-z0-9-]+$/.test(url.pathname),
  },
  fullstackopen: {
    enumerate: fullStackOpenIndex,
    observe: fullStackOpenItem,
    accepts: (_source, url) => url.pathname === '/en/',
  },
  'huggingface-learn': {
    enumerate: huggingFaceLearnIndex,
    observe: huggingFaceLearnItem,
    accepts: (_source, url) => /^\/learn\/[a-z0-9-]+\/.+$/.test(url.pathname),
  },
  'alison-catalog': {
    enumerate: alisonIndex,
    observe: alisonItem,
    accepts: (_source, url) => /^\/course\/[a-z0-9-]+$/.test(url.pathname) && !url.pathname.endsWith('-old'),
  },
  'aws-certification': {
    enumerate: awsCertIndex,
    observe: awsCertItem,
    accepts: (_source, url) => /^\/certification\/certified-[a-z0-9-]+\/?$/.test(url.pathname),
  },
  'comptia-certifications': {
    enumerate: comptiaIndex,
    observe: comptiaItem,
    accepts: (_source, url) => /^\/en-us\/certifications\/[a-z0-9-]+\/?$/.test(url.pathname),
  },
  'fao-elearning': {
    enumerate: faoIndex,
    observe: faoItem,
    accepts: (_source, url) => url.pathname === '/course/view.php' && /^\?id=\d+$/.test(url.search),
  },
};

function permittedOffering(source, adapter, url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (
    parsed.username ||
    parsed.password ||
    (parsed.search && !source.allowSearch) ||
    parsed.hash ||
    !source.paths.some((prefix) => parsed.href.startsWith(prefix))
  ) {
    return false;
  }
  return adapter.accepts(source, parsed);
}

/** Processes one bounded batch page. Resumes from cursor and tracks duplicates/absences safely. */
export function liveCatalog(source, { read = catalogClient(source), known = [], clock = () => new Date().toISOString() } = {}) {
  let records;
  let duplicateStats = { prevented: 0 };
  const adapter = adapters[source.adapter];
  if (!adapter) throw new Error('Unregistered learning adapter');
  const knownKeys = new Set(known.map((item) => item.key));
  const pageSize = Math.max(1, Math.min(50, Number(source.pageSize) || 1));

  async function enumerate(signal, scopedRead) {
    const current = await adapter.enumerate(source, scopedRead, signal, known);
    if (!current.length && (!known.length || source.adapter === 'sphinx-howtos')) {
      throw new Error('Official catalog returned no eligible records for ' + source.id);
    }
    const unique = new Map();
    for (const item of current) {
      const previous = unique.get(item.key);
      if (previous && previous.url !== item.url) throw new Error('Publisher supplied a conflicting stable key');
      if (previous) duplicateStats.prevented++;
      unique.set(item.key, item);
    }
    for (const item of known) {
      if (!unique.has(item.key) && permittedOffering(source, adapter, item.url)) {
        unique.set(item.key, { ...item, absent: true });
      }
    }
    const ordered = [...unique.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (new Set(ordered.map((item) => item.url)).size !== ordered.length) {
      throw new Error('Publisher supplied conflicting keys for a URL');
    }
    return ordered;
  }

  return {
    method: 'official_catalog',
    pageTimeoutMs: source.pageTimeoutMs ?? 45_000,
    getDuplicateStats: () => ({ ...duplicateStats }),
    async readPage({ entryUrl, cursor, signal, allowedPaths = source.paths, intervalSeconds = 1 }) {
      if (entryUrl !== source.entry) throw new Error('Source entry mismatch');
      try {
        signal.throwIfAborted();
        const scopedRead = (url, options) => read(url, { ...options, intervalMs: intervalSeconds * 1000 });
        records ??= await enumerate(signal, scopedRead);
        const startPos = cursor === null ? 0 : records.findIndex((x) => x.key > cursor);
        if (startPos < 0 || startPos >= records.length) return { items: [], nextCursor: null };
        const endPos = Math.min(records.length, startPos + pageSize);
        const items = [];
        let lastKey = null;

        for (let pos = startPos; pos < endPos; pos++) {
          signal.throwIfAborted();
          const candidate = records[pos];
          const stamp = clock();
          lastKey = candidate.key;
          let item;
          if (
            permittedOffering(source, adapter, candidate.url) &&
            allowedPaths.some((prefix) => candidate.url.startsWith(prefix))
          ) {
            if (candidate.absent) {
              const result = await scopedRead(candidate.url, { method: 'HEAD', signal });
              item =
                result.status === 200
                  ? published(candidate, stamp, {
                      kind: candidate.kind,
                      state: 'unavailable',
                      locator: 'No longer in the reviewed publisher catalog',
                    })
                  : unavailable(candidate, result.status, stamp);
            } else {
              item = await adapter.observe(source, candidate, scopedRead, signal, stamp);
            }
            if (!item && knownKeys.has(candidate.key)) {
              item = published(candidate, stamp, {
                kind: candidate.kind ?? 'training',
                state: 'unavailable',
                locator: 'Previously indexed curriculum no longer meets the source criteria',
              });
            }
          }
          if (item) items.push(item);
        }

        return {
          items,
          nextCursor: endPos < records.length ? lastKey : null,
        };
      } catch (error) {
        if (error instanceof CatalogAccessError) throw new ProviderFailure(error.reason, error.seconds, error.message);
        throw error;
      }
    },
  };
}
