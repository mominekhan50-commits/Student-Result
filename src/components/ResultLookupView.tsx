import React, { useMemo, useState } from 'react';
import { ArrowRight, Printer, Search, Sparkles, UserPlus } from 'lucide-react';
import { Language, ResultDatabase } from '../types/result';
import { t } from '../i18n/translations';
import { computeClassExamResults, findPreviousComparison, formatNumberBn } from '../utils/grading';
import { PrintableTranscript } from './PrintableTranscript';
import { ComparisonAdvisorySection } from './ComparisonAdvisorySection';

interface ResultLookupViewProps {
  db: ResultDatabase;
  lang: Language;
  initialRoll?: string;
  initialClassId?: string;
  initialExamId?: string;
  onJumpToTeacher: () => void;
  onJumpToPlans: () => void;
}

export const ResultLookupView: React.FC<ResultLookupViewProps> = ({
  db,
  lang,
  initialRoll,
  initialClassId,
  initialExamId,
  onJumpToTeacher,
  onJumpToPlans,
}) => {
  const dict = t(lang);
  const isBn = lang === 'bn';

  const latestExam = useMemo(() => {
    return [...db.exams].sort((a, b) => b.order - a.order)[0] || db.exams[0];
  }, [db.exams]);

  const [query, setQuery] = useState(initialRoll || '101');
  const [selectedClassId, setSelectedClassId] = useState(initialClassId || db.classes[0]?.id || '');
  const [selectedExamId, setSelectedExamId] = useState(initialExamId || latestExam?.id || '');
  const [activeQuery, setActiveQuery] = useState(initialRoll || '101');

  React.useEffect(() => {
    if (initialRoll) {
      setQuery(initialRoll);
      setActiveQuery(initialRoll);
    }
    if (initialClassId) setSelectedClassId(initialClassId);
    if (initialExamId) setSelectedExamId(initialExamId);
  }, [initialRoll, initialClassId, initialExamId]);

  const classResults = useMemo(
    () => computeClassExamResults(db, selectedClassId, selectedExamId),
    [db, selectedClassId, selectedExamId]
  );

  const matchedResult = useMemo(() => {
    const q = activeQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      classResults.find(
        (r) =>
          r.student.roll.toLowerCase() === q ||
          r.student.regNo.toLowerCase() === q ||
          r.student.nameEn.toLowerCase().includes(q) ||
          r.student.nameBn.toLowerCase().includes(q)
      ) || null
    );
  }, [classResults, activeQuery]);

  const comparison = useMemo(() => {
    if (!matchedResult) return null;
    return findPreviousComparison(db, matchedResult);
  }, [db, matchedResult]);

  const quickDemoStudents = useMemo(() => {
    return db.students.filter((s) => s.classId === selectedClassId).slice(0, 5);
  }, [db.students, selectedClassId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(query);
  };

  return (
    <div className="space-y-6">
      {/* Buyer Onboarding Banner if School Name Not Customized Yet */}
      {!db.institution.isCustomized && (
        <div className="no-print rounded-xl border border-emerald-200 bg-emerald-50/50 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-700">
            <span className="font-semibold text-emerald-900">
              {isBn
                ? 'স্টুডেন্ট রেজাল্ট প্ল্যাটফর্ম — আপনার স্কুল বা কলেজের জন্য প্রস্তুত!'
                : 'Student Result Platform — Ready for Your Institution!'}
            </span>{' '}
            {isBn
              ? 'ক্রেতা প্রতিষ্ঠান হিসেবে নিজের স্কুলের নাম, লোগো-তথ্য ও প্যাকেজ যুক্ত করুন।'
              : 'Onboard your school name, EIIN, and select a plan to go live.'}
          </div>
          <button
            type="button"
            onClick={onJumpToPlans}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isBn ? 'স্কুলের নাম ও প্যাকেজ সেট করুন' : 'Setup School & Plan'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filter Hero Card */}
      <section className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-6 sm:px-8 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-emerald-300 mb-1.5 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isBn
                  ? `${db.institution.isCustomized ? db.institution.nameBn : 'স্টুডেন্ট রেজাল্ট'} · স্বয়ংক্রিয় গ্রেডিং ও বিশ্লেষণ`
                  : `${db.institution.isCustomized ? db.institution.nameEn : 'Student Result'} · Automated Grading & Analytics`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              {dict.lookupTitle}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">{dict.lookupSubtitle}</p>
          </div>
          {matchedResult && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {isBn ? 'অফিসিয়াল মার্কশিট প্রিন্ট / PDF' : 'Print / Save PDF Transcript'}
            </button>
          )}
        </div>

        <div className="p-6 sm:px-8">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label htmlFor="lookup-class" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {dict.selectClass}
              </label>
              <select
                id="lookup-class"
                value={selectedClassId}
                onChange={(e) => {
                  const nextClass = e.target.value;
                  setSelectedClassId(nextClass);
                  const firstStudent = db.students.find((s) => s.classId === nextClass);
                  if (firstStudent) {
                    setQuery(firstStudent.roll);
                    setActiveQuery(firstStudent.roll);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              >
                {db.classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {isBn ? cls.nameBn : cls.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="lookup-exam" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {dict.selectExam}
              </label>
              <select
                id="lookup-exam"
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              >
                {db.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {isBn ? ex.nameBn : ex.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="lookup-roll" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {dict.rollOrRegLabel}
              </label>
              <input
                id="lookup-roll"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={dict.rollOrRegPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {dict.searchBtn}
              </button>
            </div>
          </form>

          {quickDemoStudents.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">{dict.quickSamples}</span>
              {quickDemoStudents.map((stu) => {
                const isSelected = activeQuery.trim() === stu.roll;
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => {
                      setQuery(stu.roll);
                      setActiveQuery(stu.roll);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span className="font-mono tabular-nums">{formatNumberBn(stu.roll, lang)}</span> ·{' '}
                    {isBn ? stu.nameBn.split(' ')[0] : stu.nameEn.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {matchedResult ? (
        <>
          <PrintableTranscript
            result={matchedResult}
            institution={db.institution}
            comparison={comparison}
            lang={lang}
          />
          <ComparisonAdvisorySection
            current={matchedResult}
            comparison={comparison}
            lang={lang}
          />
        </>
      ) : (
        <div className="no-print rounded-xl border border-slate-200 bg-white p-10 text-center">
          <h3 className="text-lg font-semibold text-slate-900">{dict.notFoundTitle}</h3>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-600">{dict.notFoundDesc}</p>
          <button
            type="button"
            onClick={onJumpToTeacher}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {isBn ? 'শিক্ষক প্যানেলে নম্বর এন্ট্রি করুন' : 'Go to Teacher & Head Panel'}
          </button>
        </div>
      )}
    </div>
  );
};
