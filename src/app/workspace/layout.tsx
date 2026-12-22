import type { Metadata } from 'next';
import '@/themes/editorial-workbench/editorial-workbench.css';

export const metadata: Metadata = {
  title: 'Editorial Career Workbench | Smart Resume AI',
  description:
    'Calibrate ATS-parseable A4 resumes with deterministic 92-rule verification, hairline alignment guides, and structured editorial typography.',
};

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
