'use client';
import { Button } from '@/components/ui/Button';
export default function CourseError({reset}:{reset:()=>void}) {
  return <section className="space-y-3"><h1>Learning is temporarily unavailable</h1><Button onClick={reset}>Try again</Button></section>;
}
