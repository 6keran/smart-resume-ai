'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';
import { workspaceHref } from '@/lib/dashboardRoutes';

export default function WorkspaceLink({ href, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const pathname = usePathname();
  return <Link {...props} href={workspaceHref(pathname, href)} />;
}
