import { SkeletonCard } from '@/components/ui/Skeleton';

export default function LoadingCertificationHub() {
  return <div className="space-y-4" role="status">
    <p className="text-sm text-[var(--text-secondary)]">Loading courses and recommendations…</p>
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <SkeletonCard/><SkeletonCard/><SkeletonCard/>
    </div>
  </div>;
}
