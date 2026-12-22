import { defineTheme } from '@astryxdesign/core/theme';
import { smartResumeTheme } from '../smart-resume/smart-resume.js';

export const editorialWorkbenchTheme = defineTheme({
  name: 'editorial-workbench',
  extends: smartResumeTheme,
  typography: {
    body: {
      family: 'var(--font-inter)',
      fallbacks: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    heading: {
      family: 'var(--font-serif)',
      fallbacks: 'Georgia, Cambria, "Times New Roman", serif',
    },
    code: {
      family: 'var(--font-geist-mono)',
      fallbacks: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    },
  },
  radius: {
    base: 2,
    multiplier: 1,
  },
  tokens: {
    '--color-background-body': ['#FAF9F5', '#FAF9F5'],
    '--color-background-surface': ['#FFFFFF', '#FFFFFF'],
    '--color-background-card': ['#FFFFFF', '#FFFFFF'],
    '--color-background-popover': ['#FFFFFF', '#FFFFFF'],
    '--color-background-muted': ['#F5F3ED', '#F5F3ED'],
    '--color-background-inverted': ['#141312', '#141312'],
    '--color-text-primary': ['#141312', '#141312'],
    '--color-text-secondary': ['#4A4843', '#4A4843'],
    '--color-text-disabled': ['#737069', '#737069'],
    '--color-text-accent': ['#1D4ED8', '#1D4ED8'],
    '--color-accent': ['#1D4ED8', '#1D4ED8'],
    '--color-accent-muted': ['#EFF4FF', '#EFF4FF'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-icon-accent': ['#1D4ED8', '#1D4ED8'],
    '--color-icon-primary': ['#141312', '#141312'],
    '--color-icon-secondary': ['#4A4843', '#4A4843'],
    '--color-info': ['#1D4ED8', '#1D4ED8'],
    '--color-text-info': ['#1D4ED8', '#1D4ED8'],
    '--color-background-blue': ['#EFF4FF', '#EFF4FF'],
    '--color-border-blue': ['#1D4ED8', '#1D4ED8'],
    '--color-text-blue': ['#1D4ED8', '#1D4ED8'],
    '--color-success': ['#15803D', '#15803D'],
    '--color-text-success': ['#15803D', '#15803D'],
    '--color-background-green': ['#F0F7F2', '#F0F7F2'],
    '--color-border-green': ['#BBDFC7', '#BBDFC7'],
    '--color-text-green': ['#15803D', '#15803D'],
    '--color-warning': ['#B45309', '#B45309'],
    '--color-text-warning': ['#92400E', '#92400E'],
    '--color-background-yellow': ['#FBF6EA', '#FBF6EA'],
    '--color-border-yellow': ['#E6D5A9', '#E6D5A9'],
    '--color-text-yellow': ['#92400E', '#92400E'],
    '--color-error': ['#B91C1C', '#B91C1C'],
    '--color-text-error': ['#B91C1C', '#B91C1C'],
    '--color-background-red': ['#FEF2F2', '#FEF2F2'],
    '--color-border-red': ['#F5C2C2', '#F5C2C2'],
    '--color-text-red': ['#B91C1C', '#B91C1C'],
    '--color-border': ['#E2DFD4', '#E2DFD4'],
    '--color-border-emphasized': ['#CFCAB9', '#CFCAB9'],
    '--color-border-control': ['#C7C2B2', '#C7C2B2'],
    '--radius-none': '0px',
    '--radius-inner': '2px',
    '--radius-element': '4px',
    '--radius-container': '6px',
    '--radius-page': '6px',
    '--shadow-low': '0 0 0 transparent',
    '--shadow-med': ['0 1px 2px rgba(20, 19, 18, 0.04)', '0 1px 2px rgba(20, 19, 18, 0.04)'],
    '--shadow-high': ['0 2px 6px rgba(20, 19, 18, 0.06)', '0 2px 6px rgba(20, 19, 18, 0.06)'],
  },
  components: {
    card: {
      base: {
        borderRadius: '4px',
        boxShadow: 'none',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#E2DFD4',
      },
      'variant:default': {
        backgroundColor: '#FFFFFF',
        borderColor: '#E2DFD4',
      },
      'variant:muted': {
        backgroundColor: '#F5F3ED',
        borderColor: '#E2DFD4',
      },
      'variant:red': {
        backgroundColor: '#FFFFFF',
        borderColor: '#E2DFD4',
      },
      'variant:blue': {
        backgroundColor: '#FFFFFF',
        borderColor: '#1D4ED8',
      },
    },
    button: {
      base: {
        borderRadius: '4px',
        fontFamily: 'var(--font-inter), sans-serif',
        fontWeight: '500',
        boxShadow: 'none',
      },
      'variant:primary': {
        backgroundColor: '#141312',
        color: '#FFFFFF',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#141312',
        ':hover': {
          backgroundColor: '#292724',
          borderColor: '#292724',
        },
      },
      'variant:secondary': {
        backgroundColor: '#FAF9F5',
        color: '#141312',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#E2DFD4',
        ':hover': {
          backgroundColor: '#F5F3ED',
          borderColor: '#CFCAB9',
        },
      },
      'variant:quill-outline': {
        backgroundColor: '#FFFFFF',
        color: '#1D4ED8',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#1D4ED8',
        ':hover': {
          backgroundColor: '#EFF4FF',
          borderColor: '#1E40AF',
          color: '#1E40AF',
        },
      },
      'variant:ink-export': {
        backgroundColor: '#141312',
        color: '#FFFFFF',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#141312',
        borderRadius: '4px',
        paddingInline: '16px',
        paddingBlock: '8px',
        height: 'auto',
        minHeight: '34px',
        ':hover': {
          backgroundColor: '#292724',
          borderColor: '#292724',
        },
      },
    },
    tab: {
      base: {
        borderRadius: '0px',
        fontFamily: 'var(--font-inter), sans-serif',
        fontWeight: '500',
        color: '#4A4843',
      },
      selected: {
        color: '#1D4ED8',
        fontWeight: '600',
      },
    },
    'tab-indicator': {
      selected: {
        backgroundColor: '#1D4ED8',
        height: '2px',
      },
    },
    table: {
      base: {
        borderCollapse: 'collapse',
        backgroundColor: '#FFFFFF',
      },
    },
    'table-header-cell': {
      base: {
        fontFamily: 'var(--font-geist-mono), monospace',
        fontSize: '11px',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: '#4A4843',
        backgroundColor: '#F5F3ED',
        borderBottom: '1px solid #E2DFD4',
      },
    },
    'table-row': {
      base: {
        borderBottom: '1px solid #E2DFD4',
      },
    },
    banner: {
      base: {
        borderRadius: '4px',
        borderWidth: '1px',
        borderStyle: 'solid',
      },
      'status:warning': {
        backgroundColor: '#FBF6EA',
        borderColor: '#E6D5A9',
        color: '#141312',
      },
      'status:success': {
        backgroundColor: '#F0F7F2',
        borderColor: '#BBDFC7',
        color: '#141312',
      },
    },
    dialog: {
      base: {
        borderRadius: '6px',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#E2DFD4',
        backgroundColor: '#FAF9F5',
      },
    },
    text: {
      'color:success': {
        color: '#15803D',
      },
      'color:warning': {
        color: '#B45309',
      },
      'color:error': {
        color: '#B91C1C',
      },
    },
  },
});
