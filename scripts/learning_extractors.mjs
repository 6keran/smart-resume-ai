const DAY = 86_400_000;

const ENTITIES = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
};

/** Strips HTML tags, decodes entities, removes unsafe control/angle chars, and collapses whitespace. */
export function plainText(value, maxLen = 0) {
  let out = String(value ?? '')
    .replace(/<!--[^]*?-->|<(script|style|noscript|svg)\b[^>]*>[^]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (raw, key) => {
      const lower = key.toLowerCase();
      if (lower[0] !== '#') return ENTITIES[lower] ?? raw;
      const code = lower[1] === 'x' ? parseInt(lower.slice(2), 16) : Number(lower.slice(1));
      return Number.isInteger(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/[<>]/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (maxLen > 0 && out.length > maxLen) {
    const sliced = out.slice(0, maxLen - 1);
    const space = sliced.lastIndexOf(' ');
    out = (space > maxLen * 0.5 ? sliced.slice(0, space) : sliced).trim() + '…';
  }
  return out;
}

export function cleanTitle(value) {
  const inline = String(value ?? '').replace(/<\/?(?:a|span|code|em|strong|b|i|small)\b[^>]*>/gi, '');
  const text = plainText(inline, 290).replace(/\s*¶\s*$/, '').trim();
  return text || null;
}

export function extractHtmlMeta(html) {
  const titleMatch = /<title\b[^>]*>([^]*?)<\/title>/i.exec(html);
  const h1Match = /<h1\b[^>]*>([^]*?)<\/h1>/i.exec(html);
  const descMatch =
    /<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(html) ??
    /<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(html) ??
    /<meta\b[^>]*property=["']og:description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(html);
  const langMatch = /<html\b[^>]*\blang=["']([a-z]{2}(?:-[a-zA-Z]{2,4})?)["']/i.exec(html);
  const canonicalMatch = /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i.exec(html);
  return {
    title: cleanTitle(h1Match?.[1]) ?? cleanTitle(titleMatch?.[1]),
    pageTitle: cleanTitle(titleMatch?.[1]),
    description: plainText(descMatch?.[1] ?? '', 480) || null,
    language: langMatch?.[1] ?? null,
    canonical: canonicalMatch?.[1] ?? null,
  };
}

/** Parses schema.org JSON-LD blocks without fetching remote contexts. */
export function extractJsonLdObjects(html) {
  const results = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([^]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          for (const item of node) visit(item);
          return;
        }
        if (Array.isArray(node['@graph'])) {
          for (const g of node['@graph']) visit(g);
        }
        results.push(node);
      };
      visit(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks cleanly
    }
  }
  return results;
}

export function extractJsonLdCourse(html) {
  const objects = extractJsonLdObjects(html);
  const course = objects.find((obj) => {
    const t = obj['@type'];
    return t === 'Course' || (Array.isArray(t) && t.includes('Course'));
  });
  if (!course) return null;

  const instance = Array.isArray(course.hasCourseInstance) ? course.hasCourseInstance[0] : course.hasCourseInstance;
  const offers = Array.isArray(course.offers) ? course.offers : course.offers ? [course.offers] : [];
  const teaches = Array.isArray(course.teaches)
    ? course.teaches.map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean)
    : typeof course.teaches === 'string'
      ? course.teaches.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
      : [];
  const about = Array.isArray(course.about)
    ? course.about.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean)
    : [];
  const keywords =
    typeof course.keywords === 'string'
      ? course.keywords.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
      : Array.isArray(course.keywords)
        ? course.keywords.filter((k) => typeof k === 'string')
        : [];

  return {
    name: cleanTitle(course.name),
    description: plainText(course.description ?? '', 480) || null,
    level: plainText(course.educationalLevel ?? '', 80) || null,
    language: plainText(course.inLanguage ?? instance?.inLanguage ?? '', 40) || null,
    duration: plainText(course.timeRequired ?? instance?.courseSchedule?.duration ?? '', 80) || null,
    courseMode: plainText(instance?.courseMode ?? '', 80) || null,
    skills: [...new Set([...teaches, ...about, ...keywords].map((s) => plainText(s, 80)).filter(Boolean))],
    offers,
    credentialAwarded: course.educationalCredentialAwarded,
    providerName: plainText(course.provider?.name ?? '', 120) || null,
  };
}

export function parseSitemapUrls(xml) {
  const locs = [];
  for (const match of String(xml ?? '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    const raw = plainText(match[1], 1024);
    if (raw.startsWith('https://')) locs.push(raw);
  }
  return [...new Set(locs)];
}

export function normalizeDifficulty(raw) {
  const text = plainText(raw ?? '', 120).toLowerCase();
  if (!text) return undefined;
  if (/\b(beginner|introductory|fundamental|foundational|basic|entry|all levels)\b/.test(text)) return 'Beginner';
  if (/\b(intermediate|associate|undergraduate)\b/.test(text)) return 'Intermediate';
  if (/\b(advanced|expert|specialty|graduate|postgraduate|professional)\b/.test(text)) return 'Advanced';
  return undefined;
}

export function parseLearningHours(raw) {
  const text = plainText(raw ?? '', 120);
  if (!text) return undefined;
  const iso = /^PT?(?:(\d+)H)?(?:(\d+)M)?$/i.exec(text);
  if (iso && (iso[1] || iso[2])) {
    const h = Number(iso[1] ?? 0) + Number(iso[2] ?? 0) / 60;
    return h > 0 ? String(Math.round(h * 10) / 10) : undefined;
  }
  const hrs = /(\d+(?:\.\d+)?)\s*\+?\s*(?:hours?|hrs?|learning hrs?|h)\b/i.exec(text);
  if (hrs) return String(Math.round(Number(hrs[1]) * 10) / 10);
  const mins = /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?)\b/i.exec(text);
  if (mins && Number(mins[1]) >= 15) return String(Math.round((Number(mins[1]) / 60) * 10) / 10);
  return undefined;
}

const SKILL_PATTERNS = [
  ['Python', /\bpython\b/i],
  ['SQL', /\bsql\b/i],
  ['JavaScript', /\bjavascript\b/i],
  ['TypeScript', /\btypescript\b/i],
  ['React', /\breact(?:\.js|js)?\b/i],
  ['Next.js', /\bnext\.?js\b/i],
  ['Node.js', /\bnode\.?js\b/i],
  ['HTML', /\bhtml5?\b/i],
  ['CSS', /\bcss3?\b/i],
  ['Java', /\bjava\b(?!script)/i],
  ['C++', /\bc\+\+/i],
  ['C#', /\bc#/i],
  ['Go', /\bgolang\b|\bgo\s+programming\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
  ['AWS', /\baws\b|amazon web services/i],
  ['Azure', /\bazure\b/i],
  ['Google Cloud', /\bgoogle cloud\b|\bgcp\b/i],
  ['Cloud Computing', /\bcloud computing\b|\bcloud\b/i],
  ['Linux', /\blinux\b/i],
  ['Git', /\bgit\b(?!hub)/i],
  ['GitHub', /\bgithub\b/i],
  ['REST APIs', /\brest\s*apis?\b|\bapi\b/i],
  ['Machine Learning', /\bmachine learning\b/i],
  ['Deep Learning', /\bdeep learning\b|\bneural networks?\b/i],
  ['Generative AI', /\bgenerative ai\b|\bgenai\b/i],
  ['LLM', /\bllms?\b|large language models?/i],
  ['AI agents', /\bai agents?\b|\bagentic\b|\bmcp\b|model context protocol/i],
  ['Data Science', /\bdata science\b/i],
  ['Data Analysis', /\bdata analytics?\b|\bdata analysis\b/i],
  ['Data Visualization', /\bdata visualization\b|\bpower bi\b|\btableau\b/i],
  ['Pandas', /\bpandas\b/i],
  ['NumPy', /\bnumpy\b/i],
  ['Excel', /\bexcel\b|\bspreadsheets?\b/i],
  ['Cybersecurity', /\bcyber\s*security\b|\bnetwork security\b|\bethical hacking\b|\bvulnerability\b/i],
  ['DevOps', /\bdevops\b|\bci\/cd\b/i],
  ['Agile', /\bagile\b|\bscrum\b/i],
  ['Project Management', /\bproject management\b/i],
  ['Digital Marketing', /\bdigital marketing\b|\bseo\b|\bgoogle analytics\b|\bgoogle ads\b/i],
  ['UI/UX Design', /\bui\/ux\b|\bux design\b|\buser experience\b|\baccessibility\b/i],
  ['Web Development', /\bweb development\b|\bfull.?stack\b|\bfrontend\b|\bback.?end\b|\bbackend\b/i],
  ['Data Structures', /\bdata structures\b|\balgorithms\b/i],
  ['Statistics', /\bstatistics\b|\bprobability\b/i],
  ['IoT', /\biot\b|internet of things/i],
  ['Embedded Systems', /\bembedded\b|\bmicrocontroller\b|\bvlsi\b/i],
  ['CAD Modeling', /\bcad\b|\bsolidworks\b|\bautocad\b|\bcatia\b|\bcreo\b/i],
  ['Thermodynamics', /\bthermodynamics\b|\bfluid mechanics\b|\bheat transfer\b|\bkinematics\b|\bdynamics\b|\bic engine\b/i],
  ['Manufacturing Processes', /\bmanufacturing\b|\bmachining\b|\bcnc\b|\bwelding\b|\bfoundry\b|\badditive manufacturing\b/i],
  ['Structural Analysis', /\bstructural analysis\b|\bstructural design\b|\bconcrete\b|\bgeotechnical\b|\bcivil\b|\btransportation\b/i],
  ['Surveying', /\bsurveying\b|\bgis\b|\bremote sensing\b|\bspatial\b/i],
  ['Circuit Analysis', /\bcircuit\b|\banalog\b|\bdigital logic\b|\bsignals\b|\bpower electronics\b|\bpower systems\b/i],
  ['Chemical Process Engineering', /\bchemical engineering\b|\breaction engineering\b|\bmass transfer\b|\bprocess control\b|\bpolymer\b/i],
  ['Aerospace Engineering', /\baerospace\b|\baerodynamics\b|\bpropulsion\b|\bflight mechanics\b|\bavionic\b/i],
  ['Robotics & Automation', /\brobotics\b|\bmechatronics\b|\bautomation\b|\bplc\b|\bcontrol systems?\b/i],
  ['Biotechnology', /\bbiotechnology\b|\bbioprocess\b|\bbioinformatics\b|\bbiomedical\b|\bgenetic\b/i],
  ['Materials & Metallurgy', /\bmetallurgy\b|\bmaterial science\b|\bmaterials science\b|\bcorrosion\b|\bmining\b/i],
  ['Architecture & Urban Planning', /\barchitecture\b|\burban planning\b|\bbuilding services\b|\bsustainable design\b/i],
  ['Accounting', /\baccounting\b|\baccountancy\b|\btaxation\b|\baudit(?:ing)?\b|\bbookkeeping\b|\bifrs\b|\bgaap\b/i],
  ['Finance', /\bfinance\b|\bfinancial\b|\bvaluation\b|\bbanking\b|\binvestment\b|\bcorporate finance\b/i],
  ['Human Resources', /\bhuman resource|\bhrm\b|\btalent acquisition\b|\brecruitment\b|\bonboarding\b|\borganizational behavio/i],
  ['Marketing', /\bmarketing\b|\bbrand\b|\bconsumer behavior\b|\bsales\b|\badvertising\b/i],
  ['Supply Chain Management', /\bsupply chain\b|\blogistics\b|\bprocurement\b|\binventory\b|\boperations management\b/i],
  ['Entrepreneurship', /\bentrepreneurship\b|\bstartup\b|\bventure\b|\binnovation management\b/i],
  ['Healthcare & Public Health', /\bhealthcare\b|\bpublic health\b|\bfirst aid\b|\bcpr\b|\bclinical\b|\bepidemiology\b|\bnutrition\b|\bpharma/i],
  ['Law & Compliance', /\bconstitutional law\b|\bcorporate law\b|\bcyber law\b|\blabour law\b|\bintellectual property\b|\bcompliance\b|\blegal\b/i],
  ['Agriculture & Food Safety', /\bagriculture\b|\bagricultural\b|\bfood safety\b|\bfisheries\b|\bagronomy\b|\bsoil\b|\bforestry\b/i],
  ['Education & Pedagogy', /\bpedagogy\b|\bteacher education\b|\bcurriculum\b|\bteaching\b|\binstructional\b/i],
  ['Quality & Safety', /\bsix sigma\b|\blean\b|\bquality control\b|\bquality assurance\b|\bworkplace safety\b|\bosha\b|\bhaccp\b/i],
  ['Mathematics', /\bcalculus\b|\blinear algebra\b|\bdifferential equations?\b|\bdiscrete mathematics\b|\bmathematics\b/i],
  ['Physics & Chemistry', /\bquantum\b|\belectromagnetism\b|\boptics\b|\bphysics\b|\borganic chemistry\b|\bchemistry\b/i],
  ['Environmental Science', /\benvironmental\b|\bclimate change\b|\bsustainability\b|\becology\b|\brenewable energy\b/i],
  ['Communication', /\bcommunication\b|\bpublic speaking\b|\binterview\b|\bleadership\b|\bwriting\b/i],
];

const TECHNOLOGY_KEYS = new Set([
  'python', 'sql', 'javascript', 'typescript', 'react', 'next.js', 'node.js', 'html', 'css',
  'java', 'c++', 'c#', 'go', 'docker', 'kubernetes', 'aws', 'azure', 'google cloud', 'linux',
  'git', 'github', 'pandas', 'numpy', 'excel',
]);

const ROLE_PATTERNS = [
  ['Software engineer', /\b(python|javascript|typescript|react|java|c\+\+|c#|data structures|web development|full.?stack|git)\b/i],
  ['Cloud engineer', /\b(aws|azure|google cloud|cloud computing|docker|kubernetes|devops|linux)\b/i],
  ['Data analyst', /\b(sql|excel|data analysis|data visualization|pandas|statistics|power bi|tableau)\b/i],
  ['Machine learning engineer', /\b(machine learning|deep learning|generative ai|llm|ai agents|data science|numpy)\b/i],
  ['Cybersecurity analyst', /\b(cybersecurity|network security|vulnerability)\b/i],
  ['Mechanical engineer', /\b(thermodynamics|cad|fluid mechanics|aerospace|manufacturing|robotics|machining|heat transfer)\b/i],
  ['Electrical engineer', /\b(circuit|embedded|vlsi|iot|signals|electronics|power systems|power electronics|control systems)\b/i],
  ['Civil engineer', /\b(structural analysis|structural design|concrete|geotechnical|surveying|civil|architecture|urban planning)\b/i],
  ['Chemical engineer', /\b(chemical engineering|reaction engineering|mass transfer|process control|polymer|bioprocess)\b/i],
  ['Financial analyst', /\b(finance|accounting|valuation|banking|taxation|investment|financial modeling)\b/i],
  ['Digital marketer', /\b(digital marketing|google ads|google analytics|seo|marketing|brand)\b/i],
  ['HR generalist', /\b(human resource|hrm|talent acquisition|recruitment|onboarding|organizational)\b/i],
  ['Project manager', /\b(project management|agile|scrum|pmp|capm|operations management|supply chain)\b/i],
  ['Healthcare specialist', /\b(healthcare|public health|clinical|pharma|medical|first aid|nutrition|biotechnology)\b/i],
  ['Agricultural specialist', /\b(agriculture|agricultural|food safety|fisheries|agronomy|forestry|soil)\b/i],
  ['Legal & compliance analyst', /\b(law|legal|compliance|intellectual property|constitutional|labour law)\b/i],
];

/** Builds deduplicated skill, technology, category, role, and activity facets from verified text. */
export function buildFacets({ title = '', summary = '', extraTerms = [], categories = [], activities = [] }) {
  const haystack = plainText([title, summary, ...extraTerms, ...categories].join(' '));
  const out = [];
  const seen = new Set();
  const add = (type, rawKey) => {
    const key = plainText(rawKey, 95).toLowerCase();
    if (!key || key.length < 2) return;
    const token = type + ':' + key;
    if (seen.has(token)) return;
    seen.add(token);
    out.push({ type, key });
  };

  for (const [label, regex] of SKILL_PATTERNS) {
    if (regex.test(haystack)) {
      add(TECHNOLOGY_KEYS.has(label.toLowerCase()) ? 'technology' : 'skill', label);
    }
  }
  for (const term of extraTerms) {
    const clean = plainText(term, 80);
    if (clean && clean.length <= 60 && !/\d{4}/.test(clean)) {
      add(TECHNOLOGY_KEYS.has(clean.toLowerCase()) ? 'technology' : 'skill', clean);
    }
  }
  for (const cat of categories) add('category', cat);
  for (const [role, regex] of ROLE_PATTERNS) {
    if (regex.test(haystack)) add('role', role);
  }
  for (const act of activities) add('activity', act);
  if (/\b(hands-on|lab|project|practical|exercise)\b/i.test(haystack)) add('activity', 'hands-on');

  return out.slice(0, 40);
}

export function makeOffer({
  market = 'GLOBAL',
  tier,
  access,
  credential,
  fee,
  amount,
  priceText,
  locator,
  accessLocator,
  credentialLocator,
  issuer,
  checkedAt,
  validDays = 30,
}) {
  return {
    market,
    tier: plainText(tier, 95),
    access,
    credential,
    fee,
    ...(amount ? { amount } : {}),
    ...(priceText ? { priceText: plainText(priceText, 195) } : {}),
    locator: plainText(locator, 250),
    checkedAt,
    expiresAt: new Date(Date.parse(checkedAt) + validDays * DAY).toISOString(),
    outcome: 'verified',
    ...(accessLocator && credentialLocator
      ? {
          terms: {
            accessLocator: plainText(accessLocator, 250),
            credentialLocator: plainText(credentialLocator, 250),
            ...(issuer ? { issuer: plainText(issuer, 190) } : {}),
          },
        }
      : {}),
  };
}
