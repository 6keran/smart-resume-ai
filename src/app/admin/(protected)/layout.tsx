import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { SessionGuardListener } from '@/components/auth/SessionGuardListener';

export const dynamic = 'force-dynamic';

export default async function AdminProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const payload = await getAuthenticatedAdmin();
  if (!payload || payload.role !== 'ADMIN') {
    redirect('/admin/login');
  }

  return (
    <div className="product-shell flex w-full min-h-screen bg-[var(--bg-primary)]">
      <SessionGuardListener mode="admin" />
      <AdminSidebar adminEmail={payload.email} adminRole={payload.role} />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader adminEmail={payload.email} adminRole={payload.role} />
        <main className="flex-1 w-full min-w-0">{children}</main>
      </div>
    </div>
  );
}
