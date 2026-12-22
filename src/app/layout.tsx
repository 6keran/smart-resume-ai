import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Inter, Newsreader } from 'next/font/google';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Script from 'next/script';
import { MotionConfig } from 'framer-motion';
import './globals.css';
import './reference-experience.css';
import '@/astryx-themes';
import { ThemeProvider } from '@/context/ThemeContext';
import { ResumeProvider } from '@/context/ResumeContext';
import { CareerProvider } from '@/context/CareerContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { UserProvider } from '@/components/user/UserContext';
import { AssistantEntry } from '@/components/chat/AssistantEntry';
import { TabSessionGate } from '@/components/auth/TabSessionGate';
import { extractTabIdFromHeaders } from '@/lib/sessionAuth';
import { getAuthenticatedUser } from '@/server/auth/userSession';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const newsreader = Newsreader({
  variable: '--font-serif',
  subsets: ['latin'],
  style: ['normal', 'italic'],
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: 'Smart Resume AI | Turn Your Resume Into Your Next Opportunity',
  description:
    'Structured career workspace for resume building, ATS auditing, skill verification, and application tracking.',
  keywords: [
    'Smart Resume AI',
    'Resume Analyzer',
    'ATS Checker',
    'Resume Builder',
    'Skill Verification',
    'Job Match',
    'Career Intelligence',
  ],
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

function isPublicLayoutPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/admin/login' ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/faq' ||
    pathname === '/analyzer' ||
    pathname === '/resume-analyzer' ||
    pathname === '/ats-score' ||
    pathname === '/workspace' ||
    pathname.startsWith('/skills/certificate/')
  );
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const reqHeaders = await headers();
  const nonce = reqHeaders.get('x-nonce') ?? undefined;
  const pathname = reqHeaders.get('x-sra-pathname') || '/';
  const tabId = extractTabIdFromHeaders(reqHeaders);
  const isProtected = !isPublicLayoutPath(pathname);
  const isAdminProtected = pathname.startsWith('/admin') && pathname !== '/admin/login';

  let needsTabGate = false;
  if (isProtected) {
    if (!tabId) {
      needsTabGate = true;
    } else if (isAdminProtected) {
      const admin = await getAuthenticatedAdmin();
      if (!admin) {
        redirect(`/admin/login?from=${encodeURIComponent(pathname)}`);
      }
    } else {
      const user = await getAuthenticatedUser();
      if (!user) {
        redirect(`/login?from=${encodeURIComponent(pathname)}`);
      }
    }
  }

  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} ${newsreader.variable}`} data-scroll-behavior="smooth" data-tab-login={needsTabGate ? (isAdminProtected ? '/admin/login' : '/login') : undefined} suppressHydrationWarning>
      {pathname === '/ats-score' && (
        <head>
          {/* Listen before React starts, since the failing resource can be a hydration chunk. */}
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `
            window.addEventListener('error', function retryInitialChunk(event) {
              var script = event.target;
              if (!(script instanceof HTMLScriptElement) || !script.src || location.pathname !== '/ats-score') return;
              var url = new URL(script.src);
              if (url.origin !== location.origin || !url.pathname.startsWith('/_next/static/')) return;
              if (document.querySelector('[data-ats-interactive]')) return;
              var navigation = performance.getEntriesByType('navigation')[0];
              if (!navigation || navigation.type === 'reload') return;
              window.removeEventListener('error', retryInitialChunk, true);
              location.reload();
            }, true);
          ` }} />
        </head>
      )}
      <body className="min-h-screen flex bg-[var(--color-bg)] text-[var(--color-text)] antialiased font-sans" suppressHydrationWarning>
        <Script
          id="smart-resume-tab-session-init"
          src="/tab-session-init.js"
          strategy="beforeInteractive"
          nonce={nonce}
        />
        <Script
          id="smart-resume-theme-init"
          src="/theme-init.js"
          strategy="beforeInteractive"
          nonce={nonce}
        />
        <ThemeProvider>
          <MotionConfig reducedMotion="user">
            {needsTabGate ? (
              <TabSessionGate mode={isAdminProtected ? 'admin' : 'user'} />
            ) : (
              <UserProvider>
                <ResumeProvider>
                  <CareerProvider>
                    <div className="product-shell flex w-full min-h-screen relative z-[1]">
                      <Sidebar />
                      <div className="flex-1 flex flex-col min-w-0">
                        <Header />
                        <main className="flex-1 w-full min-w-0">{children}</main>
                      </div>
                    </div>
                    <AssistantEntry />
                  </CareerProvider>
                </ResumeProvider>
              </UserProvider>
            )}
          </MotionConfig>
        </ThemeProvider>
      </body>
    </html>
  );
}
