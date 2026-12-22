'use client';

import React, { useRef, useSyncExternalStore } from 'react';
import { Format } from '@lucasmarkes/hairline/react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { List, ListItem } from '@astryxdesign/core/List';
import { Divider } from '@astryxdesign/core/Divider';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import type { ChecklistItemData } from './workspaceData';

interface WorkspaceFoundationRailProps {
  checklistItems: ChecklistItemData[];
  isUploading: boolean;
  uploadNotice: string | null;
  onUploadFile: (file: File) => void;
  onBrowseTemplates: () => void;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  };
}

function getMatches(query: string) {
  return () => window.matchMedia(query).matches;
}

function StaticDraftingFallback() {
  return (
    <svg
      viewBox="0 0 280 156"
      width="280"
      height="156"
      role="img"
      aria-label="Drafting diagram illustrating A4 resume lines calibrated to a 0.75 inch grid"
      className="relative z-10 w-full max-w-[280px] h-auto"
    >
      <rect
        x="24"
        y="12"
        width="232"
        height="132"
        rx="2"
        fill="var(--color-background-surface)"
        stroke="var(--color-border-emphasized)"
        strokeWidth="1"
      />
      <line x1="42" y1="34" x2="148" y2="34" stroke="var(--color-text-primary)" strokeWidth="2" />
      <line x1="42" y1="46" x2="108" y2="46" stroke="var(--color-accent)" strokeWidth="1.5" />
      <line x1="42" y1="62" x2="238" y2="62" stroke="var(--color-border)" strokeWidth="1" />
      <line x1="42" y1="78" x2="216" y2="78" stroke="var(--color-text-secondary)" strokeWidth="1.25" />
      <line x1="42" y1="92" x2="228" y2="92" stroke="var(--color-text-secondary)" strokeWidth="1.25" />
      <line x1="42" y1="106" x2="188" y2="106" stroke="var(--color-text-secondary)" strokeWidth="1.25" />
      <line x1="42" y1="124" x2="224" y2="124" stroke="var(--color-accent)" strokeWidth="1.25" strokeDasharray="3 3" />
    </svg>
  );
}

function DraftingGridGuides() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full text-[var(--color-text-disabled)]"
    >
      <defs>
        <pattern
          id="editorial-dot-grid"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1.5" cy="1.5" r="0.85" fill="currentColor" opacity="0.35" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#editorial-dot-grid)" />
      {/* Fine 1px snapping alignment guides */}
      <line
        x1="14"
        y1="0"
        x2="14"
        y2="100%"
        stroke="var(--color-accent)"
        strokeWidth="0.75"
        strokeDasharray="2 3"
        opacity="0.35"
      />
      <line
        x1="0"
        y1="14"
        x2="100%"
        y2="14"
        stroke="var(--color-accent)"
        strokeWidth="0.75"
        strokeDasharray="2 3"
        opacity="0.35"
      />
    </svg>
  );
}

export function WorkspaceFoundationRail({
  checklistItems,
  isUploading,
  uploadNotice,
  onUploadFile,
  onBrowseTemplates,
}: WorkspaceFoundationRailProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeMedia(REDUCED_MOTION_QUERY),
    getMatches(REDUCED_MOTION_QUERY),
    () => true
  );

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(file);
      event.target.value = '';
    }
  };

  return (
    <VStack gap={6} className="min-w-0">
      {/* 01 // SYSTEM STATUS & FOUNDATION */}
      <VStack gap={4} className="min-w-0">
        <Text
          type="code"
          color="secondary"
          className="font-mono text-[10px] uppercase tracking-[0.08em]"
        >
          01 // SYSTEM STATUS &amp; FOUNDATION
        </Text>

        <Heading
          level={1}
          weight="semibold"
          className="font-serif text-[32px] sm:text-[36px] leading-[1.12] tracking-tight text-[var(--color-text-primary)]"
        >
          Your resume,{' '}
          <em className="italic font-medium text-[var(--color-accent)]">
            calibrated
          </em>{' '}
          for humans and machines.
        </Heading>

        <Text
          size="base"
          color="secondary"
          className="text-[14px] leading-relaxed text-[var(--color-text-primary)]"
        >
          An editorial workspace for job seekers and students. Build ATS-parseable
          A4 resumes, inspect deterministic parse rules, and align formatting to
          strict machine benchmarks.
        </Text>

        {/* Action Pair */}
        <VStack gap={2} className="pt-1">
          <HStack gap={3} wrap="wrap" align="center">
            <VisuallyHidden>
              <label htmlFor="workspace-resume-upload">
                Upload resume PDF, DOCX, or TXT
              </label>
              <input
                ref={fileInputRef}
                id="workspace-resume-upload"
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileChange}
              />
            </VisuallyHidden>

            <Button
              variant="primary"
              size="md"
              label={isUploading ? 'Parsing Document...' : 'Upload Document'}
              icon={<Icon icon="upload" size="sm" />}
              isLoading={isUploading}
              onClick={() => fileInputRef.current?.click()}
            />

            <Button
              variant="secondary"
              size="md"
              label="Browse A4 Templates"
              onClick={onBrowseTemplates}
            />
          </HStack>

          <Text
            type="code"
            size="xsm"
            color="secondary"
            className="font-mono text-[11px]"
          >
            PDF, DOCX, TXT • Zero formatting loss • Strict A4 standard
          </Text>

          {uploadNotice && (
            <Text size="xsm" color="accent" className="font-mono">
              {uploadNotice}
            </Text>
          )}
        </VStack>
      </VStack>

      <Divider />

      {/* 02 // ATS COMPLIANCE CHECKLIST */}
      <VStack gap={3} className="min-w-0">
        <Text
          type="code"
          color="secondary"
          className="font-mono text-[10px] uppercase tracking-[0.08em]"
        >
          02 // ATS COMPLIANCE CHECKLIST
        </Text>

        <Card variant="default" padding={3}>
          <List density="compact" edge="flush" hasDividers>
            {checklistItems.map((item) => (
              <ListItem
                key={item.id}
                align="first-line"
                startContent={
                  <Text
                    type="code"
                    size="sm"
                    weight="semibold"
                    color={item.status === 'pass' ? 'success' : 'warning'}
                    className="font-mono"
                    aria-hidden="true"
                  >
                    {item.status === 'pass' ? '✓' : '—'}
                  </Text>
                }
                label={
                  <Text
                    size="sm"
                    weight={item.status === 'warning' ? 'medium' : 'normal'}
                    color={item.status === 'warning' ? 'warning' : 'primary'}
                  >
                    {item.text}
                  </Text>
                }
              />
            ))}
          </List>
        </Card>
      </VStack>

      {/* 03 // FORMAT CALIBRATION — Interactive Hairline Figure */}
      <VStack gap={3} className="min-w-0">
        <Text
          type="code"
          color="secondary"
          className="font-mono text-[10px] uppercase tracking-[0.08em]"
        >
          03 // FORMAT CALIBRATION — INTERACTIVE HAIRLINE FIGURE
        </Text>

        <Card variant="muted" padding={4} className="relative overflow-hidden">
          <DraftingGridGuides />

          <VStack gap={3} className="relative z-10 min-w-0">
            <HStack justify="between" align="center" gap={2}>
              <Text type="code" size="xsm" color="accent" className="font-mono text-[11px]">
                X: 0.75&quot;
              </Text>
              <Text type="code" size="xsm" color="secondary" className="font-mono text-[10px] uppercase tracking-wider">
                A4 // 210 × 297 MM
              </Text>
              <Text type="code" size="xsm" color="accent" className="font-mono text-[11px]">
                Y: 0.75&quot;
              </Text>
            </HStack>

            <HStack
              justify="center"
              align="center"
              className="min-h-[172px] w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-surface)] p-3"
            >
              {prefersReducedMotion ? (
                <StaticDraftingFallback />
              ) : (
                <Format
                  className="w-full max-w-[260px] h-[156px]"
                  intensity={0.6}
                  theme="light"
                  label="Interactive Hairline Format figure aligning draft resume lines into strict A4 hierarchy"
                />
              )}
            </HStack>

            <Text
              type="code"
              size="xsm"
              color="secondary"
              className="font-mono text-[11px]"
            >
              Interactive Pointer-Reactive Alignment • Grid compliance: 100%
            </Text>
          </VStack>
        </Card>
      </VStack>
    </VStack>
  );
}
