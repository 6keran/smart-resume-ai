'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { firebaseWebConfigured } from '@/lib/firebaseConfig';
import Image from 'next/image';
import {
  User,
  Mail,
  Lock,
  Calendar,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Target,
  Eye,
  EyeOff,
  GraduationCap,
  FolderGit2,
  BookOpen,
  Award,
  Plus,
  Trash2,
  ExternalLink,
  Briefcase,
  Layers,
  ArrowRight,
  LogOut,
} from 'lucide-react';
import { useUserProfile } from '@/components/user/UserContext';
import { ThemeSelector } from '@/components/theme/ThemeSelector';
import { ALL_DISCIPLINES, ALL_SUBJECTS, EDUCATION_LEVELS } from '@/lib/learning/taxonomy';

interface StudentProjectItem {
  id: string;
  title: string;
  description: string;
  role?: string;
  techStack: string[];
  repoUrl?: string;
  liveUrl?: string;
}

export default function UserProfilePage() {
  const { user, refreshUser, logout } = useUserProfile();
  const [activeTab, setActiveTab] = useState<'student' | 'account'>('student');

  // Account / User profile state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password Change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);

  // Student Profile state
  const [institution, setInstitution] = useState('');
  const [degree, setDegree] = useState('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [graduationYear, setGraduationYear] = useState<number>(new Date().getFullYear() + 1);
  const [graduationMonth, setGraduationMonth] = useState('May');
  const [currentSemester, setCurrentSemester] = useState('');
  const [cgpa, setCgpa] = useState('');
  const [studentType, setStudentType] = useState<'college_student' | 'recent_graduate' | 'fresher'>('college_student');
  const [targetRole, setTargetRole] = useState('');
  const [targetWorkType, setTargetWorkType] = useState<'internship' | 'full_time' | 'both'>('both');
  const [preferredLocationsStr, setPreferredLocationsStr] = useState('');
  const [courseworkStr, setCourseworkStr] = useState('');
  const [achievementsStr, setAchievementsStr] = useState('');
  const [educationLevel, setEducationLevel] = useState('undergraduate');
  const [discipline, setDiscipline] = useState('');
  const [subject, setSubject] = useState('');
  const [professionOrIndustry, setProfessionOrIndustry] = useState('');
  const [skillsToDevelopStr, setSkillsToDevelopStr] = useState('');
  const [careerInterestsStr, setCareerInterestsStr] = useState('');
  const [projects, setProjects] = useState<StudentProjectItem[]>([]);
  const [isLoadingStudent, setIsLoadingStudent] = useState(true);
  const [isSavingStudent, setIsSavingStudent] = useState(false);
  const [studentSuccess, setStudentSuccess] = useState<string | null>(null);
  const [studentError, setStudentError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
    }
  }, [user]);

  // Load existing student profile
  useEffect(() => {
    async function loadStudentData() {
      try {
        const res = await fetch('/api/student/profile');
        if (res.ok) {
          const data = await res.json();
          if (data.profile) {
            setInstitution(data.profile.institution || '');
            setDegree(data.profile.degree || '');
            setFieldOfStudy(data.profile.fieldOfStudy || '');
            setGraduationYear(Number(data.profile.graduationYear) || new Date().getFullYear() + 1);
            setGraduationMonth(data.profile.graduationMonth || 'May');
            setCurrentSemester(data.profile.currentSemester || '');
            setCgpa(data.profile.cgpa || '');
            setStudentType(data.profile.studentType || 'college_student');
            setTargetRole(data.profile.targetRole || '');
            setTargetWorkType(data.profile.targetWorkType || 'both');
            setPreferredLocationsStr((data.profile.preferredLocations || []).join(', '));
            setCourseworkStr((data.profile.coursework || []).join(', '));
            setAchievementsStr((data.profile.achievements || []).join(', '));
            setProjects(data.profile.projects || []);
            if (data.profile.preferences) {
              setEducationLevel(data.profile.preferences.educationLevel || 'undergraduate');
              setDiscipline(data.profile.preferences.discipline || '');
              setSubject(data.profile.preferences.subject || '');
              setProfessionOrIndustry(data.profile.preferences.professionOrIndustry || '');
              setSkillsToDevelopStr((data.profile.preferences.skillsToDevelop || []).join(', '));
              setCareerInterestsStr((data.profile.preferences.careerInterests || []).join(', '));
            }
          }
        }
      } catch (err) {
        console.error('Failed to load student profile:', err);
      } finally {
        setIsLoadingStudent(false);
      }
    }
    loadStudentData();
  }, []);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setProfileError('Please enter a valid full name with at least 2 characters.');
      return;
    }

    setIsSavingProfile(true);

    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: user?.authProvider ? undefined : email.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setProfileError(data.message || 'Failed to update profile.');
        setIsSavingProfile(false);
        return;
      }

      setProfileSuccess('Profile information updated successfully.');
      await refreshUser();
    } catch {
      setProfileError('Connection error. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);

    if (!currentPassword) {
      setPassError('Please enter your current password.');
      return;
    }

    if (!newPassword || newPassword.length < 10) {
      setPassError('New password must be at least 10 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError('New password and confirmation do not match.');
      return;
    }

    setIsChangingPass(true);

    try {
      if (firebaseWebConfigured && user?.authProvider === 'password' && user.hasLocalPassword === false && user.email) {
        const firebase = await import('@/lib/firebaseClient');
        try {
          await firebase.changeFirebasePassword(user.email, currentPassword, newPassword);
        } catch (error) {
          setPassError(firebase.firebaseErrorMessage(error));
          return;
        }
      } else {
        const res = await fetch('/api/user/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPassError(data.message || 'Failed to change password.');
          return;
        }
      }

      setPassSuccess('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setPassError('Connection error. Please try again.');
    } finally {
      setIsChangingPass(false);
    }
  };

  const requiresDegreeDetails =
    EDUCATION_LEVELS.find((l) => l.id === educationLevel)?.requiresDegreeDetails ?? true;

  const handleSaveStudentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentError(null);
    setStudentSuccess(null);

    if (requiresDegreeDetails) {
      if (!institution.trim()) {
        setStudentError('Please enter your College or University name.');
        return;
      }
      if (!degree.trim()) {
        setStudentError('Please enter your Degree or Program.');
        return;
      }
      if (!fieldOfStudy.trim()) {
        setStudentError('Please enter your Field of Study / Major.');
        return;
      }
    }

    setIsSavingStudent(true);
    try {
      const payload = {
        institution: institution.trim(),
        degree: degree.trim(),
        fieldOfStudy: fieldOfStudy.trim(),
        graduationYear: requiresDegreeDetails ? Number(graduationYear) : (graduationYear ? Number(graduationYear) : 0),
        graduationMonth: graduationMonth.trim() || null,
        currentSemester: currentSemester.trim() || null,
        cgpa: cgpa.trim() || null,
        studentType,
        targetRole: targetRole.trim(),
        targetWorkType,
        preferredLocations: preferredLocationsStr.split(',').map((s) => s.trim()).filter(Boolean),
        coursework: courseworkStr.split(',').map((s) => s.trim()).filter(Boolean),
        achievements: achievementsStr.split(',').map((s) => s.trim()).filter(Boolean),
        projects,
        noFormalDegree: !requiresDegreeDetails,
        preferences: {
          educationLevel,
          discipline: discipline || null,
          subject: subject || null,
          professionOrIndustry: professionOrIndustry.trim() || null,
          skillsToDevelop: skillsToDevelopStr.split(',').map((s) => s.trim()).filter(Boolean),
          careerInterests: careerInterestsStr.split(',').map((s) => s.trim()).filter(Boolean),
        },
      };

      const res = await fetch('/api/student/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setStudentError(data.message || 'Failed to update student profile.');
        setIsSavingStudent(false);
        return;
      }

      setStudentSuccess('Student career profile saved! Career readiness and job matching models have been updated.');
    } catch {
      setStudentError('Connection error. Please try again.');
    } finally {
      setIsSavingStudent(false);
    }
  };

  const handleAddProject = () => {
    setProjects((prev) => [
      ...prev,
      {
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        description: '',
        techStack: [],
        repoUrl: '',
        liveUrl: '',
      },
    ]);
  };

  const handleRemoveProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const handleUpdateProject = (id: string, field: keyof StudentProjectItem, value: any) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl text-left pb-16">
      {/* Header Banner */}
      <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/20 flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Student Career Center</span>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Student Profile & Career Goals
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Configure your college academic standing, projects, and target role to power AI career readiness.
          </p>
        </div>

        {/* Tab Switcher */}
        <div role="tablist" aria-label="Profile sections" className="flex items-center gap-1.5 p-1 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl self-start sm:self-auto shadow-xs">
          <button
            role="tab"
            aria-selected={activeTab === 'student'}
            type="button"
            onClick={() => setActiveTab('student')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'student'
                ? 'bg-[var(--accent)] text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Student Career Profile</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'account'}
            type="button"
            onClick={() => setActiveTab('account')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'account'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Account & Security</span>
          </button>
        </div>
      </div>

      {activeTab === 'student' ? (
        /* TAB 1: STUDENT CAREER PROFILE */
        <form onSubmit={handleSaveStudentProfile} className="space-y-6">
          {studentSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[var(--color-success)] text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{studentSuccess}</span>
            </div>
          )}

          {studentError && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[var(--color-error)] text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{studentError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Form Fields */}
            <div className="lg:col-span-2 space-y-6">
              {/* Section 1: Academic Standing & Background */}
              <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-color)]">
                  <GraduationCap className="w-4 h-4 text-[var(--accent)]" />
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    1. Education, Discipline &amp; Background
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Education Level / Background
                    </label>
                    <select
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      {EDUCATION_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Academic Discipline / Domain
                    </label>
                    <select
                      value={discipline}
                      onChange={(e) => {
                        setDiscipline(e.target.value);
                        setSubject('');
                      }}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">All / Auto-detect from profile</option>
                      {ALL_DISCIPLINES.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Branch / Subject Area
                    </label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">All branches / subjects</option>
                      {ALL_SUBJECTS.filter((s) => !discipline || s.disciplineId === discipline).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      College / University / Training Institution {requiresDegreeDetails ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={requiresDegreeDetails}
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="e.g. State Institute of Technology or Self-taught"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Degree / Program {requiresDegreeDetails ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={requiresDegreeDetails}
                      value={degree}
                      onChange={(e) => setDegree(e.target.value)}
                      placeholder="e.g. B.Tech, B.Com, MBA, MBBS, Diploma, or None"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Branch / Field of Study {requiresDegreeDetails ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={requiresDegreeDetails}
                      value={fieldOfStudy}
                      onChange={(e) => setFieldOfStudy(e.target.value)}
                      placeholder="e.g. Mechanical Engineering, Finance, Healthcare"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Expected Graduation Year *
                    </label>
                    <select
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      {[2023, 2024, 2025, 2026, 2027, 2028, 2029].map((y) => (
                        <option key={y} value={y}>
                          Class of {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Current Semester / Standing
                    </label>
                    <input
                      type="text"
                      value={currentSemester}
                      onChange={(e) => setCurrentSemester(e.target.value)}
                      placeholder="e.g. 6th Semester or Final Year"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      CGPA / Percentage (Optional)
                    </label>
                    <input
                      type="text"
                      value={cgpa}
                      onChange={(e) => setCgpa(e.target.value)}
                      placeholder="e.g. 3.8 / 4.0 or 8.6 CGPA"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Candidate Type
                    </label>
                    <select
                      value={studentType}
                      onChange={(e) => setStudentType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="college_student">Enrolled College Student</option>
                      <option value="recent_graduate">Recent Graduate (Class of 2024/2025)</option>
                      <option value="fresher">Fresher (Looking for 1st Role)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Career Targets */}
              <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-color)]">
                  <Briefcase className="w-4 h-4 text-[var(--accent)]" />
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    2. Target Role & Opportunity Preferences
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Target Role (Optional — leave blank if undecided)
                    </label>
                    <input
                      type="text"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="e.g. Data Analyst, Mechanical Engineer, Financial Analyst"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Opportunity Type
                    </label>
                    <select
                      value={targetWorkType}
                      onChange={(e) => setTargetWorkType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="both">Both (Internships & Full-Time Fresher)</option>
                      <option value="internship">Internships Only</option>
                      <option value="full_time">Full-Time Fresher Roles Only</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Preferred Work Locations (comma separated)
                    </label>
                    <input
                      type="text"
                      value={preferredLocationsStr}
                      onChange={(e) => setPreferredLocationsStr(e.target.value)}
                      placeholder="e.g. Bangalore, Hyderabad, Pune, Remote"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Profession or Industry
                    </label>
                    <input
                      type="text"
                      value={professionOrIndustry}
                      onChange={(e) => setProfessionOrIndustry(e.target.value)}
                      placeholder="e.g. Manufacturing, Banking, Healthcare, Software"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Skills You Want to Develop (comma separated)
                    </label>
                    <input
                      type="text"
                      value={skillsToDevelopStr}
                      onChange={(e) => setSkillsToDevelopStr(e.target.value)}
                      placeholder="e.g. CAD Modeling, Financial Modeling, Project Management"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Career Interests (comma separated)
                    </label>
                    <input
                      type="text"
                      value={careerInterestsStr}
                      onChange={(e) => setCareerInterestsStr(e.target.value)}
                      placeholder="e.g. Renewable Energy, Clinical Research, Supply Chain, Product Design"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Academic & Capstone Projects */}
              <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="w-4 h-4 text-[var(--accent)]" />
                    <div>
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        3. Capstone & Personal Projects
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Real project code and live demos power your practical competency score.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="btn-secondary btn-sm flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Project</span>
                  </button>
                </div>

                {projects.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-[var(--bg-secondary)] border border-dashed border-[var(--border-color)] text-sm space-y-2">
                    <p className="text-[var(--text-secondary)]">
                      No projects added yet. Freshers with 2+ documented projects score 35% higher in AI career readiness.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddProject}
                      className="btn-primary btn-sm inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add First Project</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {projects.map((proj, idx) => (
                      <div
                        key={proj.id}
                        className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] space-y-3 relative text-sm"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[var(--text-primary)] text-sm">
                            Project #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProject(proj.id)}
                            className="text-red-500 hover:text-red-600 transition-colors p-1 rounded cursor-pointer"
                            title="Remove project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                              Project Title *
                            </label>
                            <input
                              type="text"
                              required
                              value={proj.title}
                              onChange={(e) => handleUpdateProject(proj.id, 'title', e.target.value)}
                              placeholder="e.g. Distributed Task Orchestrator or Smart Healthcare Portal"
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                              Technical Description & Problem Solved *
                            </label>
                            <textarea
                              rows={2}
                              required
                              value={proj.description}
                              onChange={(e) => handleUpdateProject(proj.id, 'description', e.target.value)}
                              placeholder="Describe the architecture, problem solved, and key technical achievements..."
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                              Technologies Used (comma separated)
                            </label>
                            <input
                              type="text"
                              value={proj.techStack.join(', ')}
                              onChange={(e) =>
                                handleUpdateProject(
                                  proj.id,
                                  'techStack',
                                  e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                                )
                              }
                              placeholder="e.g. React, Node.js, PostgreSQL, Docker"
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                              GitHub Repository URL
                            </label>
                            <input
                              type="url"
                              value={proj.repoUrl || ''}
                              onChange={(e) => handleUpdateProject(proj.id, 'repoUrl', e.target.value)}
                              placeholder="https://github.com/your-username/repo"
                              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 4: Coursework & Academic Honors */}
              <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-color)]">
                  <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    4. Relevant Coursework & Academic Honors
                  </h2>
                </div>

                <div className="space-y-4 text-sm">
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Core Computer Science / Engineering Coursework (comma separated)
                    </label>
                    <input
                      type="text"
                      value={courseworkStr}
                      onChange={(e) => setCourseworkStr(e.target.value)}
                      placeholder="e.g. Data Structures & Algorithms, DBMS, Operating Systems, Computer Networks"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Academic Honors, Hackathons & Awards (comma separated)
                    </label>
                    <input
                      type="text"
                      value={achievementsStr}
                      onChange={(e) => setAchievementsStr(e.target.value)}
                      placeholder="e.g. Hackathon Finalist 2025, Dean's Honor Roll, ACM Student Chapter Lead"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>

              {/* Submit CTA */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSavingStudent}
                  className="btn-primary btn-md flex items-center gap-2 text-sm font-semibold cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {isSavingStudent ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Student Profile...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Student Career Profile</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Column: AI Ecosystem Quick Links & Summary */}
            <div className="space-y-6">
              <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm text-sm">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-color)]">
                  <Target className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-bold text-[var(--text-primary)]">Career Intelligence</h3>
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Your academic profile directly calibrates our 4-quadrant readiness engine:
                </p>
                <ul className="space-y-2 text-[var(--text-secondary)] text-sm">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <span><strong>Technical Skills</strong> verified via proctored assessments.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <span><strong>Project Evidence</strong> evaluated from GitHub & demo links.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <span><strong>ATS Resume</strong> scored for entry-level hiring criteria.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <span><strong>Mock Interviews</strong> targeted to {targetRole}.</span>
                  </li>
                </ul>

                <div className="pt-3 border-t border-[var(--border-color)] space-y-2">
                  <Link
                    href="/dashboard/tools/guidance"
                    className="w-full flex items-center justify-between p-2.5 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--accent)]/10 text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors font-semibold text-sm"
                  >
                    <span>View Career Studio</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/dashboard/tools/jobs"
                    className="w-full flex items-center justify-between p-2.5 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--accent)]/10 text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors font-semibold text-sm"
                  >
                    <span>Browse Fresher & Internship Jobs</span>
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* TAB 2: ACCOUNT & SECURITY SETTINGS */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Account Overview Card */}
          <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-6 h-fit shadow-sm">
            <div className="text-center space-y-3">
              <div className="relative w-16 h-16 overflow-hidden rounded-2xl bg-[var(--accent)] text-white font-bold text-xl flex items-center justify-center mx-auto shadow-sm">
                {name ? name.charAt(0).toUpperCase() : 'U'}
                {user?.photoUrl && (
                  <Image
                    key={user.photoUrl}
                    src={user.photoUrl}
                    alt=""
                    width={64}
                    height={64}
                    unoptimized
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={event => { event.currentTarget.hidden = true; }}
                  />
                )}
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)] truncate">
                  {name || 'Candidate User'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {email || 'No email provided'}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/20 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{user?.role === 'ADMIN' ? 'Administrator' : 'Student / Fresher Account'}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-color)] space-y-3 text-sm">
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>Account Created</span>
                </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Active'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>Session Status</span>
                </span>
                <span className="font-semibold text-[var(--color-success)]">
                  Active Now
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-color)]">
              <ThemeSelector />
            </div>
            <button type="button" onClick={logout} className="btn-secondary flex w-full items-center justify-center gap-2 py-2 text-sm">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>

          {/* Right 2 Columns: Forms */}
          <div className="lg:col-span-2 space-y-6">
            {/* Personal Info Form */}
            <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-color)]">
                <User className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">Personal Details</h2>
              </div>

              {profileSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[var(--color-success)] text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              {profileError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[var(--color-error)] text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="space-y-4 text-sm">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      id="profileName"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Alex Rivera"
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      id="profileEmail"
                      type="email"
                      value={email}
                      readOnly={Boolean(user?.authProvider)}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex.rivera@university.edu"
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="btn-primary btn-sm flex items-center gap-1.5 text-xs sm:text-sm font-semibold cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isSavingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Personal Info</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Change Password Form */}
            <div className="reference-panel bg-white rounded-2xl border border-[var(--border-color)] p-6 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-color)]">
                <Lock className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Security & Password</h2>
              </div>

              {passSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[var(--color-success)] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{passSuccess}</span>
                </div>
              )}

              {passError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[var(--color-error)] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{passError}</span>
                </div>
              )}

              {user?.authProvider === 'google.com' && user.hasLocalPassword === false ? (
                <p className="text-sm text-[var(--text-secondary)]">Manage your password in your Google Account.</p>
              ) : (
              <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                    Current Password *
                  </label>
                  <div className="relative">
                    <input
                      id="currentPassword"
                      type={showCurrentPassword ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      id="toggle-current-password"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowCurrentPassword((prev) => !prev);
                      }}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded z-10"
                      aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                    >
                      {showCurrentPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      New Password *
                    </label>
                    <div className="relative">
                      <input
                        id="newPassword"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 10 characters"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        id="toggle-new-password"
                        onClick={(e) => {
                          e.preventDefault();
                          setShowNewPassword((prev) => !prev);
                        }}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded z-10"
                        aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      >
                        {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1.5">
                      Confirm New Password *
                    </label>
                    <div className="relative">
                      <input
                        id="confirmNewPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        id="toggle-confirm-new-password"
                        onClick={(e) => {
                          e.preventDefault();
                          setShowConfirmPassword((prev) => !prev);
                        }}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded z-10"
                        aria-label={showConfirmPassword ? 'Hide confirm new password' : 'Show confirm new password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isChangingPass}
                    className="btn-primary btn-sm flex items-center gap-1.5 text-xs font-semibold cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isChangingPass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Change Password</span>
                  </button>
                </div>
              </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
