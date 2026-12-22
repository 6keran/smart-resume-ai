'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

interface ScoreRingProps {
  score: number;
  maxScore?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  subLabel?: string;
  showPercentage?: boolean;
  className?: string;
}

export function ScoreRing({
  score,
  maxScore = 100,
  size = 120,
  strokeWidth = 9,
  label,
  subLabel,
  showPercentage = false,
  className = '',
}: ScoreRingProps) {
  const prefersReduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => true);
  const [animatedScore, setAnimatedScore] = useState(() => (prefersReduced ? score : 0));

  useEffect(() => {
    if (prefersReduced) {
      setAnimatedScore(score);
      return;
    }

    let animFrame = 0;
    const startVal = 0;
    const endVal = score;
    const durationMs = 500;
    const startTime = performance.now();

    const update = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        animFrame = requestAnimationFrame(update);
      }
    };

    animFrame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animFrame);
  }, [score, prefersReduced]);

  const currentScore = prefersReduced ? score : animatedScore;
  const percentage = Math.min(Math.max((currentScore / maxScore) * 100, 0), 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const getColor = () => {
    if (score >= 80) return { stroke: 'var(--color-success)', text: 'text-[var(--color-success)]' };
    if (score >= 60) return { stroke: 'var(--color-warning)', text: 'text-[var(--color-warning)]' };
    return { stroke: 'var(--color-danger)', text: 'text-[var(--color-danger)]' };
  };

  const { stroke, text } = getColor();

  return (
    <div className={`relative inline-flex flex-col items-center justify-center ${className}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--color-border-hairline)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
          <span className={`font-semibold tabular-nums tracking-tight ${size > 100 ? 'text-3xl' : 'text-xl'} ${text}`}>
            {Math.round(currentScore)}
            {showPercentage && <span className="text-sm font-normal">%</span>}
          </span>
          {subLabel && (
            <span className="text-caption font-medium text-[var(--color-text-secondary)]">
              {subLabel}
            </span>
          )}
        </div>
      </div>

      {label && (
        <span className="mt-2 text-caption font-medium text-[var(--color-text)]">
          {label}
        </span>
      )}
    </div>
  );
}
