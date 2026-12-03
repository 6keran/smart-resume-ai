export interface ProviderLogoSpec {
  /** Local verified brand asset path under public/, or null when unavailable. */
  src: string | null;
  /** Contrasting neutral pill surface so light-ink or dark-ink official logos always remain legible. */
  surface: 'light' | 'dark';
  /** Accessible initials fallback displayed when no asset is mapped or image loading fails. */
  initials: string;
  /** Short provenance note describing the official origin of the stored logo asset. */
  sourceOrigin: string;
}

const PROVIDER_LOGOS: Record<string, ProviderLogoSpec> = {
  'aicte (via swayam)': {
    src: '/logos/providers/aicte.png',
    surface: 'light',
    initials: 'AI',
    sourceOrigin: 'SWAYAM official National Coordinator mark for AICTE',
  },
  'aicte': {
    src: '/logos/providers/aicte.png',
    surface: 'light',
    initials: 'AI',
    sourceOrigin: 'SWAYAM official National Coordinator mark for AICTE',
  },
  'github': {
    src: '/logos/providers/github.svg',
    surface: 'light',
    initials: 'GH',
    sourceOrigin: 'github.com official Invertocat SVG asset',
  },
  'google skillshop': {
    src: '/logos/providers/google-skillshop.webp',
    surface: 'light',
    initials: 'GS',
    sourceOrigin: 'skillshop.withgoogle.com official Google brand wordmark',
  },
  'great learning academy': {
    src: '/logos/providers/great-learning-academy.svg',
    surface: 'light',
    initials: 'GL',
    sourceOrigin: 'mygreatlearning.com official SVG brand logo',
  },
  'hugging face': {
    src: '/logos/providers/hugging-face.svg',
    surface: 'light',
    initials: 'HF',
    sourceOrigin: 'huggingface.co official noborder SVG emblem',
  },
  'ibm cognitive class': {
    src: '/logos/providers/ibm-cognitive-class.png',
    surface: 'light',
    initials: 'CC',
    sourceOrigin: 'cognitiveclass.ai official CognitveClass.ai header logo',
  },
  'ibm skillsbuild': {
    src: '/logos/providers/ibm-skillsbuild.png',
    surface: 'light',
    initials: 'SB',
    sourceOrigin: 'skillsbuild.org official IBM emblem asset',
  },
  'the linux foundation': {
    src: '/logos/providers/linux-foundation.png',
    surface: 'light',
    initials: 'LF',
    sourceOrigin: 'training.linuxfoundation.org official LF mark',
  },
  'microsoft': {
    src: '/logos/providers/microsoft.png',
    surface: 'light',
    initials: 'MS',
    sourceOrigin: 'microsoft.com / learn.microsoft.com official corporate logo',
  },
  'microsoft learn': {
    src: '/logos/providers/microsoft.png',
    surface: 'light',
    initials: 'ML',
    sourceOrigin: 'learn.microsoft.com official Microsoft corporate logo',
  },
  'mit opencourseware': {
    src: '/logos/providers/mit-ocw.svg',
    surface: 'dark',
    initials: 'MO',
    sourceOrigin: 'ocw.mit.edu official white header SVG wordmark',
  },
  'nptel': {
    src: '/logos/providers/nptel.jpg',
    surface: 'light',
    initials: 'NP',
    sourceOrigin: 'nptel.ac.in official header logo',
  },
  'programming historian': {
    src: '/logos/providers/programming-historian.svg',
    surface: 'light',
    initials: 'PH',
    sourceOrigin: 'programminghistorian.org official SVG emblem',
  },
  'python software foundation': {
    src: '/logos/providers/python-software-foundation.png',
    surface: 'light',
    initials: 'PY',
    sourceOrigin: 'python.org official two-snake Python emblem',
  },
  'saylor academy': {
    src: '/logos/providers/saylor-academy.svg',
    surface: 'light',
    initials: 'SA',
    sourceOrigin: 'saylor.org official SVG crest',
  },
  'simplilearn': {
    src: '/logos/providers/simplilearn.svg',
    surface: 'light',
    initials: 'SL',
    sourceOrigin: 'simplilearn.com official header SVG wordmark',
  },
  'simplilearn skillup': {
    src: '/logos/providers/simplilearn.svg',
    surface: 'light',
    initials: 'SL',
    sourceOrigin: 'simplilearn.com official header SVG wordmark (SkillUp free learning platform)',
  },
  'software carpentry': {
    src: '/logos/providers/software-carpentry.svg',
    surface: 'light',
    initials: 'SC',
    sourceOrigin: 'carpentries/styles official Software Carpentry blue SVG logo',
  },
  'swayam': {
    src: '/logos/providers/swayam.svg',
    surface: 'light',
    initials: 'SW',
    sourceOrigin: 'swayam.gov.in official central SVG logo',
  },
  'university of helsinki': {
    src: '/logos/providers/university-of-helsinki.svg',
    surface: 'light',
    initials: 'UH',
    sourceOrigin: 'fullstackopen.com official University of Helsinki SVG lockup',
  },
  'web.dev (google)': {
    src: '/logos/providers/web-dev.svg',
    surface: 'light',
    initials: 'WD',
    sourceOrigin: 'web.dev official lockup SVG',
  },
  'alison': {
    src: null,
    surface: 'light',
    initials: 'AL',
    sourceOrigin: 'Initials badge for Alison (alison.com)',
  },
  'amazon web services (aws)': {
    src: null,
    surface: 'dark',
    initials: 'AWS',
    sourceOrigin: 'Initials badge for AWS Certification (aws.amazon.com/certification)',
  },
  'comptia': {
    src: null,
    surface: 'light',
    initials: 'CT',
    sourceOrigin: 'Initials badge for CompTIA (comptia.org)',
  },
  'fao elearning academy': {
    src: null,
    surface: 'light',
    initials: 'FAO',
    sourceOrigin: 'Initials badge for UN FAO elearning Academy (elearning.fao.org)',
  },
};

// Monochrome brand marks from the pinned Simple Icons 11.15.0 collection.
const additionalMarks: Record<string, [file: string, initials: string]> = {
  'cisco skills for all': ['cisco', 'CS'],
  'aws skill builder': ['amazonaws', 'AWS'],
  'amazon web services (aws)': ['amazonaws', 'AWS'],
  freecodecamp: ['freecodecamp', 'FC'],
  'kaggle learn': ['kaggle', 'K'],
  coursera: ['coursera', 'C'],
  edx: ['edx', 'edX'],
  udemy: ['udemy', 'U'],
};

export function providerInitials(providerName: string): string {
  const cleaned = providerName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\./g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  const significant = words.filter((w) => !['the', 'of', 'via', 'and', 'for'].includes(w.toLowerCase()));
  const pick = significant.length >= 2 ? significant : words;
  return (pick[0][0] + pick[1][0]).toUpperCase();
}

export function getProviderLogoSpec(providerName: string): ProviderLogoSpec {
  const key = providerName.trim().toLowerCase();
  const mark = additionalMarks[key];
  if (mark) {
    const [name, initials] = mark;
    return { src: '/logos/providers/' + name + '.svg', initials, surface: 'light', sourceOrigin: 'Simple Icons 11.15.0' };
  }
  const known = PROVIDER_LOGOS[key];
  if (known) return known;
  return {
    src: null,
    surface: 'light',
    initials: providerInitials(providerName),
    sourceOrigin: 'Initials fallback (no local logo asset mapped)',
  };
}
