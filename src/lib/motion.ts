'use client';

import type { Variants, Transition } from 'framer-motion';

// ─── Unified easing curve (Unslop motion token) ──────────────────────
export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  outQuint: [0.22, 1, 0.36, 1] as const,
  inOut: [0.22, 1, 0.36, 1] as const,
  spring: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
  gentleSpring: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
};

// ─── Duration tokens (seconds) ──────────────────────────────────────
export const duration = {
  micro: 0.14,
  fast: 0.18,
  normal: 0.22,
  panel: 0.2,
  dialog: 0.2,
  drawer: 0.24,
  slow: 0.32,
  hero: 0.36,
  stagger: 0.045,
  heroStagger: 0.05,
};

// ─── Shared transition presets ──────────────────────────────────────
export const transition = {
  default: { duration: duration.normal, ease: ease.out } as Transition,
  micro: { duration: duration.micro, ease: ease.out } as Transition,
  fast: { duration: duration.fast, ease: ease.out } as Transition,
  slow: { duration: duration.slow, ease: ease.out } as Transition,
  hero: { duration: duration.hero, ease: ease.out } as Transition,
  spring: ease.spring as Transition,
  gentleSpring: ease.gentleSpring as Transition,
};

// ─── Variant factories ──────────────────────────────────────────────

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: transition.default,
  },
};

export const fadeDown: Variants = {
  hidden: { opacity: 0, y: -8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: transition.default,
  },
};

export const fadeLeft: Variants = {
  hidden: { opacity: 0, x: -10 },
  visible: {
    opacity: 1,
    x: 0,
    transition: transition.default,
  },
};

export const fadeRight: Variants = {
  hidden: { opacity: 0, x: 10 },
  visible: {
    opacity: 1,
    x: 0,
    transition: transition.default,
  },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: duration.dialog, ease: ease.out },
  },
  exit: {
    opacity: 0,
    transition: { duration: duration.micro, ease: ease.out },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: duration.stagger,
      delayChildren: 0.04,
    },
  },
};

export const heroStagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: duration.heroStagger,
      delayChildren: 0.04,
    },
  },
};

export const featureListStagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: duration.stagger,
      delayChildren: 0.08,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: transition.default,
  },
};

export const featureCardItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: transition.default,
  },
};

/** Subtle card press without scale-up on hover */
export const cardHover: Variants = {
  rest: { scale: 1 },
  hover: {
    scale: 1,
    transition: transition.micro,
  },
  tap: {
    scale: 0.985,
    transition: { duration: 0.08, ease: ease.out },
  },
};

export const buttonPress: Variants = {
  rest: { scale: 1 },
  hover: {
    scale: 1,
    transition: transition.micro,
  },
  tap: {
    scale: 0.98,
    transition: { duration: 0.08, ease: ease.out },
  },
};

export const drawerLeft: Variants = {
  hidden: { x: '-100%', opacity: 0 },
  visible: {
    x: 0,
    opacity: 1,
    transition: { duration: duration.drawer, ease: ease.out },
  },
  exit: {
    x: '-100%',
    opacity: 0,
    transition: { duration: duration.fast, ease: ease.out },
  },
};

export const drawerRight: Variants = {
  hidden: { x: '100%', opacity: 0 },
  visible: {
    x: 0,
    opacity: 1,
    transition: { duration: duration.drawer, ease: ease.out },
  },
  exit: {
    x: '100%',
    opacity: 0,
    transition: { duration: duration.fast, ease: ease.out },
  },
};

export const overlay: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: duration.fast, ease: ease.out } },
  exit: { opacity: 0, transition: { duration: duration.micro, ease: ease.out } },
};

export const tabPanel: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: duration.panel, ease: ease.out },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: duration.micro, ease: ease.out },
  },
};

export const ambientBreathing: Variants = {
  animate: {
    opacity: 1,
    scale: 1,
  },
};

export const gaugeDraw: Variants = {
  hidden: { strokeDashoffset: 201 },
  visible: {
    strokeDashoffset: 16,
    transition: { duration: 0.48, delay: 0.15, ease: ease.out },
  },
};

export const numberSpring = {
  duration: 0.35,
  ease: ease.out,
};

export const tooltip: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 4 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.14, ease: ease.out },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.08, ease: ease.out },
  },
};

export function getReducedMotionVariants(variants: Variants): Variants {
  const reduced: Variants = {};
  for (const key of Object.keys(variants)) {
    const isHiddenOrExit = key === 'hidden' || key === 'exit';
    reduced[key] = {
      opacity: isHiddenOrExit ? 0 : 1,
      y: 0,
      x: 0,
      scale: 1,
      strokeDashoffset: 16,
      transition: { duration: 0 },
    };
  }
  return reduced;
}
