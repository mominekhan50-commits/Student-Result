import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CreditCard,
  Crown,
  GraduationCap,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AuthSessionUser, Language, ResultDatabase, UserRole } from '../types/result';
import { formatNumberBn } from '../utils/grading';
import { RoleAuthPanel } from './RoleAuthPanel';

interface LoginDashboardProps {
  db: ResultDatabase;
  lang: Language;
  initialRole?: UserRole;
  onAuthenticated: (token: string, user: AuthSessionUser) => void;
  onOpenLookup: () => void;
  onOpenPlans: () => void;
  onBackHome?: () => void;
}

export const LoginDashboard: React.FC<LoginDashboardProps> = ({
  db,
  lang,
  initialRole,
  onAuthenticated,
  onOpenLookup,
  onOpenPlans,
  onBackHome,
}) => {
  const isBn = lang === 'bn';
  const [activeRole, setActiveRole] = useState<UserRole>(initialRole || 'school_admin');

  useEffect(() => {
    if (initialRole) {
      setActiveRole(initialRole);
    }
  }, [initialRole]);

  const roleCards: Array<{
    role: UserRole;
    titleBn: string;
    titleEn: string;
    descBn: string;
    descEn: string;
    icon: React.ReactNode;
  }> = [
    {
      role: 'school_admin',
      titleBn: 'প্রধান শিক্ষক / স্কুল অ্যাডমিন',
      titleEn: 'School Head / Admin',
      descBn: 'সকল রেজাল্ট (Master Sheet), শিক্ষার্থী নিবন্ধন, স্যার তৈরি ও পূর্ণ নম্বর নিয়ন্ত্রণ।',
      descEn: 'View all results, add students, create subject teachers, and update any marks.',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />,
    },
    {
      role: 'teacher',
      titleBn: 'বিষয় শিক্ষক (স্যার)',
      titleEn: 'Subject Teacher',
      descBn: 'শুধুমাত্র নিজের নির্ধারিত বিষয়ের নম্বর এন্ট্রি, CSV ইমপোর্ট ও অটো-গ্রেডিং।',
      descEn: 'Enter & auto-grade marks strictly for your assigned subjects.',
      icon: <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />,
    },
    {
      role: 'main_admin',
      titleBn: 'মেইন অ্যাডমিন (প্ল্যাটফর্ম মালিক)',
      titleEn: 'Main Admin (Platform Owner)',
      descBn: 'নিজের ইচ্ছামতো প্যাকেজের দাম, bKash/Nagad/Rocket/Bank অ্যাকাউন্ট ও অর্ডার অনুমোদন।',
      descEn: 'Set custom plan pricing, configure payment receivers, and approve school orders.',
      icon: <Crown className="w-4 h-4 text-emerald-700 shrink-0" />,
    },
  ];

  const subjectTeachersCount = db.teachers.filter((t) => t.role !== 'school_admin').length;

  return (
    <div className="space-y-6">
      {/* Top Compact Welcome Strip */}
      <section className="rounded-xl border border-slate-200 bg-slate-900 text-white p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isBn ? 'ওয়েবসাইট হোম পেজে ফিরুন' : 'Back to Website Home'}
              </button>
            )}
            <div className="text-xs font-medium text-emerald-300">
              {db.institution.isCustomized
                ? `${isBn ? db.institution.nameBn : db.institution.nameEn} · ${isBn ? 'ইআইআইএন' : 'EIIN'}: ${db.institution.eiin}`
                : isBn
                  ? 'স্টুডেন্ট রেজাল্ট · মাল্টি-স্কুল একাডেমিক ও কমার্শিয়াল প্ল্যাটফর্ম'
                  : 'Student Result · Multi-School Academic & Commercial Platform'}
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight">
              {isBn
                ? 'লগইন ড্যাশবোর্ড ও ফলাফল পোর্টাল'
                : 'Portal Login Dashboard & Result Gateway'}
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              {isBn
                ? 'স্কুল হেড, বিষয় শিক্ষক অথবা প্ল্যাটফর্ম মেইন অ্যাডমিন হিসেবে লগইন করুন—অথবা শিক্ষার্থী ও অভিভাবকরা লগইন ছাড়াই সরাসরি রোল ও রেজিস্ট্রেশন নম্বর দিয়ে ফলাফল দেখতে পারবেন।'
                : 'Sign in as School Head, Subject Teacher, or Main Admin—or jump straight to public Roll/Registration lookup without signing in.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenLookup}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <GraduationCap className="w-4 h-4" />
              {isBn ? 'শিক্ষার্থী রেজাল্ট দেখুন' : 'Student Result Lookup'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenPlans}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4" />
              {isBn ? 'প্যাকেজ ও পেমেন্ট' : 'Plans & Pricing'}
            </button>
          </div>
        </div>
      </section>

      {/* Main 2-Column Login Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Role Cards + Live Platform Snapshot */}
        <div className="lg:col-span-6 space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
              {isBn ? 'আপনার ভূমিকা নির্বাচন করুন (Role Access)' : 'Choose Your Access Role'}
            </h2>

            <div className="mt-4 space-y-3">
              {roleCards.map((card) => {
                const selected = activeRole === card.role;
                return (
                  <button
                    key={card.role}
                    type="button"
                    onClick={() => setActiveRole(card.role)}
                    className={`w-full text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                        {card.icon}
                        <span>{isBn ? card.titleBn : card.titleEn}</span>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          selected ? 'text-emerald-800' : 'text-slate-400'
                        }`}
                      >
                        {selected
                          ? isBn
                            ? 'নির্বাচিত →'
                            : 'Selected →'
                          : isBn
                            ? 'বাছাই করুন'
                            : 'Select'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      {isBn ? card.descBn : card.descEn}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Compact Live Numbers Strip */}
            <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                <div className="text-[11px] text-slate-500">{isBn ? 'শিক্ষার্থী' : 'Students'}</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatNumberBn(db.students.length, lang)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                <div className="text-[11px] text-slate-500">{isBn ? 'বিষয় শিক্ষক' : 'Teachers'}</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatNumberBn(subjectTeachersCount, lang)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                <div className="text-[11px] text-slate-500">{isBn ? 'পরীক্ষা' : 'Exams'}</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatNumberBn(db.exams.length, lang)}
                </div>
              </div>
            </div>
          </section>

          {/* Direct Public Access Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isBn
                    ? 'শিক্ষার্থী বা অভিভাবক? লগইন ছাড়াই রেজাল্ট দেখুন'
                    : 'Student or Guardian? Check Result Without Login'}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isBn
                    ? 'রোল বা রেজিস্ট্রেশন নম্বর দিয়ে মার্কশিট, তুলনা ও প্রিন্ট করুন।'
                    : 'Search marksheet, comparison insights, and A4 print by Roll/Reg.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenLookup}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBn ? 'রেজাল্ট খুঁজুন →' : 'Open Lookup →'}
            </button>
          </section>
        </div>

        {/* Right Column: Live Sign-In / First-Run Setup Form */}
        <div className="lg:col-span-6">
          <RoleAuthPanel
            lang={lang}
            allowedRoles={['school_admin', 'teacher', 'main_admin']}
            teachers={db.teachers}
            defaultRole="school_admin"
            controlledRole={activeRole}
            onRoleChange={setActiveRole}
            fullWidth
            onAuthenticated={onAuthenticated}
          />
        </div>
      </div>
    </div>
  );
};
