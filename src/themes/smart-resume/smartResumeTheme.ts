import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

export const smartResumeTheme = defineTheme({
  name: 'smart-resume',
  extends: neutralTheme,
  typography: {
    body: {
      family: 'var(--font-inter)',
      fallbacks: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    heading: {
      family: 'var(--font-inter)',
      fallbacks: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    code: {
      family: 'var(--font-geist-mono)',
      fallbacks: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    },
  },
  radius: {
    base: 4,
    multiplier: 1,
  },
  motion: {
    character: 'crisp',
    fast: 150,
    medium: 240,
    ratio: 0.75,
  },
  tokens: {
    '--color-background-body': ['#f7f6f2', '#141415'],
    '--color-background-surface': ['#ffffff', '#19191b'],
    '--color-background-card': ['#ffffff', '#19191b'],
    '--color-background-popover': ['#ffffff', '#19191b'],
    '--color-background-muted': ['#f0eee8', '#232325'],
    '--color-background-inverted': ['#171717', '#ededed'],
    '--color-text-primary': ['#171717', '#ededed'],
    '--color-text-secondary': ['#525252', '#a1a1a6'],
    '--color-text-disabled': ['#666470', '#85858b'],
    '--color-text-accent': ['#1e40af', '#93c5fd'],
    '--color-accent': ['#1d4ed8', '#3b82f6'],
    '--color-accent-muted': ['#dbeafe', '#1e3a8a'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-icon-accent': ['#1d4ed8', '#60a5fa'],
    '--color-info': ['#1d4ed8', '#60a5fa'],
    '--color-text-info': ['#1e40af', '#93c5fd'],
    '--color-success': ['#15803d', '#4cc38a'],
    '--color-text-success': ['#15803d', '#4cc38a'],
    '--color-warning': ['#a16207', '#eab308'],
    '--color-text-warning': ['#92400e', '#facc15'],
    '--color-error': ['#dc2626', '#e5484d'],
    '--color-text-error': ['#b91c1c', '#f87171'],
    '--color-border': ['#e6e3db', '#ffffff14'],
    '--color-border-emphasized': ['#cbc7bd', '#ffffff29'],
    '--color-border-control': ['#6b6875', '#85858b'],
    '--shadow-low': ['0 1px 2px rgba(23, 23, 23, 0.05)', '0 1px 2px rgba(0, 0, 0, 0.25)'],
    '--shadow-med': ['0 8px 24px rgba(23, 23, 23, 0.08)', '0 8px 24px rgba(0, 0, 0, 0.45)'],
    '--shadow-high': ['0 16px 40px rgba(23, 23, 23, 0.12)', '0 16px 40px rgba(0, 0, 0, 0.6)'],
    '--ease-standard': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-entrance': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-move': 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
});
