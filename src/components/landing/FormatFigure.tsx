'use client';

import React, { useSyncExternalStore } from 'react';
import { Format } from '@lucasmarkes/hairline/react';
import styles from './ProfessionalLandingPage.module.css';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const DESKTOP_POINTER_QUERY = '(min-width: 768px)';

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

function StaticFormatDiagram() {
  return (
    <svg
      viewBox="0 0 320 220"
      width="320"
      height="220"
      className={styles.formatStaticSvg}
      role="img"
      aria-label="Diagram showing structured resume sections aligned to clean horizontal baselines"
    >
      <rect x="24" y="18" width="272" height="184" rx="8" fill="#ffffff" stroke="#e6e3db" strokeWidth="1" />
      <line x1="48" y1="46" x2="152" y2="46" stroke="#171717" strokeWidth="2" strokeLinecap="round" />
      <line x1="48" y1="60" x2="112" y2="60" stroke="#1d4ed8" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="48" y1="80" x2="272" y2="80" stroke="#e6e3db" strokeWidth="1" />
      <line x1="48" y1="98" x2="248" y2="98" stroke="#525252" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="48" y1="114" x2="262" y2="114" stroke="#666470" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="48" y1="130" x2="220" y2="130" stroke="#666470" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="48" y1="150" x2="272" y2="150" stroke="#e6e3db" strokeWidth="1" />
      <line x1="48" y1="168" x2="236" y2="168" stroke="#525252" strokeWidth="1.25" strokeLinecap="round" />
      <line x1="48" y1="184" x2="196" y2="184" stroke="#666470" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Interactive Hairline Format figure illustrating how messy draft lines snap
 * square into an ATS-readable structure. Falls back to a static SVG on
 * mobile viewports and whenever prefers-reduced-motion is enabled.
 */
export function FormatFigure() {
  const prefersReduced = useSyncExternalStore(
    subscribeMedia(REDUCED_MOTION_QUERY),
    getMatches(REDUCED_MOTION_QUERY),
    () => true
  );
  const isDesktop = useSyncExternalStore(
    subscribeMedia(DESKTOP_POINTER_QUERY),
    getMatches(DESKTOP_POINTER_QUERY),
    () => false
  );

  const showInteractive = isDesktop && !prefersReduced;

  return (
    <figure className={styles.formatFigure}>
      <div className={styles.formatStage}>
        {showInteractive ? (
          <Format
            className={styles.formatCanvas}
            intensity={0.55}
            theme="light"
            label="Interactive diagram of crooked resume draft lines snapping into aligned rows"
          />
        ) : (
          <StaticFormatDiagram />
        )}
      </div>
      <figcaption className={styles.formatCaption}>
        {showInteractive
          ? 'Move across the sheet to align draft lines into a consistent hierarchy.'
          : 'Structured sections keep headings, dates, and bullets parseable.'}
      </figcaption>
    </figure>
  );
}
