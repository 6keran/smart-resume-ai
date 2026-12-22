'use client';

import Link from 'next/link';
import { ArrowRight, Check, FileText, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useInView } from 'framer-motion';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import {
  AnimatedTabPanel,
  ScrollReveal,
  StaggerChild,
  StaggerGroup,
} from '@/components/ui/MotionPrimitives';
import {
  LANDING_EXAMPLE_CANDIDATE,
  LANDING_UPLOAD_FORMATS,
  type LandingAtsExampleData,
  type LandingScoredExample,
} from '../landingExampleData';
import styles from '../ProfessionalLandingPage.module.css';

const INPUT_METHODS = [...LANDING_UPLOAD_FORMATS, 'Paste text'];
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeToReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener('change', onChange);
  return () => mediaQuery.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot() {
  return true;
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot,
  );
}

interface LandingHeroProps {
  atsExample: LandingAtsExampleData;
}

function scoreWeightLabel(weight: number): string {
  return `${Math.round(weight * 100)}% weight`;
}

export function LandingHero({ atsExample }: LandingHeroProps) {
  const [activeExampleId, setActiveExampleId] = useState<LandingScoredExample['id']>('before');
  const [isPlaying, setIsPlaying] = useState(true);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const stageViewportRef = useMemo(() => ({ current: stageElement }), [stageElement]);
  const stageVisible = useInView(stageViewportRef, { amount: 0.12 });

  useEffect(() => {
    if (atsExample.status !== 'ready' || !isPlaying || prefersReducedMotion || !stageVisible) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setActiveExampleId((current) => (current === 'before' ? 'after' : 'before'));
      }
    }, 5200);

    return () => window.clearInterval(timer);
  }, [atsExample, isPlaying, prefersReducedMotion, stageVisible]);

  const selectExample = (id: string) => {
    if (id === 'before' || id === 'after') {
      setActiveExampleId(id);
      setIsPlaying(false);
    }
  };

  const activeExample = atsExample.status === 'ready'
    ? atsExample.examples.find((example) => example.id === activeExampleId) ?? atsExample.examples[0]
    : null;
  const unavailableMessage = atsExample.status === 'unavailable' ? atsExample.message : '';

  return (
    <section className={styles.landingHero} aria-labelledby="landing-hero-title">
      <div className={styles.landingContainer}>
        <div className={styles.heroGrid}>
          <StaggerGroup hero className={styles.heroMessage}>
            <StaggerChild>
              <p className={styles.heroKicker}>Resume builder and ATS checker for students and job seekers</p>
            </StaggerChild>
            <StaggerChild>
              <h1 id="landing-hero-title" className={styles.newHeroTitle}>
                Build a resume for the job you want. <span>Know how it will be read.</span>
              </h1>
            </StaggerChild>
            <StaggerChild>
              <p className={styles.newHeroCopy}>
                Pick a target role, build or upload your resume, and get a repeatable ATS score with a clear breakdown. AI suggests improvements designed to preserve the facts you provide.
              </p>
            </StaggerChild>
            <StaggerChild>
              <div className={styles.newHeroActions}>
                <Link href="/builder" className={styles.heroPrimaryButton}>
                  Create your resume
                  <ArrowRight strokeWidth={1.5} aria-hidden="true" />
                </Link>
                <Link href="/ats-score" className={styles.heroSecondaryButton}>
                  Check your ATS score
                </Link>
              </div>
            </StaggerChild>
            <StaggerChild>
              <p className={styles.heroNote}>
                <Check strokeWidth={1.5} aria-hidden="true" />
                The ATS check works without an account, with limited scans
              </p>
            </StaggerChild>
            <StaggerChild>
              <div className={styles.inputMethods} aria-label="Supported resume input methods">
                <span>Accepted formats:</span>
                <span>{INPUT_METHODS.join(' · ')}</span>
              </div>
            </StaggerChild>
          </StaggerGroup>

          <ScrollReveal delay={0.06} className={styles.heroDemoWrap}>
            <div
              ref={setStageElement}
              className={styles.heroDemo}
              data-playing={isPlaying && stageVisible && !prefersReducedMotion}
              aria-label="Example resume score timeline"
            >
              <div className={styles.heroDemoBar}>
                <span className={styles.exampleLabel}>Example data · scored by the live rules engine</span>
                {!prefersReducedMotion && (
                  <button
                    type="button"
                    className={styles.heroTimelinePlayback}
                    aria-label={isPlaying ? 'Pause example timeline' : 'Play example timeline'}
                    onClick={() => setIsPlaying((current) => !current)}
                  >
                    {isPlaying ? <Pause strokeWidth={1.5} aria-hidden="true" /> : <Play strokeWidth={1.5} aria-hidden="true" />}
                  </button>
                )}
              </div>

              {atsExample.status === 'ready' && activeExample ? (
                <>
                  <div className={styles.heroTimelineHeader}>
                    <TabList
                      role="tablist"
                      aria-label="Example resume version"
                      value={activeExample.id}
                      onChange={selectExample}
                      hasDivider
                      layout="fill"
                      overflow="visible"
                      onKeyDown={(event) => {
                        if (
                          event.key === 'ArrowRight' ||
                          event.key === 'ArrowLeft' ||
                          event.key === 'Home' ||
                          event.key === 'End'
                        ) {
                          window.requestAnimationFrame(() => {
                            const focused = document.activeElement?.getAttribute('data-tab-value');
                            if (focused === 'before' || focused === 'after') {
                              selectExample(focused);
                            }
                          });
                        }
                      }}
                    >
                      {atsExample.examples.map((example) => (
                        <Tab
                          key={example.id}
                          value={example.id}
                          label={example.label}
                          panelId={`hero-example-panel-${example.id}`}
                        />
                      ))}
                    </TabList>
                    <p className={styles.heroTimelineCaption}>{activeExample.description}</p>
                  </div>

                  <AnimatedTabPanel tabKey={activeExample.id} className={styles.heroTimelineAnimation}>
                    <div
                      id={`hero-example-panel-${activeExample.id}`}
                      role="tabpanel"
                      aria-label={`${activeExample.label} draft preview`}
                      className={styles.heroTimelinePanel}
                    >
                      <article className={styles.exampleResume}>
                        <header>
                          <span aria-hidden="true"><FileText strokeWidth={1.5} /></span>
                          <div>
                            <h2>{LANDING_EXAMPLE_CANDIDATE.name}</h2>
                            <p>{LANDING_EXAMPLE_CANDIDATE.role} · {activeExample.label} draft</p>
                          </div>
                        </header>
                        <pre className={styles.exampleResumeText}>{activeExample.text}</pre>
                      </article>

                      <aside className={styles.exampleScoreCard}>
                        <div className={styles.exampleScoreHeader}>
                          <div>
                            <span>ATS breakdown</span>
                            <strong>Four fixed parts</strong>
                          </div>
                          <span className={styles.exampleScoreBadge}>Rules</span>
                        </div>
                        <div
                          className={styles.exampleOverallScore}
                          aria-label={`${activeExample.label} overall ATS score ${activeExample.overallScore} out of 100`}
                        >
                          <span>Overall score</span>
                          <strong className="tabular-nums">{activeExample.overallScore}<small>/100</small></strong>
                        </div>
                        <div className={styles.exampleScores}>
                          {activeExample.parts.map((part) => (
                            <div key={part.key} className={styles.exampleScoreRow}>
                              <div>
                                <span>{part.label}</span>
                                <span className="tabular-nums">{scoreWeightLabel(part.weight)}</span>
                              </div>
                              <div
                                className={styles.exampleScoreTrack}
                                role="progressbar"
                                aria-label={`${part.label} score`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={part.score}
                              >
                                <span style={{ width: `${part.score}%` }} />
                              </div>
                              <strong className="tabular-nums">{part.score}</strong>
                            </div>
                          ))}
                        </div>
                        <p>The same resume and inputs produce the same score.</p>
                      </aside>
                    </div>
                  </AnimatedTabPanel>
                </>
              ) : (
                <div className={styles.scoreUnavailable} role="status">
                  <strong>Example score unavailable</strong>
                  <p>{unavailableMessage}</p>
                </div>
              )}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
