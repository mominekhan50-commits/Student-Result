import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  MessageSquare,
  Printer,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { Language, ResultDatabase, SubscriptionPlan, UserRole } from '../types/result';
import { formatNumberBn } from '../utils/grading';

interface WebsiteHomeViewProps {
  db: ResultDatabase;
  lang: Language;
  onOpenLookup: (rollOrReg?: string) => void;
  onOpenAnalytics: () => void;
  onOpenLogin: (preferredRole?: UserRole) => void;
  onSelectPlan: (planId: string) => void;
  onOpenPlans: () => void;
}

export const WebsiteHomeView: React.FC<WebsiteHomeViewProps> = ({
  db,
  lang,
  onOpenLookup,
  onOpenAnalytics,
  onOpenLogin,
  onSelectPlan,
  onOpenPlans,
}) => {
  const isBn = lang === 'bn';
  const [quickRoll, setQuickRoll] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [sheetImgFailed, setSheetImgFailed] = useState(false);
  const [teacherImgFailed, setTeacherImgFailed] = useState(false);

  // Validated School Demo Inquiry Form
  const [inqSchool, setInqSchool] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqSent, setInqSent] = useState(false);
  const [inqError, setInqError] = useState<string | null>(null);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenLookup(quickRoll.trim() || undefined);
  };

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInqError(null);
    if (inqSchool.trim().length < 3 || !/^[+0-9\-\s]{7,18}$/.test(inqPhone.trim())) {
      setInqError(
        isBn
          ? 'অনুগ্রহ করে প্রতিষ্ঠানের নাম ও সঠিক মোবাইল নম্বর দিন।'
          : 'Please enter a valid school name and phone number.'
      );
      return;
    }
    setInqSent(true);
    setInqSchool('');
    setInqPhone('');
  };

  const cycleLabel = (c: SubscriptionPlan['billingCycle']) => {
    if (isBn) {
      return c === 'monthly' ? 'মাসিক' : c === 'yearly' ? 'বার্ষিক' : 'এককালীন (আজীবন)';
    }
    return c === 'monthly' ? 'Monthly' : c === 'yearly' ? 'Yearly' : 'Lifetime';
  };

  const brandHeadline = db.institution.isCustomized
    ? isBn
      ? db.institution.nameBn
      : db.institution.nameEn
    : isBn
      ? 'স্টুডেন্ট রেজাল্ট ওয়েবসাইট'
      : 'Student Result Platform';

  const comparisonRows = [
    {
      topicBn: 'গ্রেড ও জিপিএ হিসাব',
      topicEn: 'Auto GPA / CGPA Calculation',
      othersBn: 'Excel ফর্মুলা হাতে করতে হয়, ভুল হওয়ার ঝুঁকি',
      othersEn: 'Manual spreadsheet formulas prone to errors',
      oursBn: 'নম্বর দিলেই অটোমেটিক GPA 5.00 / CGPA 4.00 ও ৪র্থ বিষয় বোনাস',
      oursEn: 'Instant automated GPA 5.00 / CGPA 4.00 with 4th-subject bonus',
    },
    {
      topicBn: 'পূর্বের পরীক্ষার তুলনা ও পরামর্শ',
      topicEn: 'Cross-Exam Comparison & Advisory',
      othersBn: 'শুধু নম্বর দেখায়, কোনো বিশ্লেষণ বা উপদেশ থাকে না',
      othersEn: 'Only displays raw marks with zero guidance',
      oursBn: 'পূর্বের পরীক্ষার সাথে তুলনা করে দুর্বল ও উন্নতির বিষয়ে স্মার্ট উপদেশ',
      oursEn: 'Compares prior exams and generates actionable subject advice',
    },
    {
      topicBn: 'বিষয়ভিত্তিক শিক্ষক ও হেড নিয়ন্ত্রণ',
      topicEn: 'Multi-Teacher Subject Lock & Head View',
      othersBn: 'একজন সব ফাইল এডিট করলে অন্য বিষয়ের নম্বর বদলে যাওয়ার ভয়',
      othersEn: 'Shared files risk accidental edits to other teachers’ marks',
      oursBn: 'স্যার শুধু নিজের বিষয় দেবেন; হেড সব রেজাল্ট ও এন্ট্রি হিস্ট্রি দেখবেন',
      oursEn: 'Teachers edit only assigned subjects; Head inspects & updates all',
    },
    {
      topicBn: 'অফলাইন ও অনলাইন সাপোর্ট',
      topicEn: 'Offline PWA + Python Local Server',
      othersBn: 'নেট না থাকলে রেজাল্ট প্রকাশ বা সার্চ সম্পূর্ণ বন্ধ হয়ে যায়',
      othersEn: 'Stops working completely without internet',
      oursBn: 'ব্রাউজার PWA + Python Flask/SQLite দিয়ে অফলাইনেও নির্বিঘ্নে চলে',
      oursEn: 'Runs seamlessly offline via PWA IndexedDB and Python SQLite server',
    },
    {
      topicBn: 'হোয়াইট-লেবেল বিক্রি ও নিজস্ব দাম',
      topicEn: 'White-Label School Branding & Custom Pricing',
      othersBn: 'একটি স্কুলেই সীমাবদ্ধ, অন্যকে বিক্রি করা যায় না',
      othersEn: 'Locked to one fixed school name',
      oursBn: 'প্রতিটি ক্রেতা স্কুল নিজের নাম বসাবে; মেইন অ্যাডমিন মনমতো দাম ও পেমেন্ট নেবে',
      oursEn: 'Each buyer sets their own school name; Owner sets custom prices & gateways',
    },
  ];

  return (
    <div className="space-y-14">
      {/* 1. Hero Section (2-Column Balanced Split) */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Copy & Quick Lookup */}
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs font-medium text-emerald-800">
                {brandHeadline} ·{' '}
                {isBn
                  ? 'অনলাইন ও অফলাইন একাডেমিক ফলাফল সিস্টেম'
                  : 'Online & Offline Academic Result Website'}
              </div>

              <h1
                className="mt-3 font-bold tracking-tight text-slate-900 leading-[1.15] text-balance"
                style={{ fontSize: 'clamp(1.85rem, 3.4vw, 2.75rem)' }}
              >
                {isBn
                  ? 'সহজ রেজাল্ট সার্চ, অটো-গ্রেডিং ও স্মার্ট বিশ্লেষণ ওয়েবসাইট'
                  : 'Smart Result Lookup, Auto-Grading & School Management Website'}
              </h1>

              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                {isBn
                  ? 'রোল বা রেজিস্ট্রেশন নম্বর দিয়ে তাৎক্ষণিক মার্কশিট প্রিন্ট, পূর্বের পরীক্ষার তুলনামূলক পরামর্শ, বিষয়ভিত্তিক শিক্ষক প্যানেল, অটো-SMS এবং ক্রেতা স্কুলের নিজস্ব নামে ব্যবহারযোগ্য পূর্ণাঙ্গ প্ল্যাটফর্ম।'
                  : 'Search & print A4 marksheets by Roll or Registration No, compare cross-exam progress with study advice, lock marks entry per subject teacher, dispatch guardian SMS, and onboard buyer schools with custom pricing.'}
              </p>

              {/* Primary Hero Actions */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLookup()}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GraduationCap className="w-4 h-4" />
                  {isBn ? 'ফলাফল খুঁজুন ও প্রিন্ট করুন' : 'Search & Print Result'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLogin('school_admin')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  {isBn ? 'শিক্ষক / অ্যাডমিন লগইন' : 'Staff & Admin Login'}
                </button>
              </div>
            </div>

            {/* Instant Roll Lookup Strip */}
            <form
              onSubmit={handleQuickSearch}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={quickRoll}
                  onChange={(e) => setQuickRoll(e.target.value)}
                  placeholder={
                    isBn
                      ? 'রোল বা রেজিঃ নং লিখুন (যেমন: 101)...'
                      : 'Quick search by Roll / Reg (e.g. 101)...'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm font-mono focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isBn ? 'সরাসরি দেখুন' : 'Instant Lookup'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* Right 16:9 / Full-Height Visual */}
          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[460px] bg-slate-900">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_academic_portal_1796028362101.jpg"
                alt={
                  isBn
                    ? 'স্কুল ও কলেজ রেজাল্ট ওয়েবসাইট ও প্রিন্টযোগ্য মার্কশিট অফিস'
                    : 'School academic result portal desk with laptop and official transcripts'
                }
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-emerald-950 flex items-center justify-center p-8 text-center">
                <div className="text-slate-200 space-y-2">
                  <GraduationCap className="w-12 h-12 mx-auto text-emerald-400" />
                  <div className="font-semibold text-base">{brandHeadline}</div>
                </div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-6 text-white">
              <div className="text-xs font-medium text-emerald-300">
                {isBn
                  ? 'হোয়াইট-লেবেল এডটেক সলিউশন · GPA 5.00 ও CGPA 4.00'
                  : 'White-Label EdTech Platform · GPA 5.00 & CGPA 4.00'}
              </div>
              <div className="mt-1 text-sm sm:text-base font-semibold">
                {isBn
                  ? 'নম্বর এন্ট্রি থেকেই স্বয়ংক্রিয় গ্রেড, মেধাতালিকা, তুলনা ও অভিভাবক SMS'
                  : 'Automated grading, merit ranking, comparison advice & guardian SMS from a single entry'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Full-Width 4-Column Capability & Stat Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{isBn ? '০১ · ফলাফল প্রক্রিয়াকরণ' : '01 · Automated Grading'}</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
            GPA 5.00 / CGPA 4.00
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {isBn
              ? 'লিখিত, MCQ ও ব্যবহারিক নম্বর থেকে ৪র্থ বিষয় বোনাসসহ তাৎক্ষণিক গ্রেড নির্ণয়।'
              : 'Instant point & letter grades with optional 4th-subject bonus.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{isBn ? '০২ · শিক্ষক ও হেড নিয়ন্ত্রণ' : '02 · Role Permissions'}</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {isBn ? 'সাবজেক্ট-লক + অল রেজাল্ট' : 'Subject Lock + Master Sheet'}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {isBn
              ? 'স্যার শুধু নিজ বিষয় দেবেন; হেড সব শিক্ষার্থীর নম্বর দেখবেন ও এডিট করবেন।'
              : 'Subject teachers edit assigned codes; Head inspects all marks.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{isBn ? '০৩ · অফলাইন ও অনলাইন' : '03 · Dual Runtime'}</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {isBn ? 'PWA + Python SQLite' : 'PWA + Python SQLite'}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {isBn
              ? 'ইন্টারনেট ছাড়াই IndexedDB ও লোকাল Python সার্ভারে নির্বিঘ্নে কাজ করে।'
              : 'Works offline in browser IndexedDB or standalone Python Flask server.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{isBn ? '০৪ · বাণিজ্যিক বিক্রয়যোগ্য' : '04 · Commercial Ready'}</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {isBn ? 'bKash / Nagad / Bank' : 'Custom Plans & Gateways'}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {isBn
              ? 'যেকোনো স্কুল কিনে নিজের নাম বসাবে; মেইন অ্যাডমিন মনমতো দাম সেট করবে।'
              : 'Buyer schools set their own name; Owner sets custom prices & verifies TrxID.'}
          </p>
        </div>
      </section>

      {/* 3. Asymmetric Feature Showcase Bento Grid */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold text-emerald-700">
            {isBn ? 'সকল কার্যকরী ফিচার এক ওয়েবসাইটে' : 'Complete Feature Architecture'}
          </div>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {isBn
              ? 'শিক্ষার্থী, শিক্ষক ও স্কুল মালিকের জন্য পরিপূর্ণ ডিজিটাল সমাধান'
              : 'Designed for Students, Teachers, Principals & EdTech Sellers'}
          </h2>
        </div>

        {/* Row 1: Asymmetric 7/5 Split with Visuals */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="h-56 sm:h-64 bg-slate-100 overflow-hidden">
              {!sheetImgFailed ? (
                <img
                  src="/src/assets/images/feature_marksheet_print_1796028362676.jpg"
                  alt={isBn ? 'অফিসিয়াল A4 প্রিন্টযোগ্য মার্কশিট' : 'Printable A4 academic marksheet'}
                  referrerPolicy="no-referrer"
                  onError={() => setSheetImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500">
                  <Printer className="w-10 h-10" />
                </div>
              )}
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {isBn
                    ? '01. প্রিন্টযোগ্য A4 মার্কশিট ও পূর্বের পরীক্ষার তুলনা'
                    : '01. Printable A4 Transcript & Cross-Exam Advisory'}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {isBn
                    ? 'শিক্ষার্থী রোল বা রেজিঃ নং দিলেই শ্রেণি মেধাক্রম, বিষয়ভিত্তিক সর্বোচ্চ নম্বর, পূর্বের পরীক্ষার সাথে GPA/নম্বরের পার্থক্য এবং দুর্বল বিষয়ে উন্নতির জন্য উপদেশমূলক গাইড দেখতে ও প্রিন্ট করতে পারবে।'
                    : 'Students view official A4 printable report cards with class highest comparison, previous-exam score deltas, and targeted subject improvement advice.'}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onOpenLookup('101')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  {isBn ? 'ডেমো মার্কশিট (রোল ১০১) দেখুন' : 'Inspect Demo Marksheet (Roll 101)'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="h-56 sm:h-64 bg-slate-100 overflow-hidden">
              {!teacherImgFailed ? (
                <img
                  src="/src/assets/images/feature_teacher_desk_1796028362822.jpg"
                  alt={isBn ? 'শিক্ষকের বিষয়ভিত্তিক নম্বর এন্ট্রি' : 'Teacher marks entry desk'}
                  referrerPolicy="no-referrer"
                  onError={() => setTeacherImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500">
                  <UserCheck className="w-10 h-10" />
                </div>
              )}
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {isBn
                    ? '02. বিষয়ভিত্তিক স্যার ও হেড মাস্টার প্যানেল'
                    : '02. Subject-Locked Teachers & Head Override'}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {isBn
                    ? 'হেড নিজে স্যারদের অ্যাকাউন্ট ও বিষয় বণ্টন করবেন। স্যার শুধু নিজ বিষয়ের নম্বর একক বা বাল্ক/CSV-তে দেবেন, আর হেড সকল শ্রেণির সব রেজাল্ট একসাথে দেখবেন ও এডিট করবেন।'
                    : 'School Head creates custom teacher accounts and subject assignments. Teachers enter marks in single, batch grid, or CSV mode while Head reviews the Master Sheet.'}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onOpenLogin('teacher')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  {isBn ? 'শিক্ষক ও হেড প্যানেলে যান' : 'Open Teacher & Head Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: 3 Complementary Capabilities (Text-first editorial cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>03 · {isBn ? 'স্বয়ংক্রিয় অভিভাবক SMS' : 'Automated SMS Alerts'}</span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">
                {isBn ? 'ফলাফল প্রকাশেই অভিভাবকের মোবাইলে SMS' : 'Instant Guardian SMS on Publish'}
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isBn
                  ? 'পরীক্ষার রেজাল্ট প্রকাশ বা সংরক্ষণ করলেই শিক্ষার্থীর GPA, পাসের অবস্থা ও তুলনামূলক অগ্রগতি অভিভাবকের নম্বরে চলে যাবে।'
                  : 'Dispatch automated guardian SMS with GPA, pass status, and progress delta via server-side gateway API.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="text-xs font-semibold text-slate-800 hover:text-emerald-700 text-left cursor-pointer"
            >
              {isBn ? 'মেধাতালিকা ও SMS কনসোল দেখুন →' : 'Open Merit & SMS Console →'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>04 · {isBn ? 'অফলাইন ও অনলাইন সিঙ্ক' : 'Offline-First + Python'}</span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">
                {isBn ? 'নেট ছাড়াই PWA ও Python SQLite সার্ভার' : 'Runs Offline in Browser or Python'}
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isBn
                  ? 'গ্রামের স্কুল বা সার্ভার খরচ ছাড়াই কম্পিউটারে Python সার্ভার অথবা ব্রাউজার অ্যাপ হিসেবে অফলাইনে ডাটাবেসসহ চালানো যায়।'
                  : 'Built-in IndexedDB offline sync plus downloadable Python Flask + SQLite standalone server.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPlans}
              className="text-xs font-semibold text-slate-800 hover:text-emerald-700 text-left cursor-pointer"
            >
              {isBn ? 'Python সার্ভার ও ব্যাকআপ দেখুন →' : 'View Python Server & Backup →'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Lock className="w-4 h-4 shrink-0" />
                <span>05 · {isBn ? 'প্রবেশ কোড ও ট্যাবুলেশন' : 'Entry Gate & Tabulation'}</span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">
                {isBn ? 'নিরাপদ প্রবেশ কোড ও CSV এক্সপোর্ট' : 'Site Entry Code & Master CSV Export'}
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isBn
                  ? 'সাইটে ঢোকার আগে সাধারণ প্রবেশ কোড, স্কুল-ওয়াইজ সিকিউর লগইন এবং এক ক্লিকে পুরো ক্লাসের রেজাল্ট CSV/প্রিন্ট সুবিধা।'
                  : 'Configurable visitor entry access code, scrypt-hashed staff logins, and 1-click Master Tabulation print/CSV.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenLogin('main_admin')}
              className="text-xs font-semibold text-slate-800 hover:text-emerald-700 text-left cursor-pointer"
            >
              {isBn ? 'মেইন অ্যাডমিন কন্ট্রোল →' : 'Main Admin Controls →'}
            </button>
          </div>
        </div>
      </section>

      {/* 4. Competitive Advantage Proof Table ("Why Buyers Choose This") */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="max-w-2xl pb-5 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <TrendingUp className="w-4 h-4" />
            <span>{isBn ? 'তুলনামূলক মানদণ্ড' : 'Why Institutions Buy This'}</span>
          </div>
          <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isBn
              ? 'ক্লায়েন্টরা কেন এই ওয়েবসাইটটি বাজারের অন্য সিস্টেমের চেয়ে বেশি পছন্দ করবে?'
              : 'Why Schools Prefer This Over Generic Result Scripts'}
          </h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <th className="py-3 px-4">{isBn ? 'গুরুত্বপূর্ণ বিষয়' : 'Capability'}</th>
                <th className="py-3 px-4 text-slate-500">
                  {isBn ? 'সাধারণ ম্যানুয়াল / ফ্রি সিস্টেম' : 'Typical Manual / Basic Tools'}
                </th>
                <th className="py-3 px-4 text-emerald-800">
                  {isBn ? 'স্টুডেন্ট রেজাল্ট ওয়েবসাইট' : 'Student Result Website'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {comparisonRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    {isBn ? row.topicBn : row.topicEn}
                  </td>
                  <td className="py-3.5 px-4 text-xs sm:text-sm text-slate-500">
                    {isBn ? row.othersBn : row.othersEn}
                  </td>
                  <td className="py-3.5 px-4 text-xs sm:text-sm font-medium text-emerald-800">
                    <span className="inline-flex items-start gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{isBn ? row.oursBn : row.oursEn}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Commercial Pricing Plans (Live Dynamic Pricing from Main Admin) */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CreditCard className="w-4 h-4" />
              <span>{isBn ? 'পেইড প্যাকেজ ও হোয়াইট-লেবেল লাইসেন্স' : 'Commercial Plans & Licensing'}</span>
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {isBn
                ? 'আপনার প্রতিষ্ঠানের জন্য উপযুক্ত প্যাকেজ বেছে নিন'
                : 'Transparent Plans Ready for Any School or College'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isBn
                ? 'পেমেন্ট অপশন: বিকাশ, নগদ, রকেট ও ব্যাংক ট্রান্সফার · মেইন অ্যাডমিন যেকোনো সময় দাম পরিবর্তন করতে পারেন।'
                : 'Accepted via bKash, Nagad, Rocket & Bank Transfer · Pricing customizable anytime by Main Admin.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenLogin('main_admin')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-800 underline underline-offset-4 cursor-pointer self-start md:self-auto"
          >
            <Crown className="w-3.5 h-3.5 text-emerald-700" />
            {isBn ? 'মেইন অ্যাডমিন? মনমতো দাম সেট করুন →' : 'Main Admin? Customize Prices →'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {db.platform.plans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-xl bg-white p-6 flex flex-col justify-between ${
                plan.highlighted
                  ? 'border-2 border-emerald-700'
                  : 'border border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{cycleLabel(plan.billingCycle)}</span>
                  <span className="font-mono tabular-nums">
                    {isBn ? 'সর্বোচ্চ' : 'Up to'} {formatNumberBn(plan.maxStudents, lang)}{' '}
                    {isBn ? 'শিক্ষার্থী' : 'students'}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-slate-900">
                  {isBn ? plan.nameBn : plan.nameEn}
                </h3>
                <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
                  ৳{formatNumberBn(plan.priceBdt.toLocaleString('en-US'), lang)}
                </div>

                <ul className="mt-5 space-y-2.5 text-xs sm:text-sm text-slate-700">
                  {(isBn ? plan.featuresBn : plan.featuresEn).map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan(plan.id)}
                className={`mt-6 w-full rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  plan.highlighted
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isBn ? 'স্কুলের নামে এই প্যাকেজটি নিন' : 'Order for Your School'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Role Portal Access + Demo Inquiry Conversion Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Direct Role Portal Entry */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-900 text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="text-xs font-medium text-emerald-300">
              {isBn ? 'পোর্টাল লগইন ড্যাশবোর্ড' : 'Role-Based Portal Access'}
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">
              {isBn
                ? 'সরাসরি আপনার নিজস্ব প্যানেলে প্রবেশ করুন'
                : 'Sign In Directly to Your Workspace'}
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              {isBn
                ? 'প্রধান শিক্ষক, বিষয় শিক্ষক অথবা মেইন অ্যাডমিন—প্রত্যেকের জন্য আলাদা নিরাপদ পাসওয়ার্ড ও অনুমতি নিয়ন্ত্রিত ড্যাশবোর্ড।'
                : 'Separate scrypt-protected sign-in flows for School Heads, Subject Teachers, and the Main Platform Owner.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onOpenLogin('school_admin')}
              className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 p-3.5 text-left transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <div className="mt-2 text-xs font-semibold text-white">
                {isBn ? 'প্রধান শিক্ষক' : 'School Head'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {isBn ? 'সকল রেজাল্ট ও স্যার তৈরি' : 'All Results & Staff'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenLogin('teacher')}
              className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 p-3.5 text-left transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <div className="mt-2 text-xs font-semibold text-white">
                {isBn ? 'বিষয় শিক্ষক' : 'Teacher'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {isBn ? 'নিজ বিষয়ের নম্বর এন্ট্রি' : 'Assigned Subjects'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenLogin('main_admin')}
              className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 p-3.5 text-left transition-colors cursor-pointer"
            >
              <Crown className="w-4 h-4 text-emerald-400" />
              <div className="mt-2 text-xs font-semibold text-white">
                {isBn ? 'মেইন অ্যাডমিন' : 'Main Admin'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {isBn ? 'দাম, পেমেন্ট ও অর্ডার' : 'Pricing & Orders'}
              </div>
            </button>
          </div>
        </div>

        {/* Right: Validated School Onboarding Inquiry / Support */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {isBn
                ? 'আপনার স্কুল বা কলেজের জন্য ডেমো ও সংযোগ অনুরোধ'
                : 'Request School Onboarding or Custom Setup'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              {isBn
                ? `সাপোর্ট হেল্পলাইন: ${db.platform.supportPhone} · অথবা নিচে প্রতিষ্ঠানের নাম ও ফোন নম্বর দিন।`
                : `Support Hotline: ${db.platform.supportPhone} · Or leave your school details below.`}
            </p>
          </div>

          {inqSent ? (
            <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  {isBn
                    ? 'আপনার অনুরোধটি গ্রহণ করা হয়েছে!'
                    : 'Onboarding request received!'}
                </div>
                <p className="mt-0.5 text-xs text-emerald-800">
                  {isBn
                    ? 'আপনি চাইলে এখনই "প্যাকেজ ও পেমেন্ট" প্যানেল থেকে আপনার স্কুলের নাম যুক্ত করে সক্রিয় করতে পারেন।'
                    : 'You can also onboard your school immediately from the Plans & Payment page.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInqSent(false);
                    onOpenPlans();
                  }}
                  className="mt-2 text-xs font-semibold text-emerald-900 underline underline-offset-4 cursor-pointer"
                >
                  {isBn ? 'এখনই স্কুলের নাম যুক্ত করুন →' : 'Onboard School Now →'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInquirySubmit} className="mt-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'স্কুল / কলেজের নাম *' : 'School / College Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={inqSchool}
                    onChange={(e) => setInqSchool(e.target.value)}
                    placeholder={isBn ? 'যেমন: আদর্শ উচ্চ বিদ্যালয়' : 'e.g. City Model College'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'যোগাযোগের মোবাইল নম্বর *' : 'Contact Phone *'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={inqPhone}
                    onChange={(e) => setInqPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {inqError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {inqError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {isBn ? 'ডেমো ও কাস্টম সেটআপের অনুরোধ পাঠান' : 'Request School Setup & Demo'}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
