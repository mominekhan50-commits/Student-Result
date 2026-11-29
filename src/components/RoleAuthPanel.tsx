import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { AuthSessionUser, Language, SubjectTeacher, UserRole } from '../types/result';

interface AuthStatusResponse {
  mainAdminClaimed: boolean;
  schoolAdminClaimed: boolean;
  envMainAdminConfigured: boolean;
  teachersStatus: Array<{ id: string; username: string; hasPassword: boolean }>;
}

interface RoleAuthPanelProps {
  lang: Language;
  allowedRoles: UserRole[];
  teachers: SubjectTeacher[];
  defaultRole?: UserRole;
  controlledRole?: UserRole;
  onRoleChange?: (role: UserRole) => void;
  fullWidth?: boolean;
  onAuthenticated: (token: string, user: AuthSessionUser) => void;
}

export const RoleAuthPanel: React.FC<RoleAuthPanelProps> = ({
  lang,
  allowedRoles,
  teachers,
  defaultRole,
  controlledRole,
  onRoleChange,
  fullWidth = false,
  onAuthenticated,
}) => {
  const isBn = lang === 'bn';
  const [internalRole, setInternalRole] = useState<UserRole>(defaultRole || allowedRoles[0]);
  const selectedRole = controlledRole || internalRole;
  const setSelectedRole = (next: UserRole) => {
    setInternalRole(next);
    if (onRoleChange) onRoleChange(next);
  };
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);

  const subjectTeachers = useMemo(
    () => teachers.filter((t) => t.role !== 'school_admin'),
    [teachers]
  );
  const customHeads = useMemo(
    () => teachers.filter((t) => t.role === 'school_admin'),
    [teachers]
  );

  const [username, setUsername] = useState(subjectTeachers[0]?.username || '');
  const [headUsername, setHeadUsername] = useState(''); // '' = Primary School Head
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!subjectTeachers.some((t) => t.username === username)) {
      setUsername(subjectTeachers[0]?.username || '');
    }
  }, [subjectTeachers, username]);

  const isClaimMode =
    (selectedRole === 'main_admin' && status && !status.mainAdminClaimed) ||
    (selectedRole === 'school_admin' && status && !status.schoolAdminClaimed);

  const teacherEmpty = selectedRole === 'teacher' && subjectTeachers.length === 0;

  const selectedTeacherHasPassword =
    selectedRole === 'teacher' &&
    status?.teachersStatus.find((t) => t.username === username)?.hasPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (teacherEmpty) return;
    setError(null);
    setLoading(true);
    try {
      const endpoint = isClaimMode ? '/api/auth/claim' : '/api/auth/login';
      const body = isClaimMode
        ? {
            role: selectedRole,
            displayName: displayName.trim() || undefined,
            password,
          }
        : {
            role: selectedRole,
            username:
              selectedRole === 'teacher'
                ? username
                : selectedRole === 'school_admin' && headUsername
                  ? headUsername
                  : undefined,
            password,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isBn ? 'লগইন ব্যর্থ হয়েছে' : 'Authentication failed'));
        return;
      }
      setPassword('');
      onAuthenticated(data.token, data.user);
    } catch {
      setError(
        isBn
          ? 'সার্ভারের সাথে সংযোগ পাওয়া যায়নি (অনলাইন সংযোগ পরীক্ষা করুন)'
          : 'Could not reach server for authentication'
      );
    } finally {
      setLoading(false);
    }
  };

  const roleLabel = (r: UserRole) => {
    if (r === 'teacher') return isBn ? 'বিষয় শিক্ষক (স্যার)' : 'Subject Teacher';
    if (r === 'school_admin') return isBn ? 'প্রধান শিক্ষক / স্কুল অ্যাডমিন' : 'School Head / Admin';
    return isBn ? 'মেইন অ্যাডমিন (মালিক)' : 'Main Admin (Owner)';
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-6 sm:p-8 ${
        fullWidth ? 'w-full' : 'max-w-xl mx-auto'
      }`}
    >
      <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
        <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
          {isClaimMode ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isClaimMode
              ? isBn
                ? 'আপনার নিজস্ব অ্যাডমিন / হেড অ্যাকাউন্ট তৈরি করুন'
                : 'Create Your Custom Admin / Head Account'
              : isBn
                ? 'ভূমিকাভিত্তিক নিরাপদ প্রবেশ (Role Login)'
                : 'Role-Based Workspace Sign-In'}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {isBn
              ? 'কোনো পূর্ব-নির্ধারিত অ্যাকাউন্ট ছাড়াই আপনি নিজের পছন্দমতো হেড, অ্যাডমিন ও স্যারদের অ্যাকাউন্ট সেট করতে পারবেন।'
              : 'Configure your own Head, Admin, and Subject Teacher accounts with role-enforced permissions.'}
          </p>
        </div>
      </div>

      {/* Role Selector */}
      {allowedRoles.length > 1 && (
        <div
          className={`mt-5 grid grid-cols-1 gap-2 ${
            allowedRoles.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          {allowedRoles.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setSelectedRole(r);
                setError(null);
              }}
              className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer flex items-center gap-2 ${
                selectedRole === r
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {r === 'teacher' ? (
                <UserCheck className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{roleLabel(r)}</span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Claim custom Display Name */}
        {isClaimMode && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isBn ? 'আপনার নাম / পদবি লিখুন' : 'Your Name / Title'}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={
                selectedRole === 'main_admin'
                  ? isBn
                    ? 'যেমন: মোমিন খান (মেইন অ্যাডমিন)'
                    : 'e.g. Momin Khan (Owner)'
                  : isBn
                    ? 'যেমন: প্রধান শিক্ষক / স্কুল অ্যাডমিন'
                    : 'e.g. Headmaster / School Admin'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
        )}

        {/* Optional Co-Head selector on school_admin login */}
        {!isClaimMode && selectedRole === 'school_admin' && customHeads.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isBn ? 'অ্যাডমিন / হেড অ্যাকাউন্ট নির্বাচন' : 'Select Head / Admin Account'}
            </label>
            <select
              value={headUsername}
              onChange={(e) => setHeadUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="">
                {isBn ? 'প্রাইমারি স্কুল হেড / অ্যাডমিন' : 'Primary School Head / Admin'}
              </option>
              {customHeads.map((h) => (
                <option key={h.id} value={h.username}>
                  {isBn ? h.nameBn : h.nameEn} ({h.username})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Subject Teacher selector or clean empty state */}
        {selectedRole === 'teacher' && (
          <div>
            {teacherEmpty ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
                <p className="font-semibold">
                  {isBn
                    ? 'এখনো কোনো বিষয় শিক্ষক (স্যার) যুক্ত করা হয়নি।'
                    : 'No Subject Teachers have been created yet.'}
                </p>
                <p>
                  {isBn
                    ? 'উপর থেকে "প্রধান শিক্ষক / স্কুল অ্যাডমিন" অথবা "মেইন অ্যাডমিন" হিসেবে প্রবেশ করে আপনার নিজের পছন্দমতো স্যারদের নাম, ইউজারনেম ও বিষয় তৈরি করুন।'
                    : 'Sign in as School Head / Admin first, then open "Teachers & Heads" to create custom subject teachers.'}
                </p>
              </div>
            ) : (
              <>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isBn ? 'বিষয় শিক্ষক (স্যার) নির্বাচন করুন' : 'Select Subject Teacher'}
                </label>
                <select
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                >
                  {subjectTeachers.map((tch) => (
                    <option key={tch.id} value={tch.username}>
                      {isBn ? tch.nameBn : tch.nameEn} ({tch.username}) ·{' '}
                      {isBn ? 'বিষয়' : 'Subjects'}: {tch.assignedSubjectCodes.join(', ')}
                    </option>
                  ))}
                </select>
                {status && !selectedTeacherHasPassword && (
                  <p className="mt-1.5 text-xs text-amber-700">
                    {isBn
                      ? 'এই শিক্ষকের পাসওয়ার্ড এখনো সেট করা হয়নি।'
                      : 'Password is not configured for this teacher yet.'}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {!teacherEmpty && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isClaimMode
                ? isBn
                  ? `নতুন ${roleLabel(selectedRole)} পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)`
                  : `Create ${roleLabel(selectedRole)} Password (min 4 chars)`
                : isBn
                  ? 'পাসওয়ার্ড দিন'
                  : 'Enter Password'}
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {!teacherEmpty && (
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading
              ? isBn
                ? 'যাচাই হচ্ছে...'
                : 'Verifying...'
              : isClaimMode
                ? isBn
                  ? 'অ্যাকাউন্ট সেট ও প্রবেশ করুন'
                  : 'Create Account & Enter'
                : isBn
                  ? 'প্রবেশ করুন'
                  : 'Sign In'}
          </button>
        )}
      </form>
    </div>
  );
};
