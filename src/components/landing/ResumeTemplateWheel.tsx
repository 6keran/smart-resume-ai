'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ExternalLink, FileText } from 'lucide-react';
import { AnimatedTabPanel } from '@/components/ui/MotionPrimitives';
import { RESUME_TEMPLATES } from '@/lib/templates';

export default function ResumeTemplateWheel() {
  const templates = RESUME_TEMPLATES.slice(0, 12);
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentTemplate = templates[currentIndex] || templates[0];

  const moveTo = (index: number) => {
    setCurrentIndex((index + templates.length) % templates.length);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      moveTo(currentIndex + 1);
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveTo(currentIndex - 1);
    }
  };

  return (
    <section
      tabIndex={0}
      role="region"
      aria-label="Resume template carousel"
      onKeyDown={handleKeyDown}
      className="overflow-hidden rounded-panel border border-[var(--color-border-hairline)] bg-[var(--color-bg-subtle-2)]"
    >
      <header className="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--color-border-hairline)] px-5 sm:px-6">
        <div>
          <p className="text-body font-medium text-[var(--color-text)]">
            Resume layout library
          </p>
          <p className="text-caption font-mono tabular-nums text-[var(--color-text-tertiary)]">
            {String(currentIndex + 1).padStart(2, '0')} of {String(templates.length).padStart(2, '0')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => moveTo(currentIndex - 1)}
            className="grid h-11 w-11 place-items-center rounded-control border border-[var(--color-border)] bg-[var(--color-bg-subtle-2)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-text)] hover:text-[var(--color-text)]"
            aria-label="Previous template"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => moveTo(currentIndex + 1)}
            className="grid h-11 w-11 place-items-center rounded-control border border-[var(--color-border)] bg-[var(--color-bg-subtle-2)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-text)] hover:text-[var(--color-text)]"
            aria-label="Next template"
          >
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="p-5 sm:p-6">
        <AnimatedTabPanel tabKey={currentTemplate.id}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-stretch">
            <div className="flex flex-col justify-between rounded-card border border-[var(--color-border-hairline)] bg-[var(--color-bg)] p-6">
              <div>
                <span className="inline-flex items-center rounded-control bg-[var(--color-accent-tint)] px-2.5 py-1 text-caption font-medium text-[var(--color-accent)]">
                  {currentTemplate.category}
                </span>
                <h3 className="mt-4 text-h1 font-medium tracking-heading text-[var(--color-text)]">
                  {currentTemplate.name}
                </h3>
                <p className="mt-1.5 text-small font-medium text-[var(--color-accent)]">
                  {currentTemplate.intendedUse}
                </p>
                <p className="mt-4 max-w-xl text-body leading-relaxed text-[var(--color-text-secondary)]">
                  {currentTemplate.description}
                </p>
                <p className="mt-4 font-mono text-caption text-[var(--color-text-tertiary)]">
                  {(currentTemplate.tags || []).slice(0, 4).join(' · ')}
                </p>
              </div>

              <Link
                href="/builder"
                className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 rounded-control bg-[var(--color-accent)] px-4 text-body font-medium text-[var(--color-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)]"
              >
                Preview in Builder
                <ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-card border border-[var(--color-border-hairline)] bg-[var(--color-bg-subtle-2)] p-5" aria-hidden="true">
              <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] pb-3">
                <FileText className="h-4 w-4 text-[var(--color-accent)]" strokeWidth={1.5} />
                <span className="font-mono text-caption text-[var(--color-text-tertiary)]">A4</span>
              </div>
              <div className="mt-5 space-y-5">
                <div>
                  <div className="h-2.5 w-2/3 rounded-sm bg-[var(--color-text)]" />
                  <div className="mt-2 h-1.5 w-2/5 rounded-sm bg-[var(--color-accent)]" />
                </div>
                {['Summary', 'Experience', 'Skills'].map((section, index) => (
                  <div key={section}>
                    <span className="font-mono text-caption text-[var(--color-text-tertiary)]">{section}</span>
                    <div className="mt-2 h-1.5 w-full rounded-sm bg-[var(--color-border-hairline)]" />
                    <div className={`mt-2 h-1.5 rounded-sm bg-[var(--color-border-hairline)] ${index === 1 ? 'w-4/5' : 'w-2/3'}`} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </AnimatedTabPanel>

        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Choose a resume template">
          {templates.map((template, index) => (
            <button
              key={template.id}
              type="button"
              onClick={() => moveTo(index)}
              className={`h-2.5 rounded-full transition-[width,background-color] duration-200 ${
                currentIndex === index ? 'w-7 bg-[var(--color-accent)]' : 'w-2.5 bg-[var(--color-border)] hover:bg-[var(--color-text-tertiary)]'
              }`}
              aria-label={`Show ${template.name} template`}
              aria-current={currentIndex === index ? 'true' : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
