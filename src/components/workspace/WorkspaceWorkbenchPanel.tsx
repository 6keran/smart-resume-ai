'use client';

import React from 'react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Section } from '@astryxdesign/core/Section';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Code } from '@astryxdesign/core/Code';
import { Button } from '@astryxdesign/core/Button';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Table, proportional, pixel, type TableColumn } from '@astryxdesign/core/Table';
import { Banner } from '@astryxdesign/core/Banner';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Divider } from '@astryxdesign/core/Divider';
import { List, ListItem } from '@astryxdesign/core/List';
import {
  BASELINE_SCORE,
  CONTRAST_ACCESSIBILITY_ROWS,
  PARSE_TREE_NODES,
  AUDIT_LOG_ENTRIES,
  A4_TEMPLATES,
  type AuditLogEntry,
  type ContrastCheckRow,
  type RuleLedgerRow,
  type TopNavSection,
  type WorkbenchTabId,
} from './workspaceData';

interface WorkspaceWorkbenchPanelProps {
  activeSection: TopNavSection;
  onSelectSection: (section: TopNavSection) => void;
  activeTab: WorkbenchTabId;
  onSelectTab: (tab: WorkbenchTabId) => void;
  documentName: string;
  isCalibrated: boolean;
  ruleRows: RuleLedgerRow[];
  totalScore: number;
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onAutoCalibrate: () => void;
  onResetCalibration: () => void;
  onOpenEditor: () => void;
  onOpenExport: () => void;
}

const WORKBENCH_TABS: Array<{ id: WorkbenchTabId; label: string }> = [
  { id: 'score-breakdown', label: 'Score Breakdown' },
  { id: 'parse-tree', label: 'Parse Tree' },
  { id: 'contrast-accessibility', label: 'Contrast & Accessibility' },
  { id: 'rule-ledger', label: 'Rule Ledger' },
];

function ParserConnectorArrow() {
  return (
    <VStack
      align="center"
      justify="center"
      gap={1.5}
      className="py-2 lg:py-0 lg:px-1 shrink-0"
    >
      <Text
        type="code"
        size="xsm"
        color="accent"
        weight="medium"
        className="font-mono text-[10px] uppercase tracking-wider text-center whitespace-nowrap"
      >
        Calibrated 92-Rule Parser
      </Text>
      <svg
        width="88"
        height="18"
        viewBox="0 0 88 18"
        fill="none"
        aria-hidden="true"
        className="hidden lg:block text-[var(--color-accent)]"
      >
        <line
          x1="2"
          y1="9"
          x2="82"
          y2="9"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M76 4L84 9L76 14"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <svg
        width="18"
        height="28"
        viewBox="0 0 18 28"
        fill="none"
        aria-hidden="true"
        className="lg:hidden text-[var(--color-accent)]"
      >
        <line
          x1="9"
          y1="2"
          x2="9"
          y2="24"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M4 19L9 25L14 19"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </VStack>
  );
}

function UnparsedMiniatureSheet() {
  return (
    <Card variant="muted" padding={3} className="w-full">
      <VStack gap={2}>
        {/* Broken dual-column decorative header */}
        <HStack justify="between" align="start" gap={2}>
          <VStack gap={1} className="flex-1 min-w-0">
            <Text size="xsm" weight="semibold" className="font-serif italic tracking-wide">
              Elena Vance
            </Text>
            <Text size="xsm" color="disabled" className="font-mono text-[10px]">
              [email omitted in SVG header]
            </Text>
          </VStack>
          <Card variant="default" padding={1}>
            <Text size="xsm" color="error" className="font-mono text-[9px]">
              SIDEBAR BOX
            </Text>
          </Card>
        </HStack>
        <Divider />
        {/* Misaligned 2-column fragments */}
        <HStack gap={3} align="start">
          <VStack gap={1} className="w-1/3 border-r border-dashed border-[var(--color-border-error)] pr-2">
            <Text size="xsm" color="disabled" className="font-mono text-[9px]">
              SKILLS ████
            </Text>
            <Text size="xsm" color="disabled" className="font-mono text-[9px]">
              Go ••••
            </Text>
            <Text size="xsm" color="disabled" className="font-mono text-[9px]">
              TS •••••
            </Text>
          </VStack>
          <VStack gap={1} className="flex-1 min-w-0">
            <Text size="xsm" color="secondary" className="font-serif text-[10px]">
              Experience (interleaved)
            </Text>
            <Text size="xsm" color="disabled" className="text-[10px] leading-tight">
              Staff SE / Meridian • built pipelines &amp; services...
            </Text>
            <Text size="xsm" color="disabled" className="text-[10px] leading-tight">
              Senior SE / Northstar • telemetry system...
            </Text>
          </VStack>
        </HStack>
      </VStack>
    </Card>
  );
}

function ValidatedMiniatureSheet({ isCalibrated }: { isCalibrated: boolean }) {
  return (
    <Card variant="default" padding={3} className="w-full border-[var(--color-border-blue)]">
      <VStack gap={2}>
        {/* Highlighted header parsing region */}
        <Card variant="blue" padding={2}>
          <VStack gap={0.5}>
            <Text size="xsm" weight="semibold" color="primary">
              ELENA VANCE
            </Text>
            <Text type="code" size="xsm" color="accent" className="font-mono text-[10px]">
              elena.vance@engineering-mail.org • San Francisco, CA
            </Text>
          </VStack>
        </Card>

        {/* Single-column chronological hierarchy */}
        <VStack gap={1.5} className="border-l-2 border-[var(--color-accent)] pl-2.5">
          <Text type="code" size="xsm" color="accent" className="font-mono text-[9px] uppercase tracking-wider">
            EXPERIENCE // 6 CHRONOLOGICAL ROLES
          </Text>
          <Text size="xsm" color="primary" className="text-[11px] leading-snug">
            Staff Software Engineer • Meridian Systems (2023–Present)
          </Text>
          <Text size="xsm" color="secondary" className="text-[10px] leading-snug">
            {isCalibrated
              ? '• Architected Event-Driven Architecture pipeline (1.4B events/day, 99.98% uptime, SLO Governance).'
              : '• Architected multi-region pipeline processing 1.4B events/day with 99.98% uptime.'}
          </Text>
        </VStack>

        <HStack justify="between" align="center" className="border-t border-[var(--color-border)] pt-1.5">
          <Text type="code" size="xsm" color="secondary" className="font-mono text-[10px]">
            1-COLUMN A4 HIERARCHY
          </Text>
          <Text type="code" size="xsm" color="accent" className="font-mono text-[10px]">
            {isCalibrated ? '91 / 100' : '82 / 100'}
          </Text>
        </HStack>
      </VStack>
    </Card>
  );
}

const RULE_COLUMNS: TableColumn<RuleLedgerRow>[] = [
  {
    key: 'ruleId',
    header: 'RULE ID',
    width: pixel(84),
    renderCell: (row) => (
      <Code size="inherit">{row.ruleId}</Code>
    ),
  },
  {
    key: 'category',
    header: 'CATEGORY',
    width: proportional(1, { minWidth: 120 }),
    renderCell: (row) => (
      <Text size="sm" weight="medium" color="primary">
        {row.category}
      </Text>
    ),
  },
  {
    key: 'criteria',
    header: 'VERIFICATION CRITERIA',
    width: proportional(2, { minWidth: 200 }),
    renderCell: (row) => (
      <Text size="sm" color="secondary">
        {row.criteria}
      </Text>
    ),
  },
  {
    key: 'statusLabel',
    header: 'STATUS',
    width: pixel(128),
    renderCell: (row) => (
      <HStack gap={1.5} align="center">
        <StatusDot
          variant={row.status === 'PASS' ? 'success' : 'warning'}
          label={row.statusLabel}
        />
        <Text
          type="code"
          size="xsm"
          weight="semibold"
          color={row.status === 'PASS' ? 'success' : 'warning'}
          className="font-mono"
        >
          {row.statusLabel}
        </Text>
      </HStack>
    ),
  },
  {
    key: 'earned',
    header: 'SCORE',
    align: 'end',
    width: pixel(88),
    renderCell: (row) => (
      <Text
        type="code"
        size="sm"
        weight="semibold"
        hasTabularNumbers
        color={row.status === 'PASS' ? 'primary' : 'warning'}
        className="font-mono"
      >
        {row.earned}/{row.max}
      </Text>
    ),
  },
];

const CONTRAST_COLUMNS: TableColumn<ContrastCheckRow>[] = [
  {
    key: 'pair',
    header: 'SURFACE / INK PAIR',
    width: proportional(2, { minWidth: 160 }),
    renderCell: (row) => <Text size="sm" weight="medium">{row.pair}</Text>,
  },
  {
    key: 'tokens',
    header: 'TOKENS',
    width: proportional(1, { minWidth: 130 }),
    renderCell: (row) => <Code size="inherit">{row.tokens}</Code>,
  },
  {
    key: 'ratio',
    header: 'MEASURE',
    width: pixel(110),
    renderCell: (row) => (
      <Text type="code" size="xsm" hasTabularNumbers className="font-mono">
        {row.ratio}
      </Text>
    ),
  },
  {
    key: 'wcag',
    header: 'BENCHMARK',
    width: pixel(108),
    renderCell: (row) => (
      <Text type="code" size="xsm" weight="semibold" color="success" className="font-mono">
        {row.wcag}
      </Text>
    ),
  },
  {
    key: 'geometry',
    header: 'SCOPE',
    width: proportional(1, { minWidth: 120 }),
    renderCell: (row) => <Text size="sm" color="secondary">{row.geometry}</Text>,
  },
];

const AUDIT_COLUMNS: TableColumn<AuditLogEntry>[] = [
  {
    key: 'timestamp',
    header: 'TIMESTAMP',
    width: pixel(120),
    renderCell: (row) => <Code size="inherit">{row.timestamp}</Code>,
  },
  {
    key: 'event',
    header: 'VERIFICATION EVENT',
    width: proportional(2, { minWidth: 220 }),
    renderCell: (row) => <Text size="sm">{row.event}</Text>,
  },
  {
    key: 'actor',
    header: 'SUBSYSTEM',
    width: proportional(1, { minWidth: 130 }),
    renderCell: (row) => <Text size="sm" color="secondary">{row.actor}</Text>,
  },
  {
    key: 'delta',
    header: 'DELTA',
    width: pixel(100),
    renderCell: (row) => (
      <Text type="code" size="xsm" weight="semibold" color="accent" className="font-mono">
        {row.delta}
      </Text>
    ),
  },
  {
    key: 'checksum',
    header: 'HASH',
    align: 'end',
    width: pixel(136),
    renderCell: (row) => <Code size="inherit">{row.checksum}</Code>,
  },
];

export function WorkspaceWorkbenchPanel({
  activeSection,
  onSelectSection,
  activeTab,
  onSelectTab,
  documentName,
  isCalibrated,
  ruleRows,
  totalScore,
  selectedTemplateId,
  onSelectTemplate,
  onAutoCalibrate,
  onResetCalibration,
  onOpenEditor,
  onOpenExport,
}: WorkspaceWorkbenchPanelProps) {
  const deltaFromBaseline = totalScore - BASELINE_SCORE;

  if (activeSection === 'template-library') {
    return (
      <Card variant="default" padding={5} className="min-w-0">
        <VStack gap={5}>
          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <VStack gap={1}>
              <Text type="code" size="xsm" color="secondary" className="font-mono uppercase tracking-wider">
                TEMPLATE LIBRARY // ISO 216 A4 STANDARDS
              </Text>
              <Heading level={2} weight="semibold" className="font-serif">
                Validated A4 Editorial Templates
              </Heading>
            </VStack>
            <Button
              variant="secondary"
              size="sm"
              label="Return to Workbench"
              onClick={() => onSelectSection('workspace')}
            />
          </HStack>
          <Divider />
          <VStack gap={3}>
            {A4_TEMPLATES.map((tpl) => {
              const isSelected = tpl.id === selectedTemplateId;
              return (
                <Card
                  key={tpl.id}
                  variant={isSelected ? 'blue' : 'default'}
                  padding={4}
                >
                  <HStack justify="between" align="start" wrap="wrap" gap={3}>
                    <VStack gap={1} className="flex-1 min-w-[220px]">
                      <HStack gap={2} align="center" wrap="wrap">
                        <Text weight="semibold" size="base">
                          {tpl.name}
                        </Text>
                        <Text type="code" size="xsm" color="accent" className="font-mono">
                          {tpl.parseRate}
                        </Text>
                      </HStack>
                      <Text size="sm" color="secondary">
                        {tpl.description}
                      </Text>
                      <Text type="code" size="xsm" color="secondary" className="font-mono pt-1">
                        {tpl.columns} • Margins: {tpl.margins} • {tpl.typeface}
                      </Text>
                    </VStack>
                    <Button
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      label={isSelected ? 'Active Sheet' : 'Apply Template'}
                      onClick={() => {
                        onSelectTemplate(tpl.id);
                        onSelectSection('workspace');
                      }}
                    />
                  </HStack>
                </Card>
              );
            })}
          </VStack>
        </VStack>
      </Card>
    );
  }

  if (activeSection === 'audit-log' || activeSection === 'career-ledger') {
    const isAudit = activeSection === 'audit-log';
    return (
      <Card variant="default" padding={5} className="min-w-0">
        <VStack gap={5}>
          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <VStack gap={1}>
              <Text type="code" size="xsm" color="secondary" className="font-mono uppercase tracking-wider">
                {isAudit ? 'DETERMINISTIC AUDIT LOG // SHA-256 VERIFIED' : 'CAREER LEDGER // VERSION HISTORY'}
              </Text>
              <Heading level={2} weight="semibold" className="font-serif">
                {isAudit ? 'Parser & Calibration Audit Log' : 'Elena V. — Verified Document Ledger'}
              </Heading>
            </VStack>
            <HStack gap={2}>
              <Button
                variant="ink-export"
                size="sm"
                label="Export Validated A4"
                onClick={onOpenExport}
              />
              <Button
                variant="secondary"
                size="sm"
                label="Return to Workbench"
                onClick={() => onSelectSection('workspace')}
              />
            </HStack>
          </HStack>
          <Divider />
          <Table
            data={AUDIT_LOG_ENTRIES}
            columns={AUDIT_COLUMNS}
            idKey="id"
            density="compact"
            dividers="rows"
            hasHover
          />
        </VStack>
      </Card>
    );
  }

  return (
    <Card variant="default" padding={0} className="min-w-0 overflow-hidden">
      <VStack gap={0}>
        {/* Workbench Top Header */}
        <Section variant="section" padding={5} dividers={['bottom']}>
          <VStack gap={4}>
            <HStack justify="between" align="start" wrap="wrap" gap={4}>
              <VStack gap={1} className="min-w-0">
                <Text
                  type="code"
                  size="xsm"
                  color="secondary"
                  className="font-mono text-[11px] uppercase tracking-wider"
                >
                  ATS Verification Workbench • Document:{' '}
                  <Text as="span" type="code" size="xsm" color="primary" weight="semibold" className="font-mono">
                    {documentName}
                  </Text>
                </Text>
                {activeSection === 'scoring-engine' && (
                  <Text size="sm" color="accent">
                    Deterministic 92-Rule Scoring Engine Active — Identical inputs yield identical scores.
                  </Text>
                )}
              </VStack>

              {/* Right Metric */}
              <VStack gap={0.5} align="end" className="shrink-0">
                <HStack gap={2} align="center">
                  <Text
                    type="code"
                    size="xsm"
                    color="secondary"
                    className="font-mono uppercase tracking-wider"
                  >
                    ATS RULE SCORE —
                  </Text>
                  <Text
                    type="code"
                    size="lg"
                    weight="bold"
                    color="primary"
                    hasTabularNumbers
                    className="font-mono"
                  >
                    {totalScore} / 100
                  </Text>
                </HStack>
                <HStack gap={3} align="center">
                  <HStack gap={1.5} align="center">
                    <StatusDot variant="success" label="Validated Parse" />
                    <Text size="xsm" weight="medium" color="success">
                      • Validated Parse
                    </Text>
                  </HStack>
                  <Text type="code" size="xsm" color="secondary" hasTabularNumbers className="font-mono">
                    +{deltaFromBaseline} pts from baseline
                  </Text>
                </HStack>
              </VStack>
            </HStack>

            {/* Left Workbench Tabs */}
            <TabList
              role="tablist"
              aria-label="ATS verification workbench views"
              value={activeTab}
              onChange={(value) => onSelectTab(value as WorkbenchTabId)}
              hasDivider
              edge="bleed"
              size="md"
            >
              {WORKBENCH_TABS.map((tab) => (
                <Tab
                  key={tab.id}
                  value={tab.id}
                  label={tab.label}
                  panelId={`workbench-panel-${tab.id}`}
                />
              ))}
            </TabList>
          </VStack>
        </Section>

        {/* Active Workbench Tab Panel */}
        <Section variant="section" padding={5}>
          {activeTab === 'score-breakdown' && (
            <VStack
              id="workbench-panel-score-breakdown"
              role="tabpanel"
              aria-label="Score Breakdown"
              gap={5}
              className="min-w-0"
            >
              {/* Split Document Comparative Viewer */}
              <Section variant="muted" padding={4} className="rounded-[var(--radius-element)] border border-[var(--color-border)]">
                <VStack gap={3}>
                  <HStack gap={4} align="center" className="flex-col lg:flex-row items-stretch lg:items-center">
                    {/* Left Sheet: BEFORE */}
                    <Card variant="default" padding={3} className="w-full lg:flex-1 min-w-0">
                      <VStack gap={3}>
                        <HStack justify="between" align="center" gap={2}>
                          <Text
                            type="code"
                            size="xsm"
                            weight="semibold"
                            color="error"
                            hasTabularNumbers
                            className="font-mono"
                          >
                            BEFORE: {BASELINE_SCORE} / 100 • Unparsed
                          </Text>
                        </HStack>

                        <UnparsedMiniatureSheet />

                        <List density="compact" edge="flush">
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="error" className="font-mono">
                                ✕
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="error">
                                Non-standard font (Decorative Serif)
                              </Text>
                            }
                          />
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="error" className="font-mono">
                                ✕
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="error">
                                Double-column layout (Failed parse)
                              </Text>
                            }
                          />
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="error" className="font-mono">
                                ✕
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="error">
                                Missing email in header
                              </Text>
                            }
                          />
                        </List>
                      </VStack>
                    </Card>

                    {/* Center Connector */}
                    <ParserConnectorArrow />

                    {/* Right Sheet: AFTER */}
                    <Card variant="default" padding={3} className="w-full lg:flex-1 min-w-0 border-[var(--color-border-blue)]">
                      <VStack gap={3}>
                        <HStack justify="between" align="center" gap={2}>
                          <Text
                            type="code"
                            size="xsm"
                            weight="semibold"
                            color="accent"
                            hasTabularNumbers
                            className="font-mono"
                          >
                            AFTER: {totalScore} / 100 • {isCalibrated ? 'Calibrated' : 'Validated'}
                          </Text>
                        </HStack>

                        <ValidatedMiniatureSheet isCalibrated={isCalibrated} />

                        <List density="compact" edge="flush">
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="accent" className="font-mono">
                                ✓
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="primary">
                                Header metadata (Standard)
                              </Text>
                            }
                          />
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="accent" className="font-mono">
                                ✓
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="primary">
                                6 Chronological roles
                              </Text>
                            }
                          />
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="accent" className="font-mono">
                                ✓
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="primary">
                                Quantified impacts
                              </Text>
                            }
                          />
                          <ListItem
                            startContent={
                              <Text type="code" size="xsm" weight="bold" color="accent" className="font-mono">
                                ✓
                              </Text>
                            }
                            label={
                              <Text size="xsm" color="primary">
                                Standard 1-column hierarchy
                              </Text>
                            }
                          />
                        </List>
                      </VStack>
                    </Card>
                  </HStack>
                </VStack>
              </Section>

              {/* Rule Ledger (Fine Tabular Grid) */}
              <VStack gap={2} className="min-w-0">
                <HStack justify="between" align="center">
                  <Text
                    type="code"
                    size="xsm"
                    color="secondary"
                    className="font-mono uppercase tracking-[0.08em]"
                  >
                    RULE LEDGER // DETERMINISTIC VERIFICATION GRID
                  </Text>
                  <Text type="code" size="xsm" color="secondary" hasTabularNumbers className="font-mono">
                    5 Core Groups • {totalScore}/100
                  </Text>
                </HStack>

                <Card variant="default" padding={0} className="overflow-hidden">
                  <Table
                    data={ruleRows}
                    columns={RULE_COLUMNS}
                    idKey="id"
                    density="compact"
                    dividers="rows"
                    hasHover
                  />
                </Card>
              </VStack>

              {/* Recommendation Bar */}
              <Banner
                status={isCalibrated ? 'success' : 'warning'}
                title={
                  isCalibrated
                    ? 'Calibrated: 3 core competencies inserted into authentic engineering bullets (91 / 100).'
                    : 'Recommendation: Insert 3 missing keywords to reach 90+ score.'
                }
                description={
                  isCalibrated
                    ? 'Keywords Distributed Systems, SLO Governance, and Event-Driven Architecture verified with zero stuffing.'
                    : "Click 'Auto-calibrate' to insert without keyword stuffing."
                }
              />

              {/* Bottom Workbench Actions */}
              <HStack justify="between" align="center" wrap="wrap" gap={3}>
                <HStack gap={3} wrap="wrap" align="center">
                  <Button
                    variant="quill-outline"
                    size="md"
                    label={isCalibrated ? 'Re-verify Calibration' : 'Auto-Calibrate Keywords'}
                    onClick={isCalibrated ? onResetCalibration : onAutoCalibrate}
                  />
                  <Button
                    variant="secondary"
                    size="md"
                    label="Edit Resume Code"
                    onClick={onOpenEditor}
                  />
                </HStack>

                <Text type="code" size="xsm" color="secondary" className="font-mono">
                  {isCalibrated ? 'Zero stuffing • 91/100 verified' : 'Target benchmark: 90+ / 100'}
                </Text>
              </HStack>
            </VStack>
          )}

          {activeTab === 'parse-tree' && (
            <VStack
              id="workbench-panel-parse-tree"
              role="tabpanel"
              aria-label="Parse Tree"
              gap={4}
              className="min-w-0"
            >
              <Text size="sm" color="secondary">
                Canonical Abstract Syntax Tree extracted from <Code size="inherit">{documentName}</Code>. Every node maps directly to an A4 coordinate region.
              </Text>
              <Card variant="default" padding={3}>
                <List density="balanced" edge="flush" hasDividers>
                  {PARSE_TREE_NODES.map((node) => (
                    <ListItem
                      key={node.id}
                      startContent={<Code size="inherit">{node.tokenPath}</Code>}
                      label={
                        <HStack gap={2} align="center" wrap="wrap">
                          <Text weight="semibold" size="sm">
                            {node.section}
                          </Text>
                          <Text type="code" size="xsm" color="accent" className="font-mono">
                            {node.region}
                          </Text>
                        </HStack>
                      }
                      description={node.notes}
                      endContent={
                        <VStack gap={0} align="end">
                          <Text type="code" size="xsm" color="success" weight="semibold" className="font-mono">
                            {node.confidence}
                          </Text>
                          <Text type="code" size="xsm" color="secondary" className="font-mono">
                            {node.extractedCount}
                          </Text>
                        </VStack>
                      }
                    />
                  ))}
                </List>
              </Card>
            </VStack>
          )}

          {activeTab === 'contrast-accessibility' && (
            <VStack
              id="workbench-panel-contrast-accessibility"
              role="tabpanel"
              aria-label="Contrast & Accessibility"
              gap={4}
              className="min-w-0"
            >
              <Text size="sm" color="secondary">
                Optical contrast, paper-to-ink luminance, and ISO 216 A4 geometry validation for screen and print outputs.
              </Text>
              <Card variant="default" padding={0} className="overflow-hidden">
                <Table
                  data={CONTRAST_ACCESSIBILITY_ROWS}
                  columns={CONTRAST_COLUMNS}
                  idKey="id"
                  density="compact"
                  dividers="rows"
                  hasHover
                />
              </Card>
            </VStack>
          )}

          {activeTab === 'rule-ledger' && (
            <VStack
              id="workbench-panel-rule-ledger"
              role="tabpanel"
              aria-label="Rule Ledger"
              gap={4}
              className="min-w-0"
            >
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <Text size="sm" color="secondary">
                  Complete rule-by-rule breakdown from the deterministic 92-Rule ATS Verification Engine.
                </Text>
                <Button
                  variant="quill-outline"
                  size="sm"
                  label={isCalibrated ? 'Reset Baseline' : 'Auto-Calibrate Keywords'}
                  onClick={isCalibrated ? onResetCalibration : onAutoCalibrate}
                />
              </HStack>
              <Card variant="default" padding={0} className="overflow-hidden">
                <Table
                  data={ruleRows}
                  columns={RULE_COLUMNS}
                  idKey="id"
                  density="balanced"
                  dividers="rows"
                  hasHover
                />
              </Card>
            </VStack>
          )}
        </Section>
      </VStack>
    </Card>
  );
}
