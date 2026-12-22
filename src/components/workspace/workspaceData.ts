export type TopNavSection =
  | 'workspace'
  | 'scoring-engine'
  | 'template-library'
  | 'career-ledger'
  | 'audit-log';

export type WorkbenchTabId =
  | 'score-breakdown'
  | 'parse-tree'
  | 'contrast-accessibility'
  | 'rule-ledger';

export interface RuleLedgerRow extends Record<string, unknown> {
  id: string;
  ruleId: string;
  category: string;
  criteria: string;
  status: 'PASS' | 'WARNING' | 'FAIL';
  statusLabel: string;
  earned: number;
  max: number;
}

export interface ChecklistItemData {
  id: string;
  text: string;
  status: 'pass' | 'warning';
}

export interface ParseTreeNode {
  id: string;
  section: string;
  tokenPath: string;
  region: string;
  confidence: string;
  extractedCount: string;
  notes: string;
}

export interface ContrastCheckRow extends Record<string, unknown> {
  id: string;
  pair: string;
  tokens: string;
  ratio: string;
  wcag: string;
  geometry: string;
}

export interface AuditLogEntry extends Record<string, unknown> {
  id: string;
  timestamp: string;
  event: string;
  actor: string;
  delta: string;
  checksum: string;
}

export interface A4TemplateOption {
  id: string;
  name: string;
  classification: string;
  columns: string;
  margins: string;
  typeface: string;
  parseRate: string;
  description: string;
}

export const DEFAULT_DOCUMENT_NAME = 'Elena_Vance_Senior_SE.pdf';
export const DEFAULT_USER_LABEL = 'Elena V.';

export const MISSING_COMPETENCIES = [
  'Distributed Systems',
  'SLO Governance',
  'Event-Driven Architecture',
] as const;

export const INITIAL_RESUME_SOURCE = `ELENA VANCE
San Francisco, CA • elena.vance@engineering-mail.org • +1 (415) 555-0194 • linkedin.com/in/elenavance

SUMMARY
Senior Software Engineer with 7+ years designing high-throughput backend services, TypeScript web platforms, and deterministic developer tooling across cloud infrastructure teams.

EXPERIENCE
Staff Software Engineer | Meridian Systems | 2023 – Present
- Architected multi-region ingestion pipeline processing 1.4B events/day with 99.98% uptime and 34% lower p99 latency.
- Led migration of 18 core microservices to typed contracts, cutting release rollbacks by 46% across 6 product squads.
- Mentored 5 engineers on observability instrumentation, schema evolution, and automated load verification.

Senior Software Engineer | Northstar Cloud | 2020 – 2023
- Built real-time telemetry aggregation service in Go and PostgreSQL serving 120K concurrent workspace sessions.
- Reduced CI/CD verification cycle from 28 minutes to 6 minutes using parallelized deterministic test sharding.

Software Engineer | Harbor Ledger | 2018 – 2020
- Implemented double-entry financial ledger APIs with idempotent retry keys and 100% audit reconciliation coverage.

EDUCATION
B.S. Computer Science | University of California, Berkeley | 2014 – 2018

SKILLS
TypeScript, Go, PostgreSQL, Kubernetes, Terraform, OpenTelemetry, GraphQL, Docker, CI/CD`;

export const CALIBRATED_RESUME_SOURCE = `ELENA VANCE
San Francisco, CA • elena.vance@engineering-mail.org • +1 (415) 555-0194 • linkedin.com/in/elenavance

SUMMARY
Senior Software Engineer with 7+ years designing Distributed Systems, Event-Driven Architecture, and TypeScript web platforms governed by strict SLO Governance across cloud infrastructure teams.

EXPERIENCE
Staff Software Engineer | Meridian Systems | 2023 – Present
- Architected Event-Driven Architecture multi-region ingestion pipeline processing 1.4B events/day with 99.98% uptime and 34% lower p99 latency.
- Enforced SLO Governance across 18 core Distributed Systems microservices with typed contracts, cutting release rollbacks by 46%.
- Mentored 5 engineers on observability instrumentation, schema evolution, and automated load verification.

Senior Software Engineer | Northstar Cloud | 2020 – 2023
- Built real-time telemetry aggregation service in Go and PostgreSQL serving 120K concurrent workspace sessions.
- Reduced CI/CD verification cycle from 28 minutes to 6 minutes using parallelized deterministic test sharding.

Software Engineer | Harbor Ledger | 2018 – 2020
- Implemented double-entry financial ledger APIs with idempotent retry keys and 100% audit reconciliation coverage.

EDUCATION
B.S. Computer Science | University of California, Berkeley | 2014 – 2018

SKILLS
Distributed Systems, Event-Driven Architecture, SLO Governance, TypeScript, Go, PostgreSQL, Kubernetes, Terraform, OpenTelemetry`;

export const BASELINE_SCORE = 64;

export function getChecklistItems(isCalibrated: boolean): ChecklistItemData[] {
  return [
    { id: 'c1', text: 'Contact & Header metadata parsed', status: 'pass' },
    { id: 'c2', text: 'Standard chronological section titles', status: 'pass' },
    { id: 'c3', text: 'Quantifiable achievement metrics (89%)', status: 'pass' },
    isCalibrated
      ? {
          id: 'c4',
          text: 'All 3 industry core competencies calibrated',
          status: 'pass',
        }
      : {
          id: 'c4',
          text: 'Missing 3 industry core competencies',
          status: 'warning',
        },
  ];
}

export function getRuleLedgerRows(isCalibrated: boolean): RuleLedgerRow[] {
  return [
    {
      id: 'R-01',
      ruleId: 'R-01',
      category: 'Contact Header',
      criteria: 'Valid email, phone, city & canonical LinkedIn URI in single header block',
      status: 'PASS',
      statusLabel: 'PASS',
      earned: 18,
      max: 20,
    },
    {
      id: 'R-02',
      ruleId: 'R-02',
      category: 'Chronology',
      criteria: 'Reverse-chronological timeline across 6 roles with unambiguous ISO date spans',
      status: 'PASS',
      statusLabel: 'PASS',
      earned: 18,
      max: 20,
    },
    {
      id: 'R-03',
      ruleId: 'R-03',
      category: 'Metrics Density',
      criteria: 'Quantified outcome ratios & latency/throughput benchmarks (89% coverage)',
      status: 'PASS',
      statusLabel: 'PASS',
      earned: isCalibrated ? 19 : 16,
      max: 20,
    },
    {
      id: 'R-04',
      ruleId: 'R-04',
      category: 'Keywords Match',
      criteria: isCalibrated
        ? 'Distributed Systems, SLO Governance, Event-Driven Architecture verified in context'
        : 'Missing: Distributed Systems, SLO Governance, Event-Driven Architecture',
      status: isCalibrated ? 'PASS' : 'WARNING',
      statusLabel: isCalibrated ? 'PASS' : '⚠ 3 MISSING',
      earned: isCalibrated ? 20 : 14,
      max: 20,
    },
    {
      id: 'R-05',
      ruleId: 'R-05',
      category: 'Typography',
      criteria: 'Single-column Unicode text layer, 0.75" A4 margins, zero decorative glyphs',
      status: 'PASS',
      statusLabel: 'PASS',
      earned: 16,
      max: 20,
    },
  ];
}

export const PARSE_TREE_NODES: ParseTreeNode[] = [
  {
    id: 'node-header',
    section: 'DOCUMENT_HEADER',
    tokenPath: 'ast.root.header[0]',
    region: 'Y: 0.75" – 1.42"',
    confidence: '100%',
    extractedCount: '4 entities',
    notes: 'Name, email, phone, and LinkedIn URI extracted with zero OCR ambiguity.',
  },
  {
    id: 'node-summary',
    section: 'EXECUTIVE_SUMMARY',
    tokenPath: 'ast.root.section[1]',
    region: 'Y: 1.55" – 2.28"',
    confidence: '99.4%',
    extractedCount: '32 tokens',
    notes: 'Clean single-paragraph summary anchored beneath standard H2 heading.',
  },
  {
    id: 'node-experience',
    section: 'WORK_EXPERIENCE',
    tokenPath: 'ast.root.section[2]',
    region: 'Y: 2.40" – 8.10"',
    confidence: '98.8%',
    extractedCount: '6 roles • 14 bullets',
    notes: 'Strict reverse-chronological ordering verified; bullet metrics at 89% density.',
  },
  {
    id: 'node-education',
    section: 'ACADEMIC_CREDENTIALS',
    tokenPath: 'ast.root.section[3]',
    region: 'Y: 8.22" – 9.05"',
    confidence: '100%',
    extractedCount: '1 degree',
    notes: 'Institution, degree title, and graduation span isolated cleanly.',
  },
  {
    id: 'node-skills',
    section: 'TECHNICAL_SKILLS',
    tokenPath: 'ast.root.section[4]',
    region: 'Y: 9.18" – 10.65"',
    confidence: '97.2%',
    extractedCount: '9–12 tokens',
    notes: 'Comma-delimited canonical skill list free of progress bars or star ratings.',
  },
];

export const CONTRAST_ACCESSIBILITY_ROWS: ContrastCheckRow[] = [
  {
    id: 'ca-1',
    pair: 'Primary Ink on Warm Paper',
    tokens: '#141312 / #FAF9F5',
    ratio: '17.8 : 1',
    wcag: 'AAA PASS',
    geometry: 'Body & Headings',
  },
  {
    id: 'ca-2',
    pair: 'Primary Ink on White Sheet',
    tokens: '#141312 / #FFFFFF',
    ratio: '18.7 : 1',
    wcag: 'AAA PASS',
    geometry: 'A4 Export Layer',
  },
  {
    id: 'ca-3',
    pair: 'Royal Quill Blue on White',
    tokens: '#1D4ED8 / #FFFFFF',
    ratio: '6.7 : 1',
    wcag: 'AA+ PASS',
    geometry: 'Active Controls',
  },
  {
    id: 'ca-4',
    pair: 'Amber Warning Ink on Parchment',
    tokens: '#92400E / #FBF6EA',
    ratio: '7.1 : 1',
    wcag: 'AAA PASS',
    geometry: 'Calibration Banner',
  },
  {
    id: 'ca-5',
    pair: 'A4 Printable Margin Bounds',
    tokens: '0.75 in × 0.75 in',
    ratio: '210 × 297 mm',
    wcag: 'ISO 216',
    geometry: 'Zero Clipping',
  },
];

export const AUDIT_LOG_ENTRIES: AuditLogEntry[] = [
  {
    id: 'aud-1',
    timestamp: '11:24:08 UTC',
    event: 'Deterministic 92-Rule ATS Verification Completed',
    actor: 'Rules Engine v2.6',
    delta: '+18 pts',
    checksum: 'sha256:9f4a...2c18',
  },
  {
    id: 'aud-2',
    timestamp: '11:23:41 UTC',
    event: 'Converted 2-column decorative serif draft to 1-column A4 hierarchy',
    actor: 'Format Calibrator',
    delta: 'Grid 100%',
    checksum: 'sha256:4d19...8a02',
  },
  {
    id: 'aud-3',
    timestamp: '11:22:15 UTC',
    event: 'Detected 3 missing Senior SE competencies in JD alignment pass',
    actor: 'Taxonomy Matcher',
    delta: '14 / 20',
    checksum: 'sha256:7b32...e410',
  },
  {
    id: 'aud-4',
    timestamp: '11:20:02 UTC',
    event: 'Ingested Elena_Vance_Senior_SE.pdf (PDF/A text layer verified)',
    actor: 'Document Parser',
    delta: '64 pts base',
    checksum: 'sha256:1c08...5f91',
  },
];

export const A4_TEMPLATES: A4TemplateOption[] = [
  {
    id: 'editorial-a4-single',
    name: 'Hallmark Single-Column A4',
    classification: 'Primary Recommended',
    columns: '1 Column (Strict)',
    margins: '0.75" Uniform',
    typeface: 'Inter + Newsreader',
    parseRate: '100% Parse',
    description: 'Clean horizontal rules, tabular date alignment, zero multi-column traps.',
  },
  {
    id: 'systems-engineering-a4',
    name: 'Staff Systems Ledger A4',
    classification: 'Engineering',
    columns: '1 Column + Inline Meta',
    margins: '0.70" Uniform',
    typeface: 'Inter + Geist Mono',
    parseRate: '99.6% Parse',
    description: 'Optimized for technical metrics, architecture scope, and stack indexing.',
  },
  {
    id: 'academic-fellowship-a4',
    name: 'Academic & Research A4',
    classification: 'Research / Graduate',
    columns: '1 Column Chronological',
    margins: '0.80" Uniform',
    typeface: 'Georgia + Inter',
    parseRate: '99.4% Parse',
    description: 'Prioritizes publications, research labs, coursework, and verified honors.',
  },
];
