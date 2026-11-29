import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Minus,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  AdvisoryItem,
  ComparisonAnalysis,
  ComputedExamResult,
  Language,
} from '../types/result';
import { t } from '../i18n/translations';
import { formatNumberBn, formatOrdinal } from '../utils/grading';

interface ComparisonAdvisorySectionProps {
  current: ComputedExamResult;
  comparison: ComparisonAnalysis | null;
  lang: Language;
}

export const ComparisonAdvisorySection: React.FC<ComparisonAdvisorySectionProps> = ({
  current,
  comparison,
  lang,
}) => {
  const dict = t(lang);
  const isBn = lang === 'bn';

  if (!comparison) {
    return (
      <section className="no-print rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">{dict.comparisonTitle}</h3>
        <p className="mt-2 text-sm text-slate-600">
          {isBn
            ? 'এটি এই শিক্ষার্থীর প্রথম রেকর্ডকৃত পরীক্ষা। পরবর্তী পরীক্ষার নম্বর এন্ট্রি করা হলে স্বয়ংক্রিয়ভাবে পূর্বের পরীক্ষার সাথে তুলনা ও পরামর্শমূলক বিশ্লেষণ এখানে প্রদর্শিত হবে।'
            : 'This is the earliest recorded exam for this student. Once subsequent exam marks are entered, automatic comparison and tailored study advice will appear here.'}
        </p>
      </section>
    );
  }

  const prevName = isBn ? comparison.previousExam.nameBn : comparison.previousExam.nameEn;
  const currName = isBn ? current.exam.nameBn : current.exam.nameEn;

  const getAdvisoryIcon = (type: AdvisoryItem['type']) => {
    switch (type) {
      case 'strength':
        return <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />;
      case 'near_miss':
        return <Target className="w-4 h-4 text-amber-700 shrink-0" />;
      case 'attention':
        return <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />;
      case 'plan':
        return <Compass className="w-4 h-4 text-slate-700 shrink-0" />;
    }
  };

  const getAdvisoryTagLabel = (type: AdvisoryItem['type']) => {
    if (isBn) {
      if (type === 'strength') return 'অগ্রগতি ও শক্তি';
      if (type === 'near_miss') return 'গ্রেড উন্নতির সুযোগ';
      if (type === 'attention') return 'বিশেষ নজরদারি';
      return 'পরবর্তী কর্মপরিকল্পনা';
    }
    if (type === 'strength') return 'Strength & Momentum';
    if (type === 'near_miss') return 'Grade Upgrade Opportunity';
    if (type === 'attention') return 'Needs Attention';
    return 'Action Plan';
  };

  const getAdvisorySurface = (type: AdvisoryItem['type']) => {
    switch (type) {
      case 'strength':
        return 'border-emerald-200 bg-emerald-50/40';
      case 'near_miss':
        return 'border-amber-200 bg-amber-50/40';
      case 'attention':
        return 'border-red-200 bg-red-50/40';
      case 'plan':
        return 'border-slate-200 bg-slate-50/70';
    }
  };

  return (
    <section className="no-print space-y-6">
      {/* Header + 3 Delta KPIs */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-5 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{dict.comparisonTitle}</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {prevName} → {currName}
            </p>
          </div>
          <div className="text-xs text-slate-500">
            {isBn ? 'পূর্বের জিপিএ' : 'Previous GPA'}:{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {formatNumberBn(comparison.previousResult.gpa.toFixed(2), lang)}
            </span>{' '}
            · {isBn ? 'পূর্বের মেধাক্রম' : 'Previous Rank'}:{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {formatOrdinal(comparison.previousResult.meritPosition, lang)}
            </span>
          </div>
        </div>

        {/* 3 Comparison Metrics */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'জিপিএ পরিবর্তন (GPA Delta)' : 'GPA Change'}</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {comparison.gpaDelta > 0 ? '+' : ''}
                {formatNumberBn(comparison.gpaDelta.toFixed(2), lang)}
              </span>
              {comparison.gpaDelta > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-700">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  {isBn ? 'উন্নতি' : 'Improved'}
                </span>
              ) : comparison.gpaDelta < 0 ? (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-red-700">
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  {isBn ? 'হ্রাস' : 'Declined'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-600">
                  <Minus className="w-3.5 h-3.5" />
                  {isBn ? 'স্থিতিশীল' : 'Steady'}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'মোট নম্বরের পরিবর্তন' : 'Total Marks Change'}</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {comparison.totalMarksDelta > 0 ? '+' : ''}
                {formatNumberBn(comparison.totalMarksDelta, lang)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-medium ${
                  comparison.totalMarksDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {comparison.totalMarksDelta >= 0
                  ? isBn
                    ? 'নম্বর বৃদ্ধি'
                    : 'Marks Gained'
                  : isBn
                    ? 'নম্বর কমেছে'
                    : 'Marks Lost'}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'মেধাক্রম অবস্থান পরিবর্তন' : 'Class Rank Shift'}</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {formatOrdinal(current.meritPosition, lang)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-medium ${
                  comparison.rankDelta > 0
                    ? 'text-emerald-700'
                    : comparison.rankDelta < 0
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                {comparison.rankDelta > 0
                  ? `${formatNumberBn(comparison.rankDelta, lang)} ${isBn ? 'ধাপ এগিয়েছে' : 'places up'}`
                  : comparison.rankDelta < 0
                    ? `${formatNumberBn(Math.abs(comparison.rankDelta), lang)} ${isBn ? 'ধাপ পিছিয়েছে' : 'places down'}`
                    : isBn
                      ? 'অবস্থান অপরিবর্তিত'
                      : 'Unchanged'}
              </span>
            </div>
          </div>
        </div>

        {/* Subject-by-Subject Dual Bar Comparison SVG + Table */}
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-slate-800">
              {isBn ? 'বিষয়ভিত্তিক নম্বর তুলনা (পূর্ববর্তী বনাম বর্তমান)' : 'Subject-Wise Marks Comparison'}
            </h4>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-slate-300 inline-block" />
                {prevName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-emerald-700 inline-block" />
                {currName}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {comparison.subjectDeltas.map((sub) => {
              const matchedSub = current.subjects.find((s) => s.subject.code === sub.code);
              const full = matchedSub?.subject.fullMarks || 100;
              const prevPct = Math.min(100, Math.round((sub.prevTotal / full) * 100));
              const currPct = Math.min(100, Math.round((sub.currTotal / full) * 100));

              return (
                <div key={sub.code} className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 truncate">
                      {isBn ? sub.nameBn : sub.nameEn}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                        sub.delta > 0
                          ? 'text-emerald-700'
                          : sub.delta < 0
                            ? 'text-red-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {sub.delta > 0 ? '▲ +' : sub.delta < 0 ? '▼ ' : ''}
                      {formatNumberBn(sub.delta, lang)} ({sub.prevLetter} → {sub.currLetter})
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-[11px] text-slate-500 shrink-0">
                        {isBn ? 'পূর্বের' : 'Prev'}
                      </span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-slate-300 transition-all duration-300"
                          style={{ width: `${prevPct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs font-mono tabular-nums text-slate-600">
                        {formatNumberBn(sub.prevTotal, lang)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-[11px] font-medium text-emerald-800 shrink-0">
                        {isBn ? 'বর্তমান' : 'Curr'}
                      </span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            sub.delta < 0 ? 'bg-amber-600' : 'bg-emerald-700'
                          }`}
                          style={{ width: `${currPct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumberBn(sub.currTotal, lang)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Personalized Actionable Advisory Cards */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{dict.advisoryTitle}</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isBn
                ? 'শিক্ষার্থীর বর্তমান ও পূর্ববর্তী পরীক্ষার ফলাফল বিশ্লেষণ করে স্বয়ংক্রিয়ভাবে তৈরি করা পরামর্শ'
                : 'Automated mentoring recommendations generated from cross-exam score diagnostics'}
            </p>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {comparison.advisories.map((adv) => (
            <div
              key={adv.id}
              className={`rounded-lg border p-4 ${getAdvisorySurface(adv.type)}`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                {getAdvisoryIcon(adv.type)}
                <span>{getAdvisoryTagLabel(adv.type)}</span>
              </div>
              <h4 className="mt-2 text-sm font-semibold text-slate-900">
                {isBn ? adv.titleBn : adv.titleEn}
              </h4>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {isBn ? adv.messageBn : adv.messageEn}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
