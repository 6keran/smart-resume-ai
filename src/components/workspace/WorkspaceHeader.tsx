'use client';

import React, { useState } from 'react';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Icon } from '@astryxdesign/core/Icon';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Divider } from '@astryxdesign/core/Divider';
import type { TopNavSection } from './workspaceData';

interface WorkspaceHeaderProps {
  activeSection: TopNavSection;
  onSelectSection: (section: TopNavSection) => void;
  userName: string;
  onOpenDocs: () => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: TopNavSection; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'scoring-engine', label: 'ATS Scoring Engine' },
  { id: 'template-library', label: 'Template Library' },
  { id: 'career-ledger', label: 'Career Ledger' },
  { id: 'audit-log', label: 'Audit Log' },
];

function QuillFeatherMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-[var(--color-accent)]"
    >
      <path
        d="M20.24 3.76a6 6 0 0 0-8.49 0L5 10.5V19h8.5l6.74-6.76a6 6 0 0 0 0-8.48Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 8 2 22"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 15H9"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WorkspaceHeader({
  activeSection,
  onSelectSection,
  userName,
  onOpenDocs,
  onOpenExport,
}: WorkspaceHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header
      data-no-print="true"
      className="sticky top-0 z-30 w-full border-b border-[var(--color-border)] bg-[var(--color-background-body)] no-print"
    >
      <HStack
        align="center"
        justify="between"
        gap={3}
        className="mx-auto w-full max-w-[1440px] px-4 py-2.5 sm:px-6 lg:px-8"
      >
        {/* Left: Brand & Version Tag */}
        <HStack align="center" gap={2} className="min-w-0 shrink-0">
          <HStack
            align="center"
            justify="center"
            className="h-8 w-8 shrink-0 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-surface)]"
          >
            <QuillFeatherMark />
          </HStack>
          <VStack gap={0} className="min-w-0">
            <Text
              weight="semibold"
              size="sm"
              color="primary"
              className="tracking-tight leading-tight whitespace-nowrap"
            >
              Smart Resume AI
            </Text>
            <Text
              type="code"
              size="xsm"
              color="secondary"
              className="font-mono text-[10px] tracking-tight whitespace-nowrap hidden sm:inline"
            >
              v2.6 • Editorial Build • Astryx Standard
            </Text>
          </VStack>
        </HStack>

        {/* Center: Discrete Tabular Navigation */}
        <nav
          aria-label="Editorial workspace navigation"
          className="hidden xl:flex shrink-0 items-stretch border border-[var(--color-border)] rounded-[var(--radius-element)] bg-[var(--color-background-surface)]"
        >
          {NAV_ITEMS.map((item, idx) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectSection(item.id)}
                className={[
                  'px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                  idx > 0 ? 'border-l border-[var(--color-border)]' : '',
                  isActive
                    ? 'bg-[var(--color-background-body)] text-[var(--color-accent)] font-semibold border-b-2 border-b-[var(--color-accent)]'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-background-muted)]',
                ].join(' ')}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: System Status, Docs, Profile, Primary Export CTA */}
        <HStack align="center" gap={2} className="shrink-0">
          <HStack
            align="center"
            gap={1.5}
            className="hidden md:flex pr-1"
          >
            <StatusDot variant="success" label="System Status: Online" />
            <Text size="xsm" color="secondary" className="font-mono text-[11px] whitespace-nowrap">
              System Status: Online
            </Text>
          </HStack>

          <Divider orientation="vertical" className="hidden md:block h-4" />

          <Button
            variant="ghost"
            size="sm"
            label="Documentation"
            onClick={onOpenDocs}
            className="hidden sm:inline-flex text-xs px-2"
          />

          <HStack
            align="center"
            gap={1.5}
            className="hidden lg:flex px-2 py-1 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-surface)]"
          >
            <Text size="xsm" weight="medium" color="primary" className="text-[12px] whitespace-nowrap">
              {userName}
            </Text>
          </HStack>

          <Button
            variant="ink-export"
            size="sm"
            label="Export Validated A4"
            onClick={onOpenExport}
            className="whitespace-nowrap text-xs font-medium"
          />

          <Button
            variant="secondary"
            size="sm"
            isIconOnly
            label="Open navigation menu"
            icon={<Icon icon="menu" size="sm" />}
            onClick={() => setMobileMenuOpen(true)}
            className="xl:hidden"
          />
        </HStack>
      </HStack>

      <Dialog
        isOpen={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        width={360}
      >
        <Layout
          header={
            <DialogHeader
              title="Workspace Navigation"
              onOpenChange={setMobileMenuOpen}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={2}>
                <HStack align="center" gap={2} className="pb-2">
                  <StatusDot variant="success" label="System Status: Online" />
                  <Text size="xsm" color="secondary" className="font-mono">
                    System Status: Online • {userName}
                  </Text>
                </HStack>
                <Divider />
                {NAV_ITEMS.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <Button
                      key={item.id}
                      variant={isActive ? 'primary' : 'secondary'}
                      width="100%"
                      label={item.label}
                      onClick={() => {
                        onSelectSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                    />
                  );
                })}
                <Divider />
                <Button
                  variant="ghost"
                  width="100%"
                  label="Documentation"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenDocs();
                  }}
                />
              </VStack>
            </LayoutContent>
          }
        />
      </Dialog>
    </header>
  );
}
