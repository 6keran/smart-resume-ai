import type { DatabaseClient } from '../../db/adapter';
import { getDb } from '../../db';
import { buildUnifiedStudentContext, type UnifiedStudentContext } from '../unifiedStudentContext';
import { getVerifiedCatalogSnapshot, tokens, type VerifiedCatalogEntry } from './recommendations';
import { personalLibrary, LearningError } from './personal';
import { registerUserPlanInvalidator } from './cacheRegistry';
import { ALL_DISCIPLINES, inferUserDisciplineSignals, OFFER_CLASSIFICATION_LABELS } from '@/lib/learning/taxonomy';

// ============================================================================
// TYPES & CONTRACTS (R3 PERSONALIZED CAREER RECOMMENDATION ENGINE)
// ============================================================================

export type SkillEvidenceStatus = 'explicit' | 'assessed' | 'inferred' | 'not_found';

export interface ProfileSkillRecord {
  skill: string;
  canonicalKey: string;
  status: SkillEvidenceStatus;
  provenance: string;
  priority: 'critical' | 'recommended' | 'job_required' | 'job_preferred' | 'ats_gap' | 'profile';
  scorePercent?: number;
  assessmentPassed?: boolean;
}

export interface JobRequirementAnalysis {
  jobId: string;
  jobTitle: string;
  company: string;
  status: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  technologies: string[];
  tools: string[];
  experienceExpectation: string;
  certificationsMentioned: string[];
  educationalRequirements: string[];
  coveredRequirements: string[];
  missingRequirements: string[];
}

export interface CourseExplanation {
  whyRecommended: string;
  missingSkillsAddressed: string[];
  jobRequirementsSupported: string[];
  whatYouWillLearn: string;
  estimatedDuration: string;
  learningAccess: string;
  certificateAvailability: string;
  certificateConditions: string | null;
  prerequisiteNote: string;
  prerequisiteMet: boolean;
  providerName: string;
  providerUrl: string;
}

export interface RecommendedCourse extends VerifiedCatalogEntry {
  coveredMissingSkills: string[];
  coveredProfileSkills: string[];
  supportedJobs: string[];
  relevanceScore: number;
  trackingStatus: 'recommended' | 'in_progress' | 'completed';
  saved: boolean;
  difficultyRank: number;
  explanation: CourseExplanation;
}

export type RecommendationCategoryId =
  | 'recommended_career'
  | 'skills_next'
  | 'target_jobs'
  | 'free_gaps'
  | 'free_certificates'
  | 'industry_certifications'
  | 'beginner_paths'
  | 'intermediate_paths'
  | 'advanced_paths'
  | 'practical_projects';

export interface SkillNextGroup {
  skill: string;
  canonicalKey: string;
  priority: string;
  reason: string;
  courses: RecommendedCourse[];
}

export interface RecommendationCategory {
  id: RecommendationCategoryId;
  title: string;
  subtitle: string;
  items: RecommendedCourse[];
  skillGroups?: SkillNextGroup[];
}

export interface RoadmapStep {
  stepNumber: number;
  stageKey: string;
  stageTitle: string;
  focusSkills: string[];
  course: RecommendedCourse;
  positionReason: string;
  prerequisiteStatus: 'met_by_profile' | 'covered_in_earlier_step' | 'recommended_before_next' | 'none_listed';
}

export interface CareerLearningPlan {
  generatedAt: string;
  market: string;
  includeCompleted: boolean;
  performance: {
    totalMs: number;
    catalogCacheHit: boolean;
    planCacheHit: boolean;
    catalogSize: number;
    providerCount: number;
  };
  profile: {
    targetRole: string | null;
    experienceLevel: string;
    experienceTier: 'fresher' | 'early_career' | 'experienced';
    educationLevel: string | null;
    discipline: string | null;
    professionOrIndustry: string | null;
    skillsToDevelop: string[];
    education: { institution: string; degree: string; fieldOfStudy: string; coursework: string[] } | null;
    projectsCount: number;
    experienceCount: number;
    resumeAnalyzedAt: string | null;
    latestAtsScore: number | null;
    atsMissingKeywords: string[];
    skillInventory: ProfileSkillRecord[];
    counts: { explicit: number; assessed: number; inferred: number; notFound: number };
    honestNote: string;
  };
  targetJobs: {
    totalSavedJobs: number;
    jobs: JobRequirementAnalysis[];
    aggregateRequired: string[];
    aggregatePreferred: string[];
    aggregateTechnologies: string[];
    aggregateTools: string[];
    certificationsMentioned: string[];
    educationalRequirements: string[];
  };
  tracker: {
    inProgress: RecommendedCourse[];
    saved: RecommendedCourse[];
    completedCount: number;
    completedTitles: string[];
    earnedCredentials: { name: string; issuer: string; completedOn: string }[];
  };
  roadmap: {
    title: string;
    summary: string;
    steps: RoadmapStep[];
  };
  categories: RecommendationCategory[];
  nextSteps: { title: string; description: string; href: string }[];
}

// ============================================================================
// ONTOLOGY, ALIASES & PREREQUISITE GRAPH
// ============================================================================

const SKILL_ALIASES: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  ts: 'typescript',
  k8s: 'kubernetes',
  gcp: 'google cloud',
  ml: 'machine learning',
  dl: 'deep learning',
  genai: 'generative ai',
  llm: 'llm',
  llms: 'llm',
  'large language models': 'llm',
  dsa: 'data structures',
  'data structures and algorithms': 'algorithms and data structures',
  oop: 'object-oriented programming',
  oops: 'object-oriented programming',
  postgres: 'postgresql',
  powerbi: 'power bi',
  reactjs: 'react',
  'react.js': 'react',
  nextjs: 'next.js',
  nodejs: 'node.js',
  'rest api': 'rest apis',
  rest: 'rest apis',
  networking: 'computer networks',
  network: 'computer networks',
  linux: 'bash',
  shell: 'bash',
  'shell scripting': 'bash',
  containers: 'docker',
  containerization: 'docker',
  cicd: 'devops',
  'ci/cd': 'devops',
  cloud: 'cloud computing',
  'spread sheets': 'excel',
  spreadsheets: 'excel',
  'ui/ux': 'ui/ux design',
  'ux design': 'ui/ux design',
  accessibility: 'ui/ux design',
  'agentic ai': 'ai agents',
  agentic: 'ai agents',
};

const TOOL_KEYS = new Set([
  'git', 'github', 'docker', 'kubernetes', 'bash', 'linux', 'excel', 'power bi',
  'tableau', 'pandas', 'numpy', 'react', 'next.js', 'node.js', 'postgresql',
  'azure', 'aws', 'google cloud', 'langchain',
]);

interface RoleStageBlueprint {
  key: string;
  title: string;
  skills: string[];
  reasonTemplate: string;
  requires?: string[];
}

interface RoleBlueprint {
  title: string;
  aliases: string[];
  criticalSkills: string[];
  recommendedSkills: string[];
  stages: RoleStageBlueprint[];
}

const ROLE_BLUEPRINTS: RoleBlueprint[] = [
  {
    title: 'Cloud Engineer',
    aliases: ['cloud', 'devops', 'site reliability', 'sre', 'infrastructure', 'platform engineer'],
    criticalSkills: ['computer networks', 'bash', 'cloud computing', 'azure', 'aws', 'docker', 'cybersecurity'],
    recommendedSkills: ['kubernetes', 'devops', 'python', 'git', 'sql', 'rest apis'],
    stages: [
      { key: 'networking', title: 'Stage 1 · Networking Fundamentals', skills: ['computer networks', 'rest apis'], reasonTemplate: 'Builds core networking protocols before provisioning cloud networks and services.' },
      { key: 'linux', title: 'Stage 2 · Linux & Command Line Foundations', skills: ['bash', 'linux', 'git'], reasonTemplate: 'Establishes shell and version-control fluency needed for cloud environments and containers.' },
      { key: 'cloud_basics', title: 'Stage 3 · Cloud Computing Basics', skills: ['cloud computing', 'cloud'], reasonTemplate: 'Introduces cloud service models, virtualization, and distributed infrastructure.', requires: ['networking'] },
      { key: 'cloud_platform', title: 'Stage 4 · Cloud Platform & Azure/AWS Architecture', skills: ['azure', 'aws', 'google cloud', 'solution architect'], reasonTemplate: 'Applies foundational cloud concepts to major platform architectures and workloads.', requires: ['cloud_basics'] },
      { key: 'security_containers', title: 'Stage 5 · Cloud Security & Containers', skills: ['cybersecurity', 'docker', 'kubernetes', 'devops'], reasonTemplate: 'Hardens systems and introduces container packaging and orchestration.', requires: ['linux', 'cloud_basics'] },
      { key: 'cloud_capstone', title: 'Stage 6 · Practical Cloud Deployment & Certifications', skills: ['kubernetes', 'azure', 'cloud computing', 'ai agents'], reasonTemplate: 'Consolidates hands-on implementation or external certification readiness.', requires: ['cloud_platform'] },
    ],
  },
  {
    title: 'Software Engineer',
    aliases: ['software developer', 'full stack', 'frontend', 'backend', 'sde', 'web developer'],
    criticalSkills: ['python', 'javascript', 'typescript', 'sql', 'git', 'data structures', 'algorithms and data structures', 'rest apis'],
    recommendedSkills: ['react', 'next.js', 'node.js', 'html', 'css', 'docker', 'software design and engineering'],
    stages: [
      { key: 'prog_basics', title: 'Stage 1 · Programming & Web Foundations', skills: ['python', 'javascript', 'html', 'css', 'git'], reasonTemplate: 'Establishes core programming syntax, web building blocks, and version control.' },
      { key: 'dsa_db', title: 'Stage 2 · Data Structures, Algorithms & SQL', skills: ['data structures', 'algorithms and data structures', 'sql'], reasonTemplate: 'Strengthens algorithmic problem solving and relational data modeling.', requires: ['prog_basics'] },
      { key: 'web_apps', title: 'Stage 3 · Modern Web & Backend Systems', skills: ['web development', 'react', 'typescript', 'node.js', 'rest apis'], reasonTemplate: 'Connects frontend interfaces with structured backend APIs.', requires: ['prog_basics'] },
      { key: 'swe_eng', title: 'Stage 4 · Software Engineering, Security & Practical Projects', skills: ['software design and engineering', 'docker', 'cybersecurity', 'cloud computing'], reasonTemplate: 'Practices testing, modular design, and containerized production workflows.', requires: ['dsa_db', 'web_apps'] },
    ],
  },
  {
    title: 'Data Analyst',
    aliases: ['data analysis', 'business analyst', 'bi analyst', 'analytics', 'financial analyst'],
    criticalSkills: ['sql', 'python', 'statistics', 'data analysis', 'data visualization', 'excel'],
    recommendedSkills: ['pandas', 'numpy', 'r', 'data science', 'machine learning', 'finance'],
    stages: [
      { key: 'data_foundations', title: 'Stage 1 · Statistics & Analytical Foundations', skills: ['statistics', 'excel', 'data'], reasonTemplate: 'Builds quantitative reasoning and descriptive statistics before programmatic analysis.' },
      { key: 'sql_python', title: 'Stage 2 · SQL & Python for Data Analysis', skills: ['sql', 'python', 'pandas', 'numpy'], reasonTemplate: 'Enables structured dataset querying, cleaning, and repeatable transformation.', requires: ['data_foundations'] },
      { key: 'viz_bi', title: 'Stage 3 · Data Visualization & Reporting', skills: ['data visualization', 'data analysis', 'r'], reasonTemplate: 'Translates analytical findings into clear charts, dashboards, and decision memos.', requires: ['sql_python'] },
      { key: 'predictive_intro', title: 'Stage 4 · Applied Analytics & Introductory Machine Learning', skills: ['data science', 'machine learning'], reasonTemplate: 'Extends descriptive analytics into forecasting and predictive modeling.', requires: ['sql_python'] },
    ],
  },
  {
    title: 'Machine Learning & AI Engineer',
    aliases: ['machine learning', 'ai engineer', 'data scientist', 'deep learning', 'genai', 'llm', 'nlp'],
    criticalSkills: ['python', 'statistics', 'machine learning', 'data science', 'deep learning', 'llm'],
    recommendedSkills: ['generative ai', 'ai agents', 'computer vision', 'langchain', 'sql', 'docker'],
    stages: [
      { key: 'ml_python_math', title: 'Stage 1 · Python, Statistics & Quantitative Foundations', skills: ['python', 'statistics', 'data science'], reasonTemplate: 'Covers Python programming and probability/statistics before training models.' },
      { key: 'ml_core', title: 'Stage 2 · Core Machine Learning', skills: ['machine learning', 'data analysis', 'numpy', 'pandas'], reasonTemplate: 'Introduces supervised/unsupervised algorithms, validation, and feature engineering.', requires: ['ml_python_math'] },
      { key: 'dl_nlp', title: 'Stage 3 · Deep Learning, Computer Vision & LLMs', skills: ['deep learning', 'llm', 'generative ai', 'computer vision'], reasonTemplate: 'Builds neural architectures and modern language/vision models atop ML fundamentals.', requires: ['ml_core'] },
      { key: 'ai_agents_prod', title: 'Stage 4 · Applied AI Agents & Deployment', skills: ['ai agents', 'langchain', 'docker'], reasonTemplate: 'Delivers agent workflows and reproducible AI application projects.', requires: ['dl_nlp'] },
    ],
  },
  {
    title: 'Cybersecurity Analyst',
    aliases: ['security', 'cybersecurity', 'infosec', 'network security', 'soc analyst'],
    criticalSkills: ['computer networks', 'bash', 'cybersecurity', 'python', 'cloud computing'],
    recommendedSkills: ['docker', 'sql', 'git', 'azure'],
    stages: [
      { key: 'sec_net', title: 'Stage 1 · Networking & Operating Systems Basics', skills: ['computer networks', 'bash', 'linux'], reasonTemplate: 'Establishes network packet, protocol, and OS administration basics required for security analysis.' },
      { key: 'sec_core', title: 'Stage 2 · Cybersecurity & Defensive Foundations', skills: ['cybersecurity'], reasonTemplate: 'Covers threat vectors, cryptography principles, and vulnerability analysis.', requires: ['sec_net'] },
      { key: 'sec_sys', title: 'Stage 3 · System, Network & Cloud Security', skills: ['cloud computing', 'azure', 'docker'], reasonTemplate: 'Applies security controls across cloud infrastructure and software systems.', requires: ['sec_core'] },
    ],
  },
  {
    title: 'Mechanical Engineer',
    aliases: ['mechanical', 'cad engineer', 'manufacturing engineer', 'automotive', 'automobile', 'aerospace', 'thermal', 'mechatronics', 'robotics'],
    criticalSkills: ['thermodynamics', 'cad modeling', 'manufacturing processes', 'robotics & automation', 'mathematics'],
    recommendedSkills: ['quality & safety', 'project management', 'python', 'environmental science'],
    stages: [
      { key: 'mech_core', title: 'Stage 1 · Core Mechanical & Thermal Sciences', skills: ['thermodynamics', 'mathematics', 'physics & chemistry'], reasonTemplate: 'Builds core thermo-fluid, mechanics, and analytical foundations.' },
      { key: 'mech_design', title: 'Stage 2 · CAD, Design & Manufacturing', skills: ['cad modeling', 'manufacturing processes', 'robotics & automation'], reasonTemplate: 'Applies engineering principles to design, tolerances, and manufacturing systems.', requires: ['mech_core'] },
      { key: 'mech_pro', title: 'Stage 3 · Quality, Simulation & Industry Readiness', skills: ['quality & safety', 'project management', 'python'], reasonTemplate: 'Prepares for industrial reliability, simulation, and technical project leadership.', requires: ['mech_design'] },
    ],
  },
  {
    title: 'Electrical & Electronics Engineer',
    aliases: ['electrical', 'electronics', 'ece', 'embedded', 'vlsi', 'power systems', 'circuit', 'instrumentation', 'telecommunication'],
    criticalSkills: ['circuit analysis', 'embedded systems', 'iot', 'robotics & automation', 'mathematics'],
    recommendedSkills: ['python', 'physics & chemistry', 'statistics', 'project management'],
    stages: [
      { key: 'ee_circuits', title: 'Stage 1 · Circuits, Signals & Electronics Foundations', skills: ['circuit analysis', 'mathematics', 'physics & chemistry'], reasonTemplate: 'Establishes circuit theory, analog/digital logic, and signal foundations.' },
      { key: 'ee_embedded', title: 'Stage 2 · Embedded Systems, VLSI & IoT', skills: ['embedded systems', 'iot', 'robotics & automation'], reasonTemplate: 'Translates circuit knowledge into microcontroller, sensor, and control architectures.', requires: ['ee_circuits'] },
      { key: 'ee_systems', title: 'Stage 3 · Computation & Industry Engineering Practice', skills: ['python', 'statistics', 'project management'], reasonTemplate: 'Integrates simulation, automation scripting, and engineering project workflows.', requires: ['ee_embedded'] },
    ],
  },
  {
    title: 'Civil & Architecture Engineer',
    aliases: ['civil', 'structural', 'construction', 'architecture', 'urban planning', 'geotechnical', 'surveying', 'environmental engineering'],
    criticalSkills: ['structural analysis', 'surveying', 'architecture & urban planning', 'environmental science', 'project management'],
    recommendedSkills: ['cad modeling', 'quality & safety', 'mathematics', 'excel'],
    stages: [
      { key: 'civ_base', title: 'Stage 1 · Mechanics, Surveying & Materials', skills: ['structural analysis', 'surveying', 'mathematics'], reasonTemplate: 'Establishes structural mechanics, surveying, and civil material behavior.' },
      { key: 'civ_design', title: 'Stage 2 · Structural Design, Planning & Environment', skills: ['architecture & urban planning', 'cad modeling', 'environmental science'], reasonTemplate: 'Applies structural and spatial design codes to sustainable infrastructure.', requires: ['civ_base'] },
      { key: 'civ_mgmt', title: 'Stage 3 · Construction Management, Safety & Quality', skills: ['project management', 'quality & safety', 'excel'], reasonTemplate: 'Builds estimation, quality assurance, and site project execution readiness.', requires: ['civ_design'] },
    ],
  },
  {
    title: 'Chemical & Biotechnology Engineer',
    aliases: ['chemical', 'biotech', 'biotechnology', 'biomedical', 'process engineer', 'metallurgy', 'mining'],
    criticalSkills: ['chemical process engineering', 'biotechnology', 'materials & metallurgy', 'environmental science', 'statistics'],
    recommendedSkills: ['quality & safety', 'physics & chemistry', 'python', 'project management'],
    stages: [
      { key: 'chem_base', title: 'Stage 1 · Chemical, Materials & Biological Foundations', skills: ['physics & chemistry', 'biotechnology', 'materials & metallurgy'], reasonTemplate: 'Establishes reaction kinetics, molecular biology, and material foundations.' },
      { key: 'chem_proc', title: 'Stage 2 · Process Engineering & Environmental Systems', skills: ['chemical process engineering', 'environmental science', 'statistics'], reasonTemplate: 'Applies process control, mass transfer, and quantitative analysis.', requires: ['chem_base'] },
      { key: 'chem_qa', title: 'Stage 3 · Quality, Safety & Project Execution', skills: ['quality & safety', 'project management'], reasonTemplate: 'Reinforces industrial safety, compliance, and scale-up management.', requires: ['chem_proc'] },
    ],
  },
  {
    title: 'Business & Management Professional',
    aliases: ['mba', 'business administration', 'management', 'operations', 'supply chain', 'project manager', 'product manager', 'entrepreneur'],
    criticalSkills: ['project management', 'finance', 'accounting', 'supply chain management', 'marketing', 'communication'],
    recommendedSkills: ['entrepreneurship', 'excel', 'data analysis', 'human resources', 'law & compliance'],
    stages: [
      { key: 'biz_core', title: 'Stage 1 · Management, Accounting & Financial Foundations', skills: ['accounting', 'finance', 'communication'], reasonTemplate: 'Builds core financial literacy, reporting, and managerial communication.' },
      { key: 'biz_ops', title: 'Stage 2 · Operations, Supply Chain & Market Strategy', skills: ['supply chain management', 'marketing', 'entrepreneurship', 'excel'], reasonTemplate: 'Connects operations execution with market growth and analytical decision-making.', requires: ['biz_core'] },
      { key: 'biz_lead', title: 'Stage 3 · Project Leadership & Governance', skills: ['project management', 'human resources', 'law & compliance'], reasonTemplate: 'Prepares for cross-functional project delivery and organizational leadership.', requires: ['biz_ops'] },
    ],
  },
  {
    title: 'Commerce, Accounting & Finance Analyst',
    aliases: ['commerce', 'b.com', 'm.com', 'accounting', 'finance', 'banking', 'financial analyst', 'investment', 'taxation', 'chartered accountant'],
    criticalSkills: ['accounting', 'finance', 'excel', 'data analysis', 'law & compliance'],
    recommendedSkills: ['statistics', 'data visualization', 'communication', 'project management'],
    stages: [
      { key: 'fin_acct', title: 'Stage 1 · Accounting, Taxation & Financial Statements', skills: ['accounting', 'law & compliance'], reasonTemplate: 'Builds double-entry accounting, taxation, and regulatory literacy.' },
      { key: 'fin_model', title: 'Stage 2 · Corporate Finance, Banking & Spreadsheets', skills: ['finance', 'excel', 'statistics'], reasonTemplate: 'Develops valuation, banking, and quantitative spreadsheet modeling skills.', requires: ['fin_acct'] },
      { key: 'fin_bi', title: 'Stage 3 · Financial Analytics & Advisory Communication', skills: ['data analysis', 'data visualization', 'communication'], reasonTemplate: 'Translates financial models into executive reporting and decision support.', requires: ['fin_model'] },
    ],
  },
  {
    title: 'Marketing & Digital Growth Specialist',
    aliases: ['digital marketing', 'marketing', 'seo', 'brand', 'growth', 'sales'],
    criticalSkills: ['digital marketing', 'marketing', 'communication', 'data visualization'],
    recommendedSkills: ['data analysis', 'excel', 'entrepreneurship', 'ui/ux design'],
    stages: [
      { key: 'mkt_base', title: 'Stage 1 · Marketing Strategy & Communication', skills: ['marketing', 'communication'], reasonTemplate: 'Establishes customer positioning, messaging, and funnel strategy.' },
      { key: 'mkt_dig', title: 'Stage 2 · Digital Channels, SEO & Paid Acquisition', skills: ['digital marketing', 'ui/ux design'], reasonTemplate: 'Applies search, analytics, and digital campaign tools.', requires: ['mkt_base'] },
      { key: 'mkt_analytics', title: 'Stage 3 · Campaign Analytics & Growth Reporting', skills: ['data visualization', 'data analysis', 'excel'], reasonTemplate: 'Measures campaign ROI and conversion performance.', requires: ['mkt_dig'] },
    ],
  },
  {
    title: 'Human Resources & People Operations Specialist',
    aliases: ['human resources', 'hr', 'talent acquisition', 'recruitment', 'people operations', 'shrm'],
    criticalSkills: ['human resources', 'communication', 'law & compliance'],
    recommendedSkills: ['project management', 'excel', 'data analysis'],
    stages: [
      { key: 'hr_core', title: 'Stage 1 · HR Foundations & Talent Acquisition', skills: ['human resources', 'communication'], reasonTemplate: 'Builds structured hiring, onboarding, and employee communication fundamentals.' },
      { key: 'hr_comp', title: 'Stage 2 · Labour Law, Compliance & People Analytics', skills: ['law & compliance', 'excel', 'project management'], reasonTemplate: 'Ensures compliant HR operations and structured workforce reporting.', requires: ['hr_core'] },
    ],
  },
  {
    title: 'Healthcare & Life Sciences Specialist',
    aliases: ['healthcare', 'public health', 'clinical', 'nursing', 'medical', 'pharma', 'hospital', 'health administration'],
    criticalSkills: ['healthcare & public health', 'biotechnology', 'quality & safety', 'communication'],
    recommendedSkills: ['statistics', 'project management', 'research methodology', 'law & compliance'],
    stages: [
      { key: 'hc_core', title: 'Stage 1 · Public Health, Clinical & Life Science Basics', skills: ['healthcare & public health', 'biotechnology'], reasonTemplate: 'Builds evidence-based healthcare, patient safety, and clinical foundations.' },
      { key: 'hc_qa', title: 'Stage 2 · Quality, Research & Health Administration', skills: ['quality & safety', 'statistics', 'communication', 'project management'], reasonTemplate: 'Strengthens clinical quality, compliance, and healthcare operations management.', requires: ['hc_core'] },
    ],
  },
  {
    title: 'Agriculture & Food Systems Specialist',
    aliases: ['agriculture', 'agronomy', 'food safety', 'fisheries', 'forestry', 'agribusiness', 'agricultural'],
    criticalSkills: ['agriculture & food safety', 'environmental science', 'supply chain management'],
    recommendedSkills: ['quality & safety', 'project management', 'data analysis'],
    stages: [
      { key: 'ag_core', title: 'Stage 1 · Agronomy, Food Safety & Resource Management', skills: ['agriculture & food safety', 'environmental science'], reasonTemplate: 'Establishes sustainable crop, fisheries, food safety, and climate practices.' },
      { key: 'ag_ops', title: 'Stage 2 · Agribusiness, Quality & Supply Chain', skills: ['supply chain management', 'quality & safety', 'project management'], reasonTemplate: 'Connects primary production with quality standards and supply chain logistics.', requires: ['ag_core'] },
    ],
  },
  {
    title: 'Design, Education & Legal Specialist',
    aliases: ['ui/ux', 'design', 'graphic', 'teacher', 'educator', 'pedagogy', 'law', 'legal', 'compliance', 'hospitality', 'vocational'],
    criticalSkills: ['ui/ux design', 'education & pedagogy', 'law & compliance', 'communication', 'quality & safety'],
    recommendedSkills: ['project management', 'digital marketing', 'data visualization'],
    stages: [
      { key: 'gen_core', title: 'Stage 1 · Domain Principles & Professional Communication', skills: ['ui/ux design', 'education & pedagogy', 'law & compliance', 'communication'], reasonTemplate: 'Establishes core domain practice and communication.' },
      { key: 'gen_app', title: 'Stage 2 · Applied Practice, Quality & Credentials', skills: ['quality & safety', 'project management', 'digital marketing'], reasonTemplate: 'Applies domain skills to real workflows and professional credentials.', requires: ['gen_core'] },
    ],
  },
];

const FOUNDATION_SKILLS = new Set([
  'python', 'git', 'bash', 'linux', 'html', 'css', 'sql', 'statistics', 'computer networks',
  'javascript', 'excel', 'communication', 'data', 'engineering',
]);

const ADVANCED_TOPIC_REQUIRES: Record<string, string[]> = {
  'machine learning': ['python', 'statistics'],
  'deep learning': ['python', 'machine learning'],
  llm: ['python', 'machine learning'],
  'ai agents': ['python', 'llm'],
  kubernetes: ['docker', 'bash'],
  docker: ['bash'],
  'cloud computing': ['computer networks'],
  azure: ['cloud computing'],
  aws: ['cloud computing'],
  react: ['javascript', 'html'],
  'next.js': ['react', 'javascript'],
  typescript: ['javascript'],
  cybersecurity: ['computer networks'],
};

const INSTITUTIONAL_TIER_PROVIDERS = new Set([
  'NPTEL', 'SWAYAM', 'AICTE (via SWAYAM)', 'MIT OpenCourseWare', 'University of Helsinki',
  'Microsoft', 'Microsoft Learn', 'IBM SkillsBuild', 'IBM Cognitive Class', 'Google Skillshop',
  'web.dev (Google)', 'Hugging Face', 'Python Software Foundation', 'The Linux Foundation',
  'Saylor Academy', 'Software Carpentry', 'Programming Historian',
  'Amazon Web Services (AWS)', 'CompTIA', 'FAO elearning Academy',
]);

export function normalizeSkillKey(raw: string): string {
  const lower = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return SKILL_ALIASES[lower] ?? lower;
}

function matchBlueprint(roleTitle: string | null): RoleBlueprint | null {
  if (!roleTitle) return null;
  const norm = roleTitle.trim().toLowerCase();
  for (const bp of ROLE_BLUEPRINTS) {
    if (norm === bp.title.toLowerCase() || bp.aliases.some((a) => norm.includes(a))) return bp;
  }
  return null;
}

function normalizeFacetMatchSet(rawTexts: string[], vocab: string[]): Set<string> {
  const found = new Set<string>();
  const joined = rawTexts.join(' ').toLowerCase();
  const tokSet = new Set(tokens(joined));
  for (const [alias, canonical] of Object.entries(SKILL_ALIASES)) {
    if (!alias.includes(' ') && tokSet.has(alias)) found.add(canonical);
    else if (alias.includes(' ') && joined.includes(alias)) found.add(canonical);
  }
  const padded = ' ' + tokens(joined).join(' ') + ' ';
  for (const term of vocab) {
    if (padded.includes(' ' + term + ' ')) found.add(normalizeSkillKey(term));
  }
  return found;
}

// ============================================================================
// CACHE & INVALIDATION (OWNER-SCOPED + DB-FINGERPRINTED)
// ============================================================================

interface CachedCareerPlan {
  fingerprint: string;
  builtAtMs: number;
  plan: CareerLearningPlan;
}

const careerPlanCache = new Map<string, CachedCareerPlan>();
const CAREER_PLAN_CACHE_TTL_MS = 45_000;

export function invalidateCareerPlanCache(userId?: string): void {
  if (!userId) {
    careerPlanCache.clear();
    return;
  }
  for (const key of careerPlanCache.keys()) {
    if (key.startsWith(userId + '|')) careerPlanCache.delete(key);
  }
}
registerUserPlanInvalidator(invalidateCareerPlanCache);

async function computeUserProfileFingerprint(db: DatabaseClient, userId: string): Promise<string> {
  const safeMax = async (sql: string) => {
    try {
      const row = (await db.prepare(sql).get(userId)) as { v?: string | number | null } | undefined;
      return String(row?.v ?? '');
    } catch {
      return '';
    }
  };
  const [tr, cr, res, ana, gol, jobs, ass, sp, sk, gp] = await Promise.all([
    safeMax("SELECT COALESCE(MAX(updated_at),'') || ':' || COUNT(*) AS v FROM user_learning_tracking WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(attested_at),'') || ':' || COUNT(*) AS v FROM user_external_credentials WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(created_at),'') || ':' || COUNT(*) AS v FROM resumes WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(analyzed_at),'') || ':' || COUNT(*) AS v FROM resume_analyses WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(updated_at),'') || ':' || COALESCE(MAX(target_role),'') AS v FROM user_career_goals WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(created_at),'') || ':' || COUNT(*) AS v FROM job_applications WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(created_at),'') || ':' || COUNT(*) AS v FROM assessments WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(updated_at),'') || ':' || COALESCE(MAX(target_role),'') AS v FROM student_profiles WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(updated_at),'') || ':' || COUNT(*) AS v FROM user_skills WHERE user_id=?"),
    safeMax("SELECT COALESCE(MAX(updated_at),'') || ':' || COUNT(*) AS v FROM guided_projects WHERE user_id=?"),
  ]);
  const dbPart = db.isPostgres
    ? 'pg:' + (process.env.POSTGRES_URL || '')
    : 'sq:' + (process.env.PLAYWRIGHT_TEST_DB_PATH || process.env.SQLITE_PATH || 'default');
  return [dbPart, tr, cr, res, ana, gol, jobs, ass, sp, sk, gp].join('|');
}

// ============================================================================
// STAGE 1 & STAGE 2: USER PROFILE & TARGET JOB ANALYSIS
// ============================================================================

async function fetchRawAssessments(db: DatabaseClient, userId: string) {
  try {
    return (await db
      .prepare('SELECT skill, score, total_questions, passed, created_at FROM assessments WHERE user_id=? ORDER BY created_at DESC LIMIT 25')
      .all(userId)) as { skill: string; score: number; total_questions: number; passed: number | boolean; created_at: string }[];
  } catch {
    return [];
  }
}

function determineExperienceTier(ctx: UnifiedStudentContext): 'fresher' | 'early_career' | 'experienced' {
  const lvl = (ctx.careerGoal.experienceLevel || '').toLowerCase();
  if (/senior|lead|staff|principal|manager|experienced|mid-?senior/i.test(lvl)) return 'experienced';
  const nonInternCount = ctx.experience.items.filter(
    (e) => !/intern|trainee|apprentice|student/i.test(`${e.position} ${e.description ?? ''}`)
  ).length;
  if (nonInternCount >= 2 || /3\+|4\+|5\+|mid[- ]level/i.test(lvl)) return 'experienced';
  if (nonInternCount === 1 || /junior|associate|1-2|early/i.test(lvl)) return 'early_career';
  return 'fresher';
}

function analyzeSingleJob(
  job: UnifiedStudentContext['savedJobs']['jobs'][number],
  vocab: string[],
  knownCanonical: Set<string>
): JobRequirementAnalysis {
  const title = job.jobTitle || 'Target Role';
  const snippet = job.descriptionSnippet || '';
  const sentences = `${title}. ${snippet}`.split(/[\n.;•]+/).map((s) => s.trim()).filter(Boolean);

  const reqSet = new Set<string>();
  const prefSet = new Set<string>();
  const techSet = new Set<string>();
  const toolSet = new Set<string>();

  const titleMatches = normalizeFacetMatchSet([title], vocab);
  for (const t of titleMatches) reqSet.add(t);

  for (const clause of sentences) {
    const matches = normalizeFacetMatchSet([clause], vocab);
    const isPref = /\b(preferred|nice to have|bonus|plus|desirable|good to have|familiarity)\b/i.test(clause);
    const isReq = /\b(required|must|essential|mandatory|minimum|core|strong|proficient|looking for|responsibilities)\b/i.test(clause);
    for (const m of matches) {
      if (isPref && !isReq) prefSet.add(m);
      else reqSet.add(m);
      if (TOOL_KEYS.has(m)) toolSet.add(m);
      else techSet.add(m);
    }
  }
  for (const r of reqSet) prefSet.delete(r);

  const expMatch =
    /\b(\d+\s*[-–+]\s*\d*\s*years?(?:\s+of\s+experience)?|\d+\+\s*years?|entry[- ]level|fresher|graduate|intern(?:ship)?|senior|mid[- ]level)\b/i.exec(
      `${title} ${snippet}`
    );

  const certPatterns: [string, RegExp][] = [
    ['AWS Certification', /\baws\s+certified|aws\s+certification/i],
    ['Microsoft Azure Certification', /\bazure\s+(?:fundamentals|administrator|developer|architect|certification)|az-\d{3}/i],
    ['Google Cloud Certification', /\bgoogle\s+cloud\s+certified|gcp\s+certification/i],
    ['Certified Kubernetes Administrator (CKA)', /\bcka\b|certified\s+kubernetes/i],
    ['NPTEL / SWAYAM Certification', /\bnptel|swayam/i],
    ['PMP / CAPM', /\bpmp\b|\bcapm\b/i],
    ['CFA / Financial Credential', /\bcfa\b/i],
    ['SHRM Certification', /\bshrm/i],
  ];
  const certs = certPatterns.filter(([, rx]) => rx.test(`${title} ${snippet}`)).map(([label]) => label);
  if (!certs.length && /\bcertificat(?:e|ion)\b/i.test(snippet)) certs.push('Role-relevant certification mentioned');

  const eduPatterns: [string, RegExp][] = [
    ["Bachelor's degree (B.Tech / B.E. / B.S.)", /\b(?:b\.?tech|b\.?e\.|bachelor(?:'s)?|undergraduate\s+degree)\b/i],
    ["Master's degree (M.Tech / M.S. / MCA)", /\b(?:m\.?tech|m\.?s\.|mca|master(?:'s)?)\b/i],
    ['Computer Science / IT background', /\bcomputer\s+science|information\s+technology|software\s+engineering/i],
    ['Engineering discipline', /\bengineering\s+(?:degree|graduate|background)/i],
    ['Mathematics / Statistics / Finance', /\bmathematics|statistics|quantitative|finance\s+degree/i],
  ];
  const eduReqs = eduPatterns.filter(([, rx]) => rx.test(snippet)).map(([label]) => label);

  const allReqs = [...new Set([...reqSet, ...prefSet])];
  const coveredRequirements = allReqs.filter((s) => knownCanonical.has(s));
  const missingRequirements = allReqs.filter((s) => !knownCanonical.has(s));

  return {
    jobId: job.id,
    jobTitle: title,
    company: job.company,
    status: job.status ?? null,
    requiredSkills: [...reqSet],
    preferredSkills: [...prefSet],
    technologies: [...techSet],
    tools: [...toolSet],
    experienceExpectation: expMatch ? expMatch[1].trim() : 'Not specified in job summary',
    certificationsMentioned: certs,
    educationalRequirements: eduReqs,
    coveredRequirements,
    missingRequirements,
  };
}

// ============================================================================
// STAGE 3: COURSE SCORING & SECTION 6 EXPLANATIONS
// ============================================================================

function formatAccessAndCert(entry: VerifiedCatalogEntry) {
  const best = entry.offers[0];
  if (!best) {
    return {
      learningAccess: 'Learning access not verified',
      certificateAvailability: 'Certificate availability not verified',
      certificateConditions: entry.details.certificateConditions ?? null,
      isFreeAccess: false,
      isFreeCert: false,
      isIndustryCred: entry.kind === 'certification' || entry.kind === 'exam',
    };
  }
  const learningAccess =
    best.access === 'free'
      ? 'Free to learn'
      : best.access === 'audit'
        ? 'Free audit'
        : best.access === 'paid'
          ? 'Paid learning'
          : 'Learning access not verified';
  const clsMap: Record<string, string> = {
    free_with_free_certificate: OFFER_CLASSIFICATION_LABELS.free_with_free_certificate,
    free_with_paid_certificate: OFFER_CLASSIFICATION_LABELS.free_with_paid_certificate,
    audit_with_paid_certificate: OFFER_CLASSIFICATION_LABELS.audit_with_paid_certificate,
    paid_including_certificate: OFFER_CLASSIFICATION_LABELS.paid_including_certificate,
    paid_with_separate_certificate: OFFER_CLASSIFICATION_LABELS.paid_with_separate_certificate,
    free_material: OFFER_CLASSIFICATION_LABELS.free_material,
    paid_exam: OFFER_CLASSIFICATION_LABELS.paid_exam,
    unknown:
      best.terms?.issuer && ['certificate', 'exam'].includes(best.credential)
        ? `External ${best.credential} (fee not verified)`
        : 'Certificate availability not verified',
  };
  return {
    learningAccess,
    certificateAvailability: clsMap[best.classification] ?? 'Certificate availability not verified',
    certificateConditions: entry.details.certificateConditions ?? best.priceText ?? null,
    isFreeAccess: best.access === 'free' || best.access === 'audit',
    isFreeCert: best.classification === 'free_with_free_certificate',
    isIndustryCred:
      ['certification', 'exam'].includes(entry.kind) ||
      ['free_with_free_certificate', 'free_with_paid_certificate', 'paid_exam', 'paid_including_certificate', 'paid_with_separate_certificate'].includes(
        best.classification
      ),
  };
}

function difficultyRankOf(level?: string): number {
  const l = (level || '').toLowerCase();
  if (l === 'beginner') return 1;
  if (l === 'intermediate') return 2;
  if (l === 'advanced') return 3;
  return 2; // Neutral midpoint for unspecified offerings
}

function checkPrerequisites(
  entry: VerifiedCatalogEntry,
  evidencedSkills: Set<string>,
  vocab: string[]
): { met: boolean; note: string } {
  const raw = entry.details.prerequisites;
  if (!raw) {
    const inferredReq = new Set<string>();
    for (const sk of entry.skills) {
      for (const req of ADVANCED_TOPIC_REQUIRES[sk] ?? []) inferredReq.add(req);
    }
    const missing = [...inferredReq].filter((r) => !evidencedSkills.has(r));
    if (missing.length && entry.details.level === 'Advanced') {
      return { met: false, note: `Recommended prior foundation: ${missing.join(', ')}` };
    }
    return { met: true, note: 'No explicit prerequisites listed by provider.' };
  }
  const reqSkills = [...normalizeFacetMatchSet([raw], vocab)];
  const unmet = reqSkills.filter((r) => !evidencedSkills.has(r));
  if (!unmet.length) return { met: true, note: `Prerequisites met (${raw})` };
  return { met: false, note: `Provider prerequisites: ${raw} (review ${unmet.join(', ')} first)` };
}

function hasPracticalValue(entry: VerifiedCatalogEntry): boolean {
  if (entry.activities.some((a) => ['hands-on', 'project', 'lab'].includes(a))) return true;
  return /\b(project|hands-on|practical|lab|curriculum|full stack|build)\b/i.test(
    `${entry.title} ${entry.details.format ?? ''} ${entry.details.summary ?? ''}`
  );
}

// ============================================================================
// MAIN ORCHESTRATOR: GENERATE CAREER LEARNING PLAN
// ============================================================================

export async function generateCareerLearningPlan(
  user: string,
  options: { market?: string; includeCompleted?: boolean; bypassCache?: boolean } = {}
): Promise<CareerLearningPlan> {
  const t0 = performance.now();
  const db = getDb();
  const now = new Date().toISOString();
  const market = (options.market || 'GLOBAL').toUpperCase();
  if (!/^(GLOBAL|[A-Z]{2})$/.test(market)) throw new LearningError('Invalid market.');
  const includeCompleted = Boolean(options.includeCompleted);

  const [catalog, userFp] = await Promise.all([
    getVerifiedCatalogSnapshot(db, market, now),
    computeUserProfileFingerprint(db, user),
  ]);
  const planKey = `${user}|${market}|${includeCompleted ? '1' : '0'}|${now.slice(0, 10)}|${catalog.providers.length}:${catalog.entries.length}:${userFp}`;

  const cachedPlan = !options.bypassCache ? careerPlanCache.get(planKey) : undefined;
  if (cachedPlan && Date.now() - cachedPlan.builtAtMs < CAREER_PLAN_CACHE_TTL_MS) {
    return {
      ...cachedPlan.plan,
      performance: {
        ...cachedPlan.plan.performance,
        totalMs: Math.round((performance.now() - t0) * 100) / 100,
        catalogCacheHit: true,
        planCacheHit: true,
      },
    };
  }

  const [ctx, rawAssessments, library] = await Promise.all([
    buildUnifiedStudentContext(user),
    fetchRawAssessments(db, user),
    personalLibrary(db, user),
  ]);

  const targetRole = ctx.careerGoal.goalSet ? ctx.careerGoal.targetRole : null;
  const experienceTier = determineExperienceTier(ctx);
  const userDisciplineSignals = inferUserDisciplineSignals({
    discipline: ctx.studentProfile?.preferences?.discipline,
    degree: ctx.academic?.degree,
    fieldOfStudy: ctx.academic?.fieldOfStudy,
    professionOrIndustry: ctx.studentProfile?.preferences?.professionOrIndustry || ctx.careerGoal.targetIndustry,
    targetRole,
    careerInterests: ctx.careerInterests.primaryInterests,
    skillsToDevelop: ctx.studentProfile?.preferences?.skillsToDevelop,
    coursework: ctx.academic?.coursework,
  });
  const blueprint =
    matchBlueprint(targetRole) ||
    (userDisciplineSignals.subjectIds.length
      ? matchBlueprint(userDisciplineSignals.subjectIds[0].replaceAll('-', ' '))
      : userDisciplineSignals.disciplineIds.length
        ? matchBlueprint(userDisciplineSignals.disciplineIds[0].replaceAll('_', ' '))
        : null);
  const vocab = catalog.vocab;

  // --- 1. Build Evidenced User Skill Map (Explicit / Assessed / Inferred) ---
  const skillInventoryMap = new Map<string, ProfileSkillRecord>();
  const recordSkill = (rec: ProfileSkillRecord) => {
    const existing = skillInventoryMap.get(rec.canonicalKey);
    const rank = { assessed: 4, explicit: 3, inferred: 2, not_found: 1 };
    if (!existing || rank[rec.status] > rank[existing.status]) {
      skillInventoryMap.set(rec.canonicalKey, rec);
    }
  };

  for (const s of ctx.skills.confirmed) {
    recordSkill({
      skill: s.name,
      canonicalKey: normalizeSkillKey(s.name),
      status: 'explicit',
      provenance: s.source ? `Confirmed skill (${s.source})` : 'Explicitly confirmed profile skill',
      priority: 'profile',
    });
  }
  for (const s of ctx.skills.claimed) {
    recordSkill({
      skill: s.name,
      canonicalKey: normalizeSkillKey(s.name),
      status: 'explicit',
      provenance: 'Listed in skills profile',
      priority: 'profile',
    });
  }
  for (const s of ctx.skills.inferred) {
    const status: SkillEvidenceStatus = s.source === 'skills_section' ? 'explicit' : 'inferred';
    const provenance =
      s.source === 'skills_section'
        ? 'Listed in résumé Skills section'
        : s.source === 'resume_experience'
          ? 'Inferred from work experience'
          : s.source === 'guided_project'
            ? 'Inferred from guided project tech stack'
            : 'Inferred from documented project tech stack';
    recordSkill({ skill: s.name, canonicalKey: normalizeSkillKey(s.name), status, provenance, priority: 'profile' });
  }
  if (ctx.academic?.fieldOfStudy || ctx.academic?.coursework?.length) {
    for (const matched of normalizeFacetMatchSet(
      [ctx.academic.fieldOfStudy ?? '', ...(ctx.academic.coursework ?? [])],
      vocab
    )) {
      recordSkill({
        skill: matched,
        canonicalKey: matched,
        status: 'inferred',
        provenance: `Inferred from academic background (${ctx.academic.fieldOfStudy || ctx.academic.degree})`,
        priority: 'profile',
      });
    }
  }
  if (ctx.experience.items.length || ctx.experience.primaryRole) {
    const expTexts = [
      ctx.experience.primaryRole ?? '',
      ...ctx.experience.items.flatMap((e) => [e.position ?? '', e.description ?? '', ...(e.bullets ?? [])]),
    ];
    for (const matched of normalizeFacetMatchSet(expTexts, vocab)) {
      recordSkill({
        skill: matched,
        canonicalKey: matched,
        status: 'inferred',
        provenance: 'Inferred from work experience descriptions',
        priority: 'profile',
      });
    }
  }
  for (const v of ctx.skills.verified) {
    recordSkill({
      skill: v.name,
      canonicalKey: normalizeSkillKey(v.name),
      status: 'assessed',
      provenance: `Passed assessment (${v.score}%)`,
      priority: 'profile',
      scorePercent: v.score,
      assessmentPassed: true,
    });
  }
  for (const a of rawAssessments) {
    const pct = a.total_questions > 0 ? Math.round((Number(a.score) / Number(a.total_questions)) * 100) : Number(a.score);
    const passed = Boolean(Number(a.passed) === 1 || a.passed === true);
    const key = normalizeSkillKey(a.skill);
    const existing = skillInventoryMap.get(key);
    if (!existing || existing.status !== 'assessed') {
      recordSkill({
        skill: a.skill,
        canonicalKey: key,
        status: 'assessed',
        provenance: passed ? `Assessed & passed (${pct}%)` : `Assessment attempted (${pct}% — strengthen skill)`,
        priority: passed ? 'profile' : 'critical',
        scorePercent: pct,
        assessmentPassed: passed,
      });
    }
  }

  // Known skills with verified competency (exclude unpassed assessments so unpassed skills stay recommended for learning!)
  const knownCanonical = new Set<string>();
  for (const [k, v] of skillInventoryMap) {
    if (v.status === 'explicit' || v.status === 'inferred' || (v.status === 'assessed' && v.assessmentPassed !== false)) {
      knownCanonical.add(k);
    }
  }

  // --- 2. Target Job Skill Analysis ---
  const jobAnalyses = ctx.savedJobs.jobs.map((j) => analyzeSingleJob(j, vocab, knownCanonical));
  const weightedNeeds = new Map<string, { label: string; weight: number; priority: ProfileSkillRecord['priority']; sources: Set<string> }>();
  const addNeed = (rawSkill: string, weight: number, priority: ProfileSkillRecord['priority'], sourceLabel: string) => {
    const key = normalizeSkillKey(rawSkill);
    if (knownCanonical.has(key)) return;
    const prev = weightedNeeds.get(key);
    if (!prev) {
      weightedNeeds.set(key, { label: rawSkill, weight, priority, sources: new Set([sourceLabel]) });
    } else {
      prev.weight += weight;
      prev.sources.add(sourceLabel);
      if (weight >= 2.5) prev.priority = priority;
    }
  };

  for (const ja of jobAnalyses) {
    for (const r of ja.requiredSkills) addNeed(r, 3.0, 'job_required', `Required for ${ja.jobTitle}`);
    for (const p of ja.preferredSkills) addNeed(p, 1.4, 'job_preferred', `Preferred for ${ja.jobTitle}`);
    for (const t of [...ja.technologies, ...ja.tools]) {
      if (!ja.requiredSkills.includes(t) && !ja.preferredSkills.includes(t)) {
        addNeed(t, 1.5, 'job_preferred', `Tool/tech for ${ja.jobTitle}`);
      }
    }
  }

  if (blueprint) {
    for (const c of blueprint.criticalSkills) addNeed(c, 2.8, 'critical', `${blueprint.title} core competency`);
    for (const r of blueprint.recommendedSkills) addNeed(r, 1.4, 'recommended', `${blueprint.title} recommended tool`);
  }
  for (const mc of ctx.skills.missingCritical) {
    addNeed(mc, 2.5, 'critical', targetRole ? `${targetRole} core requirement` : 'Target role core skill');
  }
  for (const mr of ctx.skills.missingRecommended) {
    addNeed(mr, 1.3, 'recommended', targetRole ? `${targetRole} recommended skill` : 'Recommended skill');
  }
  for (const kw of ctx.resume.missingKeywords) {
    const kNorm = normalizeSkillKey(kw);
    if (vocab.includes(kNorm) || blueprint?.criticalSkills.includes(kNorm)) {
      addNeed(kw, 2.2, 'ats_gap', 'Missing ATS résumé keyword');
    }
  }
  for (const a of rawAssessments) {
    const passed = Boolean(Number(a.passed) === 1 || a.passed === true);
    if (!passed) addNeed(a.skill, 2.2, 'critical', 'Reinforce prior assessment topic');
  }
  for (const sk of ctx.studentProfile?.preferences?.skillsToDevelop ?? []) {
    addNeed(sk, 2.6, 'critical', 'Requested skill to develop');
  }
  if (!weightedNeeds.size && !knownCanonical.size) {
    const discFallbacks: Record<string, string[]> = {
      engineering: ['thermodynamics', 'circuit analysis', 'structural analysis', 'cad modeling'],
      business: ['finance', 'accounting', 'project management', 'marketing'],
      science: ['statistics', 'mathematics', 'physics & chemistry', 'data science'],
      healthcare: ['healthcare & public health', 'biotechnology', 'quality & safety', 'statistics'],
      arts_humanities: ['communication', 'history', 'economics', 'writing'],
      design: ['ui/ux design', 'communication', 'digital marketing'],
      education: ['education & pedagogy', 'communication', 'research methodology'],
      law_compliance: ['law & compliance', 'communication', 'accounting'],
      agriculture: ['agriculture & food safety', 'environmental science', 'supply chain management'],
      hospitality: ['communication', 'marketing', 'project management'],
      vocational: ['quality & safety', 'cad modeling', 'manufacturing processes', 'circuit analysis'],
      professional_skills: ['communication', 'project management', 'excel'],
    };
    const primaryDisc = userDisciplineSignals.disciplineIds[0];
    const fallbacks = primaryDisc && discFallbacks[primaryDisc]
      ? discFallbacks[primaryDisc]
      : ['communication', 'project management', 'finance', 'healthcare & public health', 'data analysis', 'python'];
    for (const fallback of fallbacks) {
      addNeed(fallback, 1.5, 'recommended', primaryDisc ? `${primaryDisc.replaceAll('_', ' ')} foundation` : 'Multi-discipline foundation');
    }
  }

  for (const [k, need] of weightedNeeds) {
    if (!skillInventoryMap.has(k)) {
      skillInventoryMap.set(k, {
        skill: need.label,
        canonicalKey: k,
        status: 'not_found',
        provenance: `Not found in uploaded profile (${[...need.sources][0]})`,
        priority: need.priority,
      });
    }
  }

  // --- 3. Learning Tracker Awareness ---
  const trackingMap = new Map(library.tracking.map((t) => [t.item_id, t]));
  const completedIds = new Set(library.tracking.filter((t) => t.status === 'completed').map((t) => t.item_id));
  const inProgressIds = new Set(library.tracking.filter((t) => t.status === 'in_progress').map((t) => t.item_id));

  // --- 4. Score & Explain Catalog Offerings ---
  const roleTokens = targetRole ? new Set(tokens(targetRole)) : new Set<string>();
  const jobCertTexts = jobAnalyses.flatMap((j) => j.certificationsMentioned).join(' ').toLowerCase();

  const scoreCourse = (entry: VerifiedCatalogEntry): RecommendedCourse => {
    const track = trackingMap.get(entry.id);
    const trackingStatus: RecommendedCourse['trackingStatus'] =
      track?.status === 'completed' ? 'completed' : track?.status === 'in_progress' ? 'in_progress' : 'recommended';

    const entryCanonSkills = entry.skills.map(normalizeSkillKey);
    const coveredMissingSkills: string[] = [];
    const coveredProfileSkills: string[] = [];
    let gapScore = 0;

    for (const sk of entryCanonSkills) {
      const need = weightedNeeds.get(sk);
      if (need) {
        coveredMissingSkills.push(sk);
        gapScore += need.weight;
      } else if (knownCanonical.has(sk)) {
        coveredProfileSkills.push(sk);
      }
    }

    const supportedJobs: string[] = [];
    const jobReqMatches: string[] = [];
    let jobScore = 0;
    for (const ja of jobAnalyses) {
      const reqHits = ja.requiredSkills.filter((r) => entryCanonSkills.includes(r));
      const prefHits = ja.preferredSkills.filter((p) => entryCanonSkills.includes(p));
      const certHit = Boolean(ja.certificationsMentioned.length && entry.kind === 'certification' &&
        (jobCertTexts.includes(entry.provider.toLowerCase()) || entryCanonSkills.some((s) => jobCertTexts.includes(s))));
      if (reqHits.length || prefHits.length || certHit) {
        supportedJobs.push(ja.jobTitle);
        for (const h of [...reqHits, ...prefHits]) {
          if (!jobReqMatches.includes(h)) jobReqMatches.push(h);
        }
        jobScore += reqHits.length * 3.0 + prefHits.length * 1.4 + (certHit ? 2.5 : 0);
      }
    }

    let roleMatchScore = 0;
    if (blueprint) {
      if (entry.roles.some((r) => r === blueprint.title.toLowerCase() || blueprint.aliases.some((a) => r.includes(a)))) {
        roleMatchScore += 2.2;
      }
    } else if (roleTokens.size && entry.roles.some((r) => [...roleTokens].some((t) => r.includes(t)))) {
      roleMatchScore += 2.0;
    }

    let disciplineScore = 0;
    const subjHit = userDisciplineSignals.subjectIds.some((s) => entry.subjectIds.includes(s));
    const discHit = userDisciplineSignals.disciplineIds.some((d) => entry.disciplineIds.includes(d));
    if (subjHit) disciplineScore += 4.2;
    else if (discHit) disciplineScore += 2.6;
    else if (
      userDisciplineSignals.disciplineIds.length > 0 &&
      !userDisciplineSignals.isExplicitlyTechnicalIt &&
      !coveredMissingSkills.length &&
      !jobScore &&
      entry.primaryDisciplineId === 'engineering' &&
      ['computer-science', 'information-technology'].includes(entry.primarySubjectId || '')
    ) {
      disciplineScore -= 4.0;
    }

    const diffRank = difficultyRankOf(entry.details.level);
    let levelFit = 0;
    if (experienceTier === 'fresher') {
      levelFit = entry.details.level === 'Beginner' ? 1.5 : entry.details.level === 'Intermediate' ? 0.6 : entry.details.level === 'Advanced' ? -0.8 : 0.4;
    } else if (experienceTier === 'early_career') {
      levelFit = entry.details.level === 'Intermediate' ? 1.4 : entry.details.level === 'Beginner' ? 0.9 : 0.6;
    } else {
      levelFit = entry.details.level === 'Advanced' ? 1.5 : entry.details.level === 'Intermediate' ? 1.2 : 0.3;
    }

    const prereq = checkPrerequisites(entry, knownCanonical, vocab);
    const prereqScore = prereq.met ? 0.8 : -1.5;

    const { learningAccess, certificateAvailability, certificateConditions, isFreeAccess, isFreeCert } = formatAccessAndCert(entry);
    const practical = hasPracticalValue(entry);
    const costScore = isFreeCert ? 1.8 : isFreeAccess ? 1.1 : 0;
    const credibilityScore = INSTITUTIONAL_TIER_PROVIDERS.has(entry.provider) ? 0.6 : 0;

    // Prioritize skill, discipline & job relevance first; cost, practical value, level fit, credibility act as grounded tie-breakers
    const rawTotal =
      gapScore * 2.0 +
      jobScore * 1.5 +
      roleMatchScore +
      disciplineScore +
      (coveredMissingSkills.length || jobScore || disciplineScore > 0 ? levelFit + prereqScore + (practical ? 0.9 : 0) + costScore + credibilityScore : 0);

    const relevanceScore = Math.round(rawTotal * 100) / 100;

    // Grounded Section 6 Explanation
    const reasons: string[] = [];
    if (coveredMissingSkills.length) {
      reasons.push(`Addresses missing skill${coveredMissingSkills.length > 1 ? 's' : ''}: ${coveredMissingSkills.slice(0, 4).join(', ')}`);
    }
    if (supportedJobs.length) {
      reasons.push(`supports target job requirement${jobReqMatches.length > 1 ? 's' : ''} (${jobReqMatches.slice(0, 3).join(', ') || supportedJobs[0]})`);
    }
    if ((subjHit || discHit) && !reasons.length) {
      reasons.push(`matches your ${entry.primarySubjectLabel || entry.primaryDisciplineLabel} background`);
    }
    if (!reasons.length && roleMatchScore > 0 && targetRole) {
      reasons.push(`aligned with your ${targetRole} career target`);
    }
    if (!reasons.length && trackingStatus === 'completed') {
      reasons.push('previously completed (revision / follow-up option)');
    }
    if (!reasons.length) {
      reasons.push(`relevant ${entry.details.level || 'general'} learning from ${entry.provider}`);
    }

    const explanation: CourseExplanation = {
      whyRecommended: reasons.join(' · ') + '.',
      missingSkillsAddressed: coveredMissingSkills,
      jobRequirementsSupported: jobReqMatches.length ? jobReqMatches : supportedJobs,
      whatYouWillLearn: entry.details.summary || (entry.skills.length ? `Covers ${entry.skills.slice(0, 5).join(', ')}.` : entry.title),
      estimatedDuration: entry.details.duration || (entry.duration ? `${entry.duration} hours` : 'Duration not verified'),
      learningAccess,
      certificateAvailability,
      certificateConditions,
      prerequisiteNote: prereq.note,
      prerequisiteMet: prereq.met,
      providerName: entry.provider,
      providerUrl: entry.url,
    };

    return {
      ...entry,
      coveredMissingSkills,
      coveredProfileSkills,
      supportedJobs,
      relevanceScore,
      trackingStatus,
      saved: Boolean(track?.saved),
      difficultyRank: diffRank,
      explanation,
    };
  };

  const scoredAll = catalog.entries.map(scoreCourse);
  const eligible = scoredAll.filter((c) => (includeCompleted || !completedIds.has(c.id)) && !inProgressIds.has(c.id));
  const byRelevance = [...eligible].sort(
    (a, b) => b.relevanceScore - a.relevanceScore || (b.explanation.prerequisiteMet ? 1 : 0) - (a.explanation.prerequisiteMet ? 1 : 0) || a.id.localeCompare(b.id)
  );

  // Relevant subset must match missing skills, target jobs, target role, or career domain (when profile empty, show starter offerings)
  const relevantPool = byRelevance.filter(
    (c) => c.coveredMissingSkills.length > 0 || c.supportedJobs.length > 0 || c.relevanceScore > 1.5
  );
  const effectivePool = relevantPool.length ? relevantPool : byRelevance.slice(0, 24);

  // --- 5. Sequential Learning Roadmap (Prerequisite-Aware) ---
  const roadmapStages = blueprint?.stages ?? [
    { key: 'foundations', title: 'Stage 1 · Core Foundations & Prerequisites', skills: ['communication', 'statistics', 'excel', 'mathematics', 'finance', 'python', 'sql'], reasonTemplate: 'Builds essential foundational skills before specialized topics.' },
    { key: 'core_practice', title: 'Stage 2 · Applied Domain Skills', skills: [...weightedNeeds.keys()].filter((k) => !FOUNDATION_SKILLS.has(k)), reasonTemplate: 'Directly addresses key skill gaps for your profile and goals.', requires: ['foundations'] },
    { key: 'cert_capstone', title: 'Stage 3 · Practical Projects & Verified Credentials', skills: ['project management', 'quality & safety', 'data analysis', 'cloud computing', 'machine learning'], reasonTemplate: 'Applies learned concepts in practical projects or credential pathways.', requires: ['core_practice'] },
  ];

  const roadmapSteps: RoadmapStep[] = [];
  const usedRoadmapIds = new Set<string>();
  const coveredInEarlierStages = new Set<string>(knownCanonical);
  const skippedStages: string[] = [];

  for (let sIdx = 0; sIdx < roadmapStages.length; sIdx++) {
    const stage = roadmapStages[sIdx];
    const isCapstoneStage = sIdx === roadmapStages.length - 1 && roadmapStages.length > 2;
    const stageSkillSet = new Set(stage.skills.map(normalizeSkillKey));

    // Skip foundational stages when all of their focus skills are already evidenced by profile (unless capstone or revision)
    const hasMissingInStage = [...stageSkillSet].some((sk) => !knownCanonical.has(sk));
    if (!isCapstoneStage && !includeCompleted && knownCanonical.size > 0 && !hasMissingInStage) {
      skippedStages.push(stage.title);
      continue;
    }

    const candidates = eligible
      .filter((c) => !usedRoadmapIds.has(c.id) && c.skills.some((s) => stageSkillSet.has(normalizeSkillKey(s))))
      .sort((a, b) => {
        const titleScore = (item: RecommendedCourse) => {
          const tLower = item.title.toLowerCase();
          let score = 0;
          for (const sk of stageSkillSet) {
            if (tLower.includes(sk)) score += 4;
            else if (sk === 'computer networks' && /\bnetwork/i.test(tLower)) score += 2;
            else if ((sk === 'bash' || sk === 'linux') && /\b(linux|bash|shell|command)/i.test(tLower)) score += 2;
            else if (sk === 'cloud computing' && /\bcloud\b/i.test(tLower)) score += 2;
            else if (sk === 'cybersecurity' && /\b(security|cyber)\b/i.test(tLower)) score += 2;
            else if (sk === 'kubernetes' && /\bkubernetes|cka\b/i.test(tLower)) score += 2;
            else if (sk === 'docker' && /\bdocker|container/i.test(tLower)) score += 2;
          }
          return score;
        };
        const aTitle = titleScore(a);
        const bTitle = titleScore(b);
        if (bTitle !== aTitle) return bTitle - aTitle;
        const aMissing = a.coveredMissingSkills.filter((m) => stageSkillSet.has(m)).length;
        const bMissing = b.coveredMissingSkills.filter((m) => stageSkillSet.has(m)).length;
        if (bMissing !== aMissing) return bMissing - aMissing;
        if (isCapstoneStage) {
          const aCap = Number(hasPracticalValue(a) || a.kind === 'certification' || a.explanation.certificateAvailability.includes('certificate') || a.explanation.certificateAvailability.includes('exam'));
          const bCap = Number(hasPracticalValue(b) || b.kind === 'certification' || b.explanation.certificateAvailability.includes('certificate') || b.explanation.certificateAvailability.includes('exam'));
          if (bCap !== aCap) return bCap - aCap;
        }
        // Within a stage, put prerequisite-met & lower difficulty courses first!
        if (a.explanation.prerequisiteMet !== b.explanation.prerequisiteMet) return a.explanation.prerequisiteMet ? -1 : 1;
        if (a.difficultyRank !== b.difficultyRank) return a.difficultyRank - b.difficultyRank;
        return b.relevanceScore - a.relevanceScore;
      });

    const chosen = candidates[0];
    if (!chosen) continue;

    usedRoadmapIds.add(chosen.id);
    const focus = chosen.skills.filter((s) => stageSkillSet.has(normalizeSkillKey(s))).slice(0, 4);
    const prereqStatus: RoadmapStep['prerequisiteStatus'] = stage.requires?.length
      ? chosen.skills.some((s) => coveredInEarlierStages.has(normalizeSkillKey(s))) || chosen.explanation.prerequisiteMet
        ? 'covered_in_earlier_step'
        : 'recommended_before_next'
      : chosen.explanation.prerequisiteMet
        ? 'met_by_profile'
        : 'none_listed';

    const matchedNeedLabels = chosen.coveredMissingSkills.filter((m) => stageSkillSet.has(m));
    const posReason = `${stage.reasonTemplate}${
      matchedNeedLabels.length
        ? ` Covers your missing skill${matchedNeedLabels.length > 1 ? 's' : ''}: ${matchedNeedLabels.join(', ')}.`
        : focus.length
          ? ` Focuses on ${focus.join(', ')}.`
          : ''
    }`;

    roadmapSteps.push({
      stepNumber: roadmapSteps.length + 1,
      stageKey: stage.key,
      stageTitle: stage.title,
      focusSkills: focus,
      course: chosen,
      positionReason: posReason,
      prerequisiteStatus: prereqStatus,
    });

    for (const sk of chosen.skills) coveredInEarlierStages.add(normalizeSkillKey(sk));
  }

  // --- 6. Build the 10 Personalized Categories (Only Shown When Populated) ---
  const categories: RecommendationCategory[] = [];
  const pushCat = (id: RecommendationCategoryId, title: string, subtitle: string, items: RecommendedCourse[], skillGroups?: SkillNextGroup[]) => {
    if (!items.length && (!skillGroups || !skillGroups.length)) return;
    categories.push({ id, title, subtitle, items: items.slice(0, 8), ...(skillGroups ? { skillGroups } : {}) });
  };

  // 1. Recommended for your career
  pushCat(
    'recommended_career',
    'Recommended for your career',
    targetRole
      ? `Highest multi-factor relevance for your ${targetRole} goal (${experienceTier.replace('_', ' ')} profile).`
      : 'Top skill-building courses matched to your résumé, projects, and saved jobs.',
    effectivePool.slice(0, 8)
  );

  // 2. Skills you should learn next
  const sortedNeeds = [...weightedNeeds.entries()].sort((a, b) => b[1].weight - a[1].weight);
  const skillNextGroups: SkillNextGroup[] = [];
  for (const [key, info] of sortedNeeds.slice(0, 6)) {
    const coursesForSkill = eligible
      .filter((c) => c.skills.some((s) => normalizeSkillKey(s) === key))
      .sort((a, b) => {
        if (a.difficultyRank !== b.difficultyRank && experienceTier === 'fresher') return a.difficultyRank - b.difficultyRank;
        return b.relevanceScore - a.relevanceScore;
      })
      .slice(0, 3);
    if (coursesForSkill.length) {
      skillNextGroups.push({
        skill: info.label,
        canonicalKey: key,
        priority: info.priority,
        reason: [...info.sources].join(' · '),
        courses: coursesForSkill,
      });
    }
  }
  pushCat(
    'skills_next',
    'Skills you should learn next',
    'Prioritized competency gaps mapped directly to verified catalog courses.',
    skillNextGroups.flatMap((g) => g.courses.slice(0, 1)),
    skillNextGroups
  );

  // 3. Courses matching your target jobs
  if (jobAnalyses.length) {
    const jobMatches = effectivePool.filter((c) => c.supportedJobs.length > 0);
    pushCat(
      'target_jobs',
      'Courses matching your target jobs',
      `Targeted to requirements extracted from ${jobAnalyses.length} saved job${jobAnalyses.length > 1 ? 's' : ''}.`,
      jobMatches
    );
  }

  // 4. Free courses for your skill gaps
  pushCat(
    'free_gaps',
    'Free courses for your skill gaps',
    'Verified free-access learning opportunities closing your missing skill areas.',
    effectivePool.filter((c) => c.offers.some((o) => o.access === 'free' || o.access === 'audit') && c.coveredMissingSkills.length > 0)
  );

  // 5. Free external certification opportunities
  pushCat(
    'free_certificates',
    'Free external certification opportunities',
    'Courses with verified free learning access AND a free external certificate/badge.',
    byRelevance.filter((c) => c.offers.some((o) => o.classification === 'free_with_free_certificate'))
  );

  // 6. Industry-relevant certifications
  pushCat(
    'industry_certifications',
    'Industry-relevant certifications',
    'Verified external certifications and proctored exams aligned with your domain (free and paid terms clearly labeled).',
    effectivePool.filter((c) =>
      c.kind === 'certification' ||
      c.kind === 'exam' ||
      c.offers.some((o) => ['free_with_free_certificate', 'free_with_paid_certificate', 'paid_exam', 'paid_including_certificate'].includes(o.classification))
    )
  );

  // 7, 8, 9. Difficulty learning paths
  pushCat(
    'beginner_paths',
    'Beginner learning paths',
    'Introductory courses suitable for building foundational proficiency.',
    effectivePool.filter((c) => c.details.level === 'Beginner')
  );
  pushCat(
    'intermediate_paths',
    'Intermediate learning paths',
    'Structured intermediate-level courses extending core technical capabilities.',
    effectivePool.filter((c) => c.details.level === 'Intermediate')
  );
  pushCat(
    'advanced_paths',
    'Advanced learning paths',
    'Specialized and advanced offerings for deeper mastery once fundamentals are in place.',
    effectivePool.filter((c) => c.details.level === 'Advanced')
  );

  // 10. Practical project-based learning
  pushCat(
    'practical_projects',
    'Practical project-based learning',
    'Hands-on curricula, labs, and project-based courses to turn theory into portfolio evidence.',
    effectivePool.filter(hasPracticalValue)
  );

  // --- 7. Tracker & Next Steps ---
  const inProgressCourses = scoredAll.filter((c) => c.trackingStatus === 'in_progress');
  const savedCourses = scoredAll.filter((c) => c.saved && c.trackingStatus !== 'completed' && c.trackingStatus !== 'in_progress');
  const completedTracking = library.tracking.filter((t) => t.status === 'completed');

  const nextSteps: CareerLearningPlan['nextSteps'] = [];
  if (inProgressCourses.length) {
    nextSteps.push({
      title: `Continue "${inProgressCourses[0].title}"`,
      description: `Resume your in-progress ${inProgressCourses[0].provider} course on the provider portal and update completion when finished.`,
      href: `/dashboard/courses/${inProgressCourses[0].id}`,
    });
  } else if (roadmapSteps.length) {
    nextSteps.push({
      title: `Start Step 1: ${roadmapSteps[0].course.title}`,
      description: roadmapSteps[0].positionReason,
      href: `/dashboard/courses/${roadmapSteps[0].course.id}`,
    });
  }
  if (!targetRole) {
    nextSteps.push({
      title: 'Set a target role for sharper roadmaps',
      description: 'Adding your target role in Career Guidance aligns courses and roadmap prerequisites to your career destination.',
      href: '/guidance',
    });
  }
  if (!ctx.savedJobs.jobs.length) {
    nextSteps.push({
      title: 'Save a target job to align learning to real descriptions',
      description: 'Saved jobs let the engine extract required tools, certifications, and skills dynamically.',
      href: '/jobs',
    });
  }
  if (completedTracking.length) {
    nextSteps.push({
      title: 'Review completed learning & self-reported credentials',
      description: 'Earned external certificates you explicitly attest can be previewed before adding to a saved résumé.',
      href: '/dashboard/courses/my-learning',
    });
  }

  const skillList = [...skillInventoryMap.values()];
  const plan: CareerLearningPlan = {
    generatedAt: now,
    market,
    includeCompleted,
    performance: {
      totalMs: Math.round((performance.now() - t0) * 100) / 100,
      catalogCacheHit: catalog.cacheHit,
      planCacheHit: false,
      catalogSize: catalog.entries.length,
      providerCount: catalog.providers.length,
    },
    profile: {
      targetRole,
      experienceLevel: ctx.careerGoal.experienceLevel,
      experienceTier,
      educationLevel: ctx.studentProfile?.preferences?.educationLevel ?? null,
      discipline:
        ALL_DISCIPLINES.find((d) => d.id === ctx.studentProfile?.preferences?.discipline)?.label ??
        ctx.studentProfile?.preferences?.discipline ??
        null,
      professionOrIndustry: ctx.studentProfile?.preferences?.professionOrIndustry ?? ctx.careerGoal.targetIndustry ?? null,
      skillsToDevelop: ctx.studentProfile?.preferences?.skillsToDevelop ?? [],
      education: ctx.academic
        ? {
            institution: ctx.academic.institution,
            degree: ctx.academic.degree,
            fieldOfStudy: ctx.academic.fieldOfStudy,
            coursework: ctx.academic.coursework,
          }
        : null,
      projectsCount: ctx.projects.totalCount + (ctx.academic?.documentedProjects?.length ?? 0),
      experienceCount: ctx.experience.totalCount,
      resumeAnalyzedAt: ctx.resume.analyzedAt,
      latestAtsScore: ctx.resume.latestAtsScore,
      atsMissingKeywords: ctx.resume.missingKeywords,
      skillInventory: skillList,
      counts: {
        explicit: skillList.filter((s) => s.status === 'explicit').length,
        assessed: skillList.filter((s) => s.status === 'assessed').length,
        inferred: skillList.filter((s) => s.status === 'inferred').length,
        notFound: skillList.filter((s) => s.status === 'not_found').length,
      },
      honestNote:
        "Skills marked 'Not found' were not observed in your current résumé, projects, coursework, or assessments — missing resume entries do not assume lack of ability.",
    },
    targetJobs: {
      totalSavedJobs: jobAnalyses.length,
      jobs: jobAnalyses,
      aggregateRequired: [...new Set(jobAnalyses.flatMap((j) => j.requiredSkills))],
      aggregatePreferred: [...new Set(jobAnalyses.flatMap((j) => j.preferredSkills))],
      aggregateTechnologies: [...new Set(jobAnalyses.flatMap((j) => j.technologies))],
      aggregateTools: [...new Set(jobAnalyses.flatMap((j) => j.tools))],
      certificationsMentioned: [...new Set(jobAnalyses.flatMap((j) => j.certificationsMentioned))],
      educationalRequirements: [...new Set(jobAnalyses.flatMap((j) => j.educationalRequirements))],
    },
    tracker: {
      inProgress: inProgressCourses,
      saved: savedCourses,
      completedCount: completedTracking.length,
      completedTitles: completedTracking.map((t) => t.title),
      earnedCredentials: library.credentials
        .filter((c) => !c.withdrawn_at)
        .map((c) => ({ name: c.name, issuer: c.issuer, completedOn: c.completed_on })),
    },
    roadmap: {
      title: targetRole ? `${targetRole} Learning Roadmap` : 'Personalized Career Learning Roadmap',
      summary: targetRole
        ? `Ordered prerequisite-aware sequence using ${roadmapSteps.length} verified catalog offerings tailored to your ${experienceTier.replace('_', ' ')} profile.${skippedStages.length ? ` Skipped ${skippedStages.length} already-evidenced stage(s).` : ''}`
        : `Foundational-to-applied sequence using ${roadmapSteps.length} verified catalog offerings from available profile signals.${skippedStages.length ? ` Skipped ${skippedStages.length} already-evidenced stage(s).` : ''}`,
      steps: roadmapSteps,
    },
    categories,
    nextSteps,
  };

  if (careerPlanCache.size > 64) careerPlanCache.clear();
  careerPlanCache.set(planKey, { fingerprint: planKey, builtAtMs: Date.now(), plan });

  return plan;
}
