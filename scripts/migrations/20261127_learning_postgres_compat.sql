-- PostgreSQL only. Apply after the existing application tables have been created.
-- Older installations required a provider ID and URL even for manually saved jobs.
ALTER TABLE job_applications
  ALTER COLUMN job_id DROP NOT NULL,
  ALTER COLUMN job_url DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS source TEXT,
  ADD COLUMN IF NOT EXISTS applied_at TEXT,
  ADD COLUMN IF NOT EXISTS description_snippet TEXT,
  ADD COLUMN IF NOT EXISTS salary TEXT;

ALTER TABLE resumes ADD COLUMN IF NOT EXISTS is_active INTEGER DEFAULT 0;

-- Recognize the original PostgreSQL seed by its complete published definition.
-- Its ID is referenced by course_progress. Keep that ID and any local edits.
UPDATE courses
SET slug = 'tech-interview-ats-strategy',
    title = 'Technical Interview & ATS Optimization Strategy',
    category = 'Career Prep',
    description = 'Proven strategies for resume keyword optimization, behavioral interview storytelling, and technical rounds.'
WHERE id = 'crs_tech_interview_ats' AND slug = 'tech-interview-ats-prep'
  AND title = 'Technical Interview & ATS Strategy Bootcamp' AND category = 'Career Strategy'
  AND description = 'Ace technical hiring screens, behavioral interviews, coding challenges, and ATS optimization.'
  AND total_lessons = 6 AND duration_minutes = 180 AND level = 'All Levels'
  AND NOT EXISTS (SELECT 1 FROM courses WHERE slug = 'tech-interview-ats-strategy' AND id <> 'crs_tech_interview_ats');
