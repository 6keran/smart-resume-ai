'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookmarkCheck,
  Bot,
  Briefcase,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { AnimatedTabPanel } from '@/components/ui/MotionPrimitives';

interface StageItem {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  description: string;
  href: string;
  ctaText: string;
  icon: React.ElementType;
  highlights: string[];
  badge: string;
}

const STAGES: StageItem[] = [
  {
    id: 'discovery',
    step: '01',
    title: 'Role Discovery',
    subtitle: 'Verified fresher & tech listings',
    description: 'Explore live curated openings with explainable match breakdowns and tech stack alignment before applying.',
    href: '/jobs',
    ctaText: 'Search Roles',
    icon: Briefcase,
    highlights: ['Skill match indicators', 'Direct verified sources', 'Salary & location filters'],
    badge: 'Stage 01 · Discovery',
  },
  {
    id: 'pipeline',
    step: '02',
    title: 'Pipeline Organization',
    subtitle: 'Save & prioritize target companies',
    description: 'Bookmark positions to revisit, compare requirements, and prepare your application package.',
    href: '/dashboard/jobs',
    ctaText: 'View Saved Jobs',
    icon: BookmarkCheck,
    highlights: ['Deadline tracking', 'Requirement comparison', 'Direct apply links'],
    badge: 'Stage 02 · Shortlist',
  },
  {
    id: 'tracking',
    step: '03',
    title: 'Application Tracking',
    subtitle: 'End-to-end recruitment lifecycle',
    description: 'Log every submission with notes, interview dates, and status transitions from Applied to Offer.',
    href: '/dashboard/applications',
    ctaText: 'Open Tracker',
    icon: Send,
    highlights: ['Custom notes & links', 'Status progression', 'Zero data lock-in'],
    badge: 'Stage 03 · Pipeline',
  },
  {
    id: 'interview',
    step: '04',
    title: 'Interview Preparation',
    subtitle: 'Simulated technical & behavioral practice',
    description: 'Rehearse role-specific questions with AI-assisted STAR method feedback and rubric-based scoring.',
    href: '/interview-prep',
    ctaText: 'Start Mock Interview',
    icon: Bot,
    highlights: ['STAR technique critique', 'Instant feedback scoring', 'Role-specific questions'],
    badge: 'Stage 04 · Rehearsal',
  },
];

export default function HorizontalCareerTimeline() {
  const [activeStageId, setActiveStageId] = useState<string>(STAGES[0].id);
  const stage = STAGES.find((item) => item.id === activeStageId) ?? STAGES[0];
  const Icon = stage.icon;

  return (
    <div className="space-y-6">
      <TabList
        role="tablist"
        aria-label="Career pipeline stages"
        value={stage.id}
        onChange={setActiveStageId}
        hasDivider
      >
        {STAGES.map((item) => (
          <Tab
            key={item.id}
            value={item.id}
            label={`${item.step} · ${item.title}`}
            panelId={`pipeline-panel-${item.id}`}
          />
        ))}
      </TabList>

      <AnimatedTabPanel tabKey={stage.id}>
        <article
          id={`pipeline-panel-${stage.id}`}
          role="tabpanel"
          aria-label={stage.title}
          className="rounded-card border border-[var(--color-border-hairline)] bg-[var(--color-bg-subtle-2)] p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--color-border-hairline)]">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-[var(--color-accent-tint)] text-[var(--color-accent)]">
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-h2 font-medium tracking-heading text-[var(--color-text)]">
                  {stage.title}
                </h3>
                <p className="text-small text-[var(--color-text-secondary)]">{stage.subtitle}</p>
              </div>
            </div>
            <span className="font-mono text-caption tabular-nums text-[var(--color-text-tertiary)]">
              {stage.badge}
            </span>
          </div>

          <p className="mt-6 max-w-2xl text-body-lg leading-relaxed text-[var(--color-text-secondary)]">
            {stage.description}
          </p>

          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {stage.highlights.map((highlight) => (
              <li
                key={highlight}
                className="flex items-start gap-2 rounded-control border border-[var(--color-border-hairline)] bg-[var(--color-bg)] px-4 py-3 text-small text-[var(--color-text-secondary)]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-success)]" strokeWidth={1.5} aria-hidden="true" />
                <span>{highlight}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 pt-6 border-t border-[var(--color-border-hairline)]">
            <Link
              href={stage.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-control bg-[var(--color-accent)] px-4 text-body font-medium text-[var(--color-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)]"
            >
              {stage.ctaText}
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </article>
      </AnimatedTabPanel>
    </div>
  );
}
