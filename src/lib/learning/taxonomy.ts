/**
 * Extensible Multi-Discipline Taxonomy & Credential Classification
 * Shared across server services (catalog enrichment, recommendations, coverage)
 * and UI components (search filters, user profile, course details).
 */

export interface SubjectDefinition {
  id: string;
  label: string;
  disciplineId: string;
  keywords: string[];
}

export interface DisciplineDefinition {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  subjects: SubjectDefinition[];
  keywords: string[];
}

export const DISCIPLINE_TAXONOMY: DisciplineDefinition[] = [
  {
    id: 'engineering',
    label: 'Engineering & Technology',
    shortLabel: 'Engineering',
    description: 'Core engineering branches, software, hardware, architecture, and applied technical systems.',
    keywords: ['engineering', 'engineer', 'cad', 'mechanics', 'thermodynamics', 'circuit', 'structural', 'vlsi', 'robotics'],
    subjects: [
      { id: 'mechanical-engineering', label: 'Mechanical Engineering', disciplineId: 'engineering', keywords: ['mechanical', 'thermodynamics', 'fluid mechanics', 'heat transfer', 'kinematics', 'dynamics', 'machining', 'solidworks', 'cad', 'ansys', 'ic engine', 'vibration', 'tribology', 'manufacturing'] },
      { id: 'electrical-engineering', label: 'Electrical Engineering', disciplineId: 'engineering', keywords: ['electrical', 'power systems', 'power electronics', 'high voltage', 'electric machine', 'switchgear', 'smart grid', 'control system', 'circuit analysis'] },
      { id: 'electronics-communication', label: 'Electronics and Communication Engineering', disciplineId: 'engineering', keywords: ['electronics', 'vlsi', 'embedded', 'microcontroller', 'signal processing', 'signals and systems', 'analog', 'digital logic', 'rf', 'microwave', 'antenna', 'telecommunication', 'ece', 'iot'] },
      { id: 'civil-engineering', label: 'Civil Engineering', disciplineId: 'engineering', keywords: ['civil', 'structural analysis', 'structural design', 'concrete', 'geotechnical', 'surveying', 'transportation engineering', 'hydraulics', 'construction', 'autocad', 'staad', 'foundation engineering'] },
      { id: 'chemical-engineering', label: 'Chemical Engineering', disciplineId: 'engineering', keywords: ['chemical engineering', 'process engineering', 'reaction engineering', 'mass transfer', 'process control', 'polymer', 'petrochemical', 'biochemical engineering'] },
      { id: 'computer-science', label: 'Computer Science and Engineering', disciplineId: 'engineering', keywords: ['computer science', 'software engineering', 'algorithms', 'data structures', 'operating system', 'compiler', 'computer architecture', 'programming', 'python', 'java', 'c++', 'typescript', 'javascript', 'react', 'machine learning', 'artificial intelligence', 'deep learning', 'llm'] },
      { id: 'information-technology', label: 'Information Science and IT', disciplineId: 'engineering', keywords: ['information technology', 'information systems', 'it support', 'networking', 'computer networks', 'cybersecurity', 'cloud computing', 'aws', 'azure', 'devops', 'docker', 'kubernetes', 'database', 'sql', 'linux', 'web development'] },
      { id: 'aerospace-engineering', label: 'Aerospace Engineering', disciplineId: 'engineering', keywords: ['aerospace', 'aeronautical', 'aerodynamics', 'flight mechanics', 'propulsion', 'spacecraft', 'orbital', 'avionic'] },
      { id: 'automobile-engineering', label: 'Automobile Engineering', disciplineId: 'engineering', keywords: ['automobile', 'automotive', 'vehicle dynamics', 'electric vehicle', 'powertrain', 'chassis', 'ev technology'] },
      { id: 'agricultural-engineering', label: 'Agricultural Engineering', disciplineId: 'engineering', keywords: ['agricultural engineering', 'farm machinery', 'irrigation', 'soil and water', 'food process engineering', 'post harvest'] },
      { id: 'biomedical-engineering', label: 'Biomedical Engineering', disciplineId: 'engineering', keywords: ['biomedical', 'bioengineering', 'medical device', 'biomechanics', 'bioinstrumentation', 'medical imaging'] },
      { id: 'biotechnology', label: 'Biotechnology', disciplineId: 'engineering', keywords: ['biotechnology', 'bioprocess', 'genetic engineering', 'bioinformatics', 'molecular biology', 'synthetic biology'] },
      { id: 'industrial-engineering', label: 'Industrial Engineering', disciplineId: 'engineering', keywords: ['industrial engineering', 'operations research', 'ergonomics', 'work study', 'lean manufacturing', 'six sigma', 'quality engineering'] },
      { id: 'environmental-engineering', label: 'Environmental Engineering', disciplineId: 'engineering', keywords: ['environmental engineering', 'wastewater', 'air pollution', 'solid waste', 'water treatment', 'remediation'] },
      { id: 'robotics-mechatronics', label: 'Robotics and Mechatronics', disciplineId: 'engineering', keywords: ['robotics', 'mechatronics', 'autonomous', 'actuator', 'plc', 'automation', 'control engineering', 'ros'] },
      { id: 'mining-metallurgical', label: 'Mining and Metallurgical Engineering', disciplineId: 'engineering', keywords: ['mining', 'metallurgy', 'metallurgical', 'material science', 'materials science', 'corrosion', 'extractive', 'surface mining', 'mineral'] },
      { id: 'architecture-planning', label: 'Architecture and Planning', disciplineId: 'engineering', keywords: ['architecture', 'urban planning', 'urban studies', 'architectural', 'building services', 'sustainable architecture', 'gis', 'spatial'] },
    ],
  },
  {
    id: 'business',
    label: 'Business and Commerce',
    shortLabel: 'Business',
    description: 'Accounting, finance, management, marketing, analytics, HR, supply chain, and operations.',
    keywords: ['business', 'commerce', 'management', 'mba', 'corporate', 'enterprise'],
    subjects: [
      { id: 'accounting', label: 'Accounting', disciplineId: 'business', keywords: ['accounting', 'accountancy', 'bookkeeping', 'audit', 'auditing', 'taxation', 'cost accounting', 'financial statement', 'gaap', 'ifrs'] },
      { id: 'finance', label: 'Finance', disciplineId: 'business', keywords: ['finance', 'financial modeling', 'valuation', 'corporate finance', 'investment', 'portfolio', 'derivatives', 'equity', 'fintech', 'managerial economics'] },
      { id: 'banking', label: 'Banking', disciplineId: 'business', keywords: ['banking', 'insurance', 'credit risk', 'commercial banking', 'central banking', 'treasury'] },
      { id: 'business-administration', label: 'Business Administration', disciplineId: 'business', keywords: ['business administration', 'bba', 'mba', 'strategic management', 'corporate strategy', 'organizational behaviour', 'business ethics', 'business law'] },
      { id: 'human-resources', label: 'Human Resources', disciplineId: 'business', keywords: ['human resource', 'hrm', 'talent acquisition', 'recruitment', 'onboarding', 'people operations', 'compensation', 'shrm', 'employee relations'] },
      { id: 'marketing', label: 'Marketing', disciplineId: 'business', keywords: ['marketing', 'brand management', 'consumer behavior', 'market research', 'sales management', 'b2b marketing', 'product marketing'] },
      { id: 'digital-marketing', label: 'Digital Marketing', disciplineId: 'business', keywords: ['digital marketing', 'seo', 'google ads', 'google analytics', 'social media marketing', 'content marketing', 'email marketing', 'performance marketing'] },
      { id: 'entrepreneurship', label: 'Entrepreneurship', disciplineId: 'business', keywords: ['entrepreneurship', 'startup', 'venture', 'innovation management', 'new enterprise', 'business plan'] },
      { id: 'business-analytics', label: 'Business Analytics', disciplineId: 'business', keywords: ['business analytics', 'business intelligence', 'power bi', 'tableau', 'excel', 'decision sciences', 'data analysis', 'kpi'] },
      { id: 'supply-chain', label: 'Supply Chain Management', disciplineId: 'business', keywords: ['supply chain', 'logistics', 'procurement', 'inventory management', 'warehouse', 'sourcing'] },
      { id: 'operations-management', label: 'Operations Management', disciplineId: 'business', keywords: ['operations management', 'production and operations', 'process improvement', 'lean', 'kaizen', 'service operations'] },
      { id: 'project-management', label: 'Project Management', disciplineId: 'business', keywords: ['project management', 'pmp', 'capm', 'agile', 'scrum', 'kanban', 'risk management', 'stakeholder'] },
    ],
  },
  {
    id: 'science',
    label: 'Science and Research',
    shortLabel: 'Science',
    description: 'Pure and applied sciences, mathematics, statistics, data science, and research methodology.',
    keywords: ['science', 'research', 'scientific', 'laboratory', 'quantitative'],
    subjects: [
      { id: 'mathematics', label: 'Mathematics', disciplineId: 'science', keywords: ['mathematics', 'calculus', 'linear algebra', 'differential equation', 'discrete mathematics', 'real analysis', 'probability', 'algebra', 'topology'] },
      { id: 'physics', label: 'Physics', disciplineId: 'science', keywords: ['physics', 'quantum', 'electromagnetism', 'optics', 'astrophysics', 'condensed matter', 'classical mechanics', 'photonics'] },
      { id: 'chemistry', label: 'Chemistry', disciplineId: 'science', keywords: ['chemistry', 'organic chemistry', 'inorganic', 'physical chemistry', 'spectroscopy', 'catalysis', 'biochemistry'] },
      { id: 'statistics', label: 'Statistics', disciplineId: 'science', keywords: ['statistics', 'statistical', 'regression', 'bayesian', 'hypothesis testing', 'stochastic', 'econometrics'] },
      { id: 'biology', label: 'Biology', disciplineId: 'science', keywords: ['biology', 'microbiology', 'botany', 'zoology', 'genetics', 'cell biology', 'ecology', 'evolution', 'neuroscience'] },
      { id: 'data-science', label: 'Data Science', disciplineId: 'science', keywords: ['data science', 'predictive modeling', 'pandas', 'numpy', 'jupyter', 'data mining', 'big data'] },
      { id: 'research-methodology', label: 'Research Methodology', disciplineId: 'science', keywords: ['research methodology', 'academic writing', 'literature review', 'experimental design', 'scientometrics', 'bibliometric'] },
      { id: 'environmental-science', label: 'Environmental Science', disciplineId: 'science', keywords: ['environmental science', 'climate change', 'sustainability', 'earth sciences', 'biodiversity', 'atmospheric', 'geology'] },
    ],
  },
  {
    id: 'healthcare',
    label: 'Healthcare and Life Sciences',
    shortLabel: 'Healthcare',
    description: 'Clinical care, public health, healthcare administration, clinical research, and pharma.',
    keywords: ['healthcare', 'health', 'medical', 'clinical', 'patient', 'hospital', 'nursing'],
    subjects: [
      { id: 'healthcare-management', label: 'Healthcare Management', disciplineId: 'healthcare', keywords: ['healthcare management', 'hospital management', 'health care', 'patient safety', 'caregiving'] },
      { id: 'healthcare-biotech', label: 'Biotechnology and Life Sciences', disciplineId: 'healthcare', keywords: ['biotech', 'genomics', 'proteomics', 'biosciences', 'life sciences'] },
      { id: 'clinical-research', label: 'Clinical Research', disciplineId: 'healthcare', keywords: ['clinical research', 'clinical trial', 'pharmacovigilance', 'good clinical practice', 'epidemiology', 'health research'] },
      { id: 'medical-lab-tech', label: 'Medical Laboratory Technology', disciplineId: 'healthcare', keywords: ['medical laboratory', 'phlebotom', 'pathology', 'hematology', 'diagnostics', 'microscopy'] },
      { id: 'public-health', label: 'Public Health', disciplineId: 'healthcare', keywords: ['public health', 'nutrition', 'first aid', 'cpr', 'bls', 'community health', 'infectious disease', 'mental health'] },
      { id: 'pharmaceutical-sciences', label: 'Pharmaceutical Sciences', disciplineId: 'healthcare', keywords: ['pharmaceutical', 'pharmacy', 'pharmacology', 'drug discovery', 'medicinal chemistry'] },
      { id: 'healthcare-administration', label: 'Healthcare Administration', disciplineId: 'healthcare', keywords: ['healthcare administration', 'medical coding', 'health informatics', 'electronic health', 'hipaa', 'medical billing'] },
    ],
  },
  {
    id: 'arts_humanities',
    label: 'Arts and Humanities',
    shortLabel: 'Arts & Humanities',
    description: 'History, languages, literature, philosophy, social sciences, economics, and media.',
    keywords: ['humanities', 'arts', 'history', 'literature', 'philosophy', 'sociology', 'political science', 'economics'],
    subjects: [
      { id: 'history-philosophy', label: 'History and Philosophy', disciplineId: 'arts_humanities', keywords: ['history', 'philosophy', 'ethics', 'digital humanities', 'archaeology', 'heritage'] },
      { id: 'languages-literature', label: 'Languages and Literature', disciplineId: 'arts_humanities', keywords: ['english', 'literature', 'linguistics', 'language', 'writing', 'esl', 'communication skills'] },
      { id: 'social-sciences', label: 'Social Sciences and Economics', disciplineId: 'arts_humanities', keywords: ['economics', 'political science', 'sociology', 'psychology', 'anthropology', 'public policy', 'geography'] },
      { id: 'media-journalism', label: 'Journalism and Media', disciplineId: 'arts_humanities', keywords: ['journalism', 'mass media', 'media studies', 'broadcasting'] },
    ],
  },
  {
    id: 'design',
    label: 'Design and Creative Industries',
    shortLabel: 'Design',
    description: 'UI/UX design, product design, graphic design, accessibility, and creative media.',
    keywords: ['design', 'creative', 'ui/ux', 'typography', 'visual', 'multimedia'],
    subjects: [
      { id: 'ui-ux-design', label: 'UI/UX and Product Design', disciplineId: 'design', keywords: ['ui/ux', 'ux design', 'user experience', 'product design', 'design thinking', 'wireframing', 'figma', 'accessibility'] },
      { id: 'graphic-visual-design', label: 'Graphic and Visual Design', disciplineId: 'design', keywords: ['graphic design', 'visual design', 'animation', 'multimedia', 'art history', 'typography'] },
      { id: 'industrial-design', label: 'Industrial and Design Engineering', disciplineId: 'design', keywords: ['design engineering', 'ergonomic design', 'industrial design', 'cad design'] },
    ],
  },
  {
    id: 'education',
    label: 'Education and Teaching',
    shortLabel: 'Education',
    description: 'Pedagogy, teacher training, educational technology, and academic instruction.',
    keywords: ['education', 'teaching', 'teacher', 'pedagogy', 'curriculum', 'instructional'],
    subjects: [
      { id: 'teacher-education', label: 'Teacher Education and Pedagogy', disciplineId: 'education', keywords: ['teacher education', 'pedagogy', 'arpit', 'teaching', 'classroom', 'curriculum', 'special education', 'early childhood'] },
      { id: 'educational-tech', label: 'Educational Technology', disciplineId: 'education', keywords: ['educational technology', 'e-learning', 'instructional design', 'mooc'] },
    ],
  },
  {
    id: 'law_compliance',
    label: 'Law and Compliance',
    shortLabel: 'Law & Compliance',
    description: 'Constitutional, corporate, labour, IP, cyber law, and regulatory compliance.',
    keywords: ['law', 'legal', 'compliance', 'regulatory', 'constitutional', 'patent', 'human rights'],
    subjects: [
      { id: 'corporate-regulatory-law', label: 'Corporate Law and Compliance', disciplineId: 'law_compliance', keywords: ['corporate law', 'business law', 'compliance', 'governance', 'gdpr', 'labour law', 'tax law'] },
      { id: 'ip-cyber-law', label: 'IP and Cyber Law', disciplineId: 'law_compliance', keywords: ['intellectual property', 'patent', 'copyright', 'cyber law', 'privacy'] },
      { id: 'public-constitutional-law', label: 'Public and Constitutional Law', disciplineId: 'law_compliance', keywords: ['constitutional law', 'criminal law', 'human rights', 'international law', 'jurisprudence'] },
    ],
  },
  {
    id: 'agriculture',
    label: 'Agriculture',
    shortLabel: 'Agriculture',
    description: 'Agronomy, food safety, fisheries, soil health, climate resilience, and agribusiness.',
    keywords: ['agriculture', 'agricultural', 'farming', 'fisheries', 'forestry', 'food safety', 'agronomy'],
    subjects: [
      { id: 'agronomy-soil', label: 'Agronomy and Soil Management', disciplineId: 'agriculture', keywords: ['agriculture', 'agronomy', 'soil', 'crop', 'horticulture', 'seed', 'organic farming'] },
      { id: 'food-safety-fisheries', label: 'Food Safety and Fisheries', disciplineId: 'agriculture', keywords: ['food safety', 'food security', 'fisheries', 'aquaculture', 'livestock', 'dairy'] },
      { id: 'climate-agribusiness', label: 'Sustainable Agriculture and Agribusiness', disciplineId: 'agriculture', keywords: ['agribusiness', 'rural development', 'climate change adaptation', 'forestry', 'tenure'] },
    ],
  },
  {
    id: 'hospitality',
    label: 'Hospitality and Tourism',
    shortLabel: 'Hospitality',
    description: 'Hotel operations, culinary and food service, tourism management, and guest service.',
    keywords: ['hospitality', 'tourism', 'hotel', 'culinary', 'travel', 'event management'],
    subjects: [
      { id: 'hospitality-management', label: 'Hospitality and Tourism Management', disciplineId: 'hospitality', keywords: ['hospitality', 'tourism', 'hotel management', 'customer service', 'food and beverage', 'culinary', 'event'] },
    ],
  },
  {
    id: 'vocational',
    label: 'Vocational and Technical Trades',
    shortLabel: 'Vocational Trades',
    description: 'Practical trades, CAD drafting, electrical/mechanical maintenance, workplace safety, and QA.',
    keywords: ['vocational', 'trade', 'technician', 'workshop', 'safety', 'hvac', 'welding', 'plumbing', 'cnc'],
    subjects: [
      { id: 'trades-maintenance', label: 'Technical Trades and Safety', disciplineId: 'vocational', keywords: ['osha', 'workplace safety', 'electrical wiring', 'plumbing', 'hvac', 'welding', 'cnc', 'carpentry', 'maintenance', 'technician'] },
      { id: 'cad-drafting-qa', label: 'Drafting and Quality Inspection', disciplineId: 'vocational', keywords: ['drafting', 'autocad', 'quality control', 'iso 9001', 'inspection'] },
    ],
  },
  {
    id: 'professional_skills',
    label: 'General Professional Skills',
    shortLabel: 'Professional Skills',
    description: 'Workplace communication, job readiness, collaboration, critical thinking, and productivity.',
    keywords: ['professional skills', 'job readiness', 'career readiness', 'soft skills', 'workplace', 'leadership'],
    subjects: [
      { id: 'communication-career', label: 'Communication and Career Readiness', disciplineId: 'professional_skills', keywords: ['communication', 'public speaking', 'interview', 'resume', 'job readiness', 'career readiness', 'leadership', 'time management', 'teamwork', 'productivity'] },
    ],
  },
];

export const ALL_DISCIPLINES = DISCIPLINE_TAXONOMY.map((d) => ({ id: d.id, label: d.label, shortLabel: d.shortLabel }));
export const ALL_SUBJECTS: SubjectDefinition[] = DISCIPLINE_TAXONOMY.flatMap((d) => d.subjects);

export type OfferClassification =
  | 'free_with_free_certificate'
  | 'free_with_paid_certificate'
  | 'audit_with_paid_certificate'
  | 'paid_including_certificate'
  | 'paid_with_separate_certificate'
  | 'paid_exam'
  | 'free_material'
  | 'unknown';

export const OFFER_CLASSIFICATION_LABELS: Record<OfferClassification, string> = {
  free_with_free_certificate: 'Free course + free certificate',
  free_with_paid_certificate: 'Free course + paid certificate',
  audit_with_paid_certificate: 'Free audit + paid verified certificate',
  paid_including_certificate: 'Paid course + certificate included',
  paid_with_separate_certificate: 'Paid course + separately paid certificate',
  paid_exam: 'Paid certification examination',
  free_material: 'Free learning material (no certificate)',
  unknown: 'Unknown or unverified pricing/certificate',
};

export type CredentialKindId =
  | 'course_completion_certificate'
  | 'professional_certification'
  | 'industry_certification'
  | 'university_certificate'
  | 'exam_credential'
  | 'cpd_recognition'
  | 'professional_licence'
  | 'open_learning'
  | 'unverified';

export const CREDENTIAL_KIND_LABELS: Record<CredentialKindId, string> = {
  course_completion_certificate: 'Course completion certificate',
  professional_certification: 'Professional certification',
  industry_certification: 'Industry-recognised certification',
  university_certificate: 'University-issued certificate',
  exam_credential: 'Examination-based credential',
  cpd_recognition: 'Continuing professional development (CPD) recognition',
  professional_licence: 'Professional licence / regulated qualification',
  open_learning: 'Open learning material (no certificate)',
  unverified: 'Unverified credential type (check provider)',
};

export interface EducationLevelOption {
  id: string;
  label: string;
  requiresDegreeDetails: boolean;
}

export const EDUCATION_LEVELS: EducationLevelOption[] = [
  { id: 'no_formal_degree', label: 'No formal degree / Self-taught / Vocational', requiresDegreeDetails: false },
  { id: 'high_school', label: 'High school / Pre-university (10+2)', requiresDegreeDetails: false },
  { id: 'diploma_vocational', label: 'Diploma / ITI / Technical certificate', requiresDegreeDetails: false },
  { id: 'undergraduate', label: 'Undergraduate student (B.Tech / B.E. / B.Sc / B.Com / B.A. / BBA)', requiresDegreeDetails: true },
  { id: 'graduate', label: 'Recent graduate / Bachelor degree holder', requiresDegreeDetails: true },
  { id: 'postgraduate', label: 'Postgraduate (MBA / M.Tech / M.Sc / M.Com / M.A.)', requiresDegreeDetails: true },
  { id: 'doctorate', label: 'Doctorate / PhD / Research scholar', requiresDegreeDetails: true },
  { id: 'working_professional', label: 'Working professional / Career switcher', requiresDegreeDetails: false },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(haystack: string, keyword: string): boolean {
  const clean = keyword.trim().toLowerCase();
  if (!clean) return false;
  if (clean.length <= 3 || clean.includes('+') || clean.includes('#') || clean.includes('/')) {
    const rx = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(clean)}(?:$|[^a-z0-9])`, 'i');
    return rx.test(haystack);
  }
  return haystack.includes(clean);
}

export interface DisciplineMappingResult {
  primaryDisciplineId: string;
  primaryDisciplineLabel: string;
  disciplineIds: string[];
  disciplineLabels: string[];
  primarySubjectId: string | null;
  primarySubjectLabel: string | null;
  subjectIds: string[];
  subjectLabels: string[];
}

export function classifyOfferingDisciplines(input: {
  title: string;
  summary?: string;
  categories?: string[];
  skills?: string[];
  roles?: string[];
  provider?: string;
  explicitDiscipline?: string;
  explicitSubject?: string;
}): DisciplineMappingResult {
  const categoryText = (input.categories ?? []).join(' ').toLowerCase();
  const bodyText = [
    input.explicitDiscipline ?? '',
    input.explicitSubject ?? '',
    input.title,
    input.summary ?? '',
    ...(input.categories ?? []),
    ...(input.skills ?? []),
    ...(input.roles ?? []),
  ]
    .join(' ')
    .toLowerCase();

  const subjectScores = new Map<string, { subject: SubjectDefinition; score: number }>();

  for (const disc of DISCIPLINE_TAXONOMY) {
    for (const subj of disc.subjects) {
      let score = 0;
      if (input.explicitSubject && input.explicitSubject.toLowerCase() === subj.id) score += 20;
      if (categoryText && matchesKeyword(categoryText, subj.label.toLowerCase())) score += 8;
      for (const kw of subj.keywords) {
        if (matchesKeyword(categoryText, kw)) score += 6;
        else if (matchesKeyword(input.title.toLowerCase(), kw)) score += 5;
        else if (matchesKeyword(bodyText, kw)) score += 2;
      }
      if (score > 0) {
        subjectScores.set(subj.id, { subject: subj, score });
      }
    }
  }

  const rankedSubjects = [...subjectScores.values()].sort((a, b) => b.score - a.score);
  const discScores = new Map<string, { disc: DisciplineDefinition; score: number }>();

  for (const item of rankedSubjects) {
    const disc = DISCIPLINE_TAXONOMY.find((d) => d.id === item.subject.disciplineId);
    if (!disc) continue;
    const prev = discScores.get(disc.id);
    if (!prev || item.score > prev.score) {
      discScores.set(disc.id, { disc, score: item.score });
    }
  }

  for (const disc of DISCIPLINE_TAXONOMY) {
    let score = discScores.get(disc.id)?.score ?? 0;
    if (input.explicitDiscipline && input.explicitDiscipline.toLowerCase() === disc.id) score += 20;
    for (const kw of disc.keywords) {
      if (matchesKeyword(categoryText, kw)) score += 4;
      else if (matchesKeyword(bodyText, kw)) score += 1;
    }
    if (score > 0) {
      discScores.set(disc.id, { disc, score });
    }
  }

  // Fallback for open programming/technical providers when nothing specific matched
  if (!discScores.size) {
    const pLower = (input.provider ?? '').toLowerCase();
    const fallbackId = /programming historian|saylor/.test(pLower)
      ? 'arts_humanities'
      : /fao/.test(pLower)
        ? 'agriculture'
        : /skillshop/.test(pLower)
          ? 'business'
          : 'engineering';
    const disc = DISCIPLINE_TAXONOMY.find((d) => d.id === fallbackId)!;
    discScores.set(disc.id, { disc, score: 1 });
  }

  const rankedDiscs = [...discScores.values()].sort((a, b) => b.score - a.score);
  const topSubjects = rankedSubjects.slice(0, 3).map((x) => x.subject);
  const topDiscs = rankedDiscs.slice(0, 2).map((x) => x.disc);

  return {
    primaryDisciplineId: topDiscs[0].id,
    primaryDisciplineLabel: topDiscs[0].label,
    disciplineIds: topDiscs.map((d) => d.id),
    disciplineLabels: topDiscs.map((d) => d.label),
    primarySubjectId: topSubjects[0]?.id ?? null,
    primarySubjectLabel: topSubjects[0]?.label ?? null,
    subjectIds: topSubjects.map((s) => s.id),
    subjectLabels: topSubjects.map((s) => s.label),
  };
}

export function classifyCredentialKind(input: {
  kind: string;
  provider: string;
  title?: string;
  certificateType?: string;
  examRequirements?: string;
  classification?: string;
  attribution?: string;
}): { id: CredentialKindId; label: string } {
  const combined = [
    input.certificateType ?? '',
    input.examRequirements ?? '',
    input.title ?? '',
    input.attribution ?? '',
  ]
    .join(' ')
    .toLowerCase();
  const prov = input.provider.toLowerCase();

  if (input.classification === 'free_material') {
    return { id: 'open_learning', label: CREDENTIAL_KIND_LABELS.open_learning };
  }
  if (/\bcpd\b|continuing professional development/i.test(combined)) {
    return { id: 'cpd_recognition', label: CREDENTIAL_KIND_LABELS.cpd_recognition };
  }
  if (input.kind === 'exam' || input.classification === 'paid_exam' || /\bproctored.*exam\b|\bexam\b/i.test(input.examRequirements ?? '')) {
    if (/(nptel|swayam|aicte)/i.test(prov)) {
      return { id: 'university_certificate', label: CREDENTIAL_KIND_LABELS.university_certificate };
    }
    return { id: 'exam_credential', label: CREDENTIAL_KIND_LABELS.exam_credential };
  }
  if (/(university|saylor|mit|iit|iisc|helsinki)/i.test(prov) && input.classification === 'free_with_free_certificate') {
    return { id: 'university_certificate', label: CREDENTIAL_KIND_LABELS.university_certificate };
  }
  if (input.kind === 'certification' && /(microsoft|aws|amazon|comptia|linux foundation|github|cisco|ibm)/i.test(prov)) {
    return { id: 'industry_certification', label: CREDENTIAL_KIND_LABELS.industry_certification };
  }
  if (input.kind === 'certification' || /\bprofessional\s+certificat/i.test(combined)) {
    return { id: 'professional_certification', label: CREDENTIAL_KIND_LABELS.professional_certification };
  }
  if (
    input.classification === 'free_with_free_certificate' ||
    input.classification === 'free_with_paid_certificate' ||
    input.classification === 'audit_with_paid_certificate' ||
    input.classification === 'paid_including_certificate' ||
    input.classification === 'paid_with_separate_certificate' ||
    /\bcompletion\s+certificate\b/i.test(combined)
  ) {
    return { id: 'course_completion_certificate', label: CREDENTIAL_KIND_LABELS.course_completion_certificate };
  }
  return { id: 'unverified', label: CREDENTIAL_KIND_LABELS.unverified };
}

export function inferUserDisciplineSignals(input: {
  discipline?: string | null;
  degree?: string | null;
  fieldOfStudy?: string | null;
  professionOrIndustry?: string | null;
  targetRole?: string | null;
  careerInterests?: string[];
  skillsToDevelop?: string[];
  coursework?: string[];
}): { disciplineIds: string[]; subjectIds: string[]; isExplicitlyTechnicalIt: boolean } {
  const explicitDisc = (input.discipline ?? '').trim().toLowerCase();
  const combined = [
    explicitDisc,
    input.degree ?? '',
    input.fieldOfStudy ?? '',
    input.professionOrIndustry ?? '',
    input.targetRole ?? '',
    ...(input.careerInterests ?? []),
    ...(input.skillsToDevelop ?? []),
    ...(input.coursework ?? []),
  ]
    .join(' ')
    .toLowerCase()
    .trim();

  if (!combined) {
    return { disciplineIds: [], subjectIds: [], isExplicitlyTechnicalIt: false };
  }

  const discSet = new Set<string>();
  const subjSet = new Set<string>();

  for (const d of DISCIPLINE_TAXONOMY) {
    if (explicitDisc && (d.id === explicitDisc || d.label.toLowerCase() === explicitDisc || d.shortLabel.toLowerCase() === explicitDisc)) {
      discSet.add(d.id);
    }
    for (const s of d.subjects) {
      if (explicitDisc && (s.id === explicitDisc || s.label.toLowerCase() === explicitDisc)) {
        discSet.add(d.id);
        subjSet.add(s.id);
      }
      if (s.keywords.some((kw) => matchesKeyword(combined, kw))) {
        discSet.add(d.id);
        subjSet.add(s.id);
      }
    }
    if (d.keywords.some((kw) => matchesKeyword(combined, kw))) {
      discSet.add(d.id);
    }
  }

  // Common degree abbreviations
  if (/\bmba\b|\bbba\b|\bb\.?com\b|\bm\.?com\b|\bca\b|\bcfa\b/i.test(combined)) {
    discSet.add('business');
  }
  if (/\bmbbs\b|\bb\.?pharm\b|\bm\.?pharm\b|\bbds\b|\bmph\b|\bnursing\b/i.test(combined)) {
    discSet.add('healthcare');
  }
  if (/\bllb\b|\bllm\b|\bba llb\b/i.test(combined)) {
    discSet.add('law_compliance');
  }
  if (/\bb\.?ed\b|\bm\.?ed\b/i.test(combined)) {
    discSet.add('education');
  }
  if (/\bb\.?sc\b|\bm\.?sc\b/i.test(combined) && !subjSet.has('computer-science')) {
    discSet.add('science');
  }
  if (/\bb\.?arch\b/i.test(combined)) {
    discSet.add('engineering');
    subjSet.add('architecture-planning');
  }

  const isExplicitlyTechnicalIt =
    subjSet.has('computer-science') ||
    subjSet.has('information-technology') ||
    /\b(software|developer|programmer|devops|cloud engineer|cybersecurity|full stack|frontend|backend|sde|computer science|mca|bca)\b/i.test(combined);

  return {
    disciplineIds: [...discSet],
    subjectIds: [...subjSet],
    isExplicitlyTechnicalIt,
  };
}

