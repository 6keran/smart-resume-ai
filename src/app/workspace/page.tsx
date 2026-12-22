import React from 'react';
import { getAuthenticatedUser } from '@/lib/userSession';
import { EditorialWorkspace } from '@/components/workspace/EditorialWorkspace';

export const dynamic = 'force-dynamic';

export default async function WorkspacePage() {
  const user = await getAuthenticatedUser().catch(() => null);
  const displayName = user?.name
    ? user.name
        .split(' ')
        .map((part, idx) => (idx === 0 ? part : `${part.charAt(0)}.`))
        .slice(0, 2)
        .join(' ')
    : undefined;

  return <EditorialWorkspace initialUserName={displayName} />;
}
