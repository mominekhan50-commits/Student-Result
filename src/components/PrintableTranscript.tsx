import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  ComparisonAnalysis,
  ComputedExamResult,
  InstitutionConfig,
  Language,
} from '../types/result';
import { t } from '../i18n/translations';
import { formatNumberBn, formatOrdinal, getGradeBands } from '../utils/grading';
import { InstitutionCrestSVG, VerificationSealSVG } from './VerificationSealSVG';

interface PrintableTranscriptProps {
  result: ComputedExamResult;
  institution: InstitutionConfig;
  comparison: ComparisonAnalysis | null;
  lang: Language;
}

export const PrintableTranscript: React.FC<PrintableTranscriptProps> = ({
  result,
  institution,
  comparison,
  lang,
}) => {
  const dict = t(lang);
  const bands = getGradeBands(institution.gradingPreset);
  const { student, exam, classDef } = result;

  const isBn = lang === 'bn';
  const instName = isBn ? institution.nameBn : institution.nameEn;
  const instAddr = isBn ? institution.addressBn : institution.addressEn;
  const examName = isBn ? exam.nameBn : exam.nameEn;
  const className = isBn ? classDef.nameBn : classDef.nameEn;

  return (
    <article
      id="printable-marksheet"
      className="print-sheet rounded-xl border border-slate-200 bg-white p-6 sm:p-8 text-slate-900"
    >
      {/* Institutional Letterhead */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-4">
          <InstitutionCrestSVG className="w-14 h-14 shrink-0" />
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {instName}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              {instAddr} · {isBn ? 'ইআইআইএন' : 'EIIN'}:{' '}
              <span className="font-mono tabular-nums">{formatNumberBn(institution.eiin, lang)}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-emerald-800">
              {isBn ? 'একাডেমিক ট্রান্সক্রিপ্ট / নম্বরপত্র' : 'Official Academic Transcript'} — {examName}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 self-end sm:self-center">
          <div className="text-right text-xs text-slate-500">
            <div>
              {isBn ? 'শিক্ষাবর্ষ' : 'Session'}:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {formatNumberBn(institution.session, lang)}
              </span>
            </div>
            <div className="mt-0.5">
              {isBn ? 'প্রকাশিত' : 'Published'}:{' '}
              <span className="font-mono tabular-nums">{exam.publishedDate}</span>
            </div>
          </div>
          <VerificationSealSVG
            seed={`${student.roll}-${student.regNo}-${exam.id}-${result.gpa}`}
            className="w-14 h-14 shrink-0"
          />
        </div>
      </div>

      {/* Student Metadata & Summary Strip */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 border-b border-slate-200 pb-5">
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'শিক্ষার্থীর নাম:' : 'Student Name:'}</span>
            <span className="font-semibold text-slate-900">{isBn ? student.nameBn : student.nameEn}</span>
          </div>
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'রোল নম্বর:' : 'Roll No:'}</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatNumberBn(student.roll, lang)}
            </span>
          </div>
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'পিতার নাম:' : "Father's Name:"}</span>
            <span className="font-medium text-slate-800">{isBn ? student.fatherNameBn : student.fatherNameEn}</span>
          </div>
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'রেজিস্ট্রেশন নং:' : 'Registration No:'}</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatNumberBn(student.regNo, lang)}
            </span>
          </div>
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'মাতার নাম:' : "Mother's Name:"}</span>
            <span className="font-medium text-slate-800">{isBn ? student.motherNameBn : student.motherNameEn}</span>
          </div>
          <div className="flex justify-between sm:justify-start sm:gap-2 border-b border-slate-100 pb-1">
            <span className="text-slate-500 shrink-0">{isBn ? 'শ্রেণি ও বিভাগ:' : 'Class & Group:'}</span>
            <span className="font-medium text-slate-800">
              {className} · {isBn ? student.groupBn : student.groupEn} ({student.section})
            </span>
          </div>
        </div>

        {/* Highlight GPA & Status Box */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div>
            <div className="text-xs text-slate-500">{dict.gpaLabel}</div>
            <div className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatNumberBn(result.gpa.toFixed(2), lang)}
              <span className="text-xs font-normal text-slate-500">
                {' '}
                / {formatNumberBn(result.maxScale.toFixed(2), lang)}
              </span>
            </div>
            <div className="mt-0.5 text-xs font-medium text-slate-600">
              {isBn ? 'গ্রেড' : 'Grade'}: <span className="font-mono font-bold text-slate-900">{result.overallLetter}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{isBn ? 'ফলাফল ও মেধাক্রম' : 'Status & Rank'}</div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              {result.passed ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {dict.passed}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-red-700">
                  <XCircle className="w-4 h-4 shrink-0" />
                  {dict.failed}
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {dict.meritPos}:{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatOrdinal(result.meritPosition, lang)}
              </span>
              {' / '}
              <span className="font-mono tabular-nums">{formatNumberBn(result.totalStudentsInClass, lang)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Subject-wise Marks & Auto-Grade Table */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700">
              <th className="py-2.5 px-3">{dict.subjectCol}</th>
              <th className="py-2.5 px-2 text-right">{isBn ? 'পূর্ণমান' : 'Full'}</th>
              <th className="py-2.5 px-2 text-right">{dict.writtenCol}</th>
              <th className="py-2.5 px-2 text-right">{dict.mcqCol}</th>
              <th className="py-2.5 px-2 text-right">{dict.practicalCol}</th>
              <th className="py-2.5 px-2 text-right">{dict.totalCol}</th>
              <th className="py-2.5 px-2 text-right">{dict.highestCol}</th>
              <th className="py-2.5 px-3 text-center">{dict.gradeCol}</th>
              <th className="py-2.5 px-3 text-right">{dict.gpCol}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {result.subjects.map((sub) => (
              <tr key={sub.subject.code} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-900">
                    {isBn ? sub.subject.nameBn : sub.subject.nameEn}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {isBn ? 'কোড' : 'Code'}: {formatNumberBn(sub.subject.code, lang)}
                    {sub.subject.isOptional ? ` · ${isBn ? 'ঐচ্ছিক' : 'Optional'}` : ''}
                  </div>
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                  {formatNumberBn(sub.subject.fullMarks, lang)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                  {sub.subject.writtenFull > 0 ? formatNumberBn(sub.written, lang) : '—'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                  {sub.subject.mcqFull > 0 ? formatNumberBn(sub.mcq, lang) : '—'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                  {sub.subject.practicalFull > 0 ? formatNumberBn(sub.practical, lang) : '—'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                  {formatNumberBn(sub.total, lang)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500">
                  {formatNumberBn(sub.classHighest, lang)}
                </td>
                <td className="py-2.5 px-3 text-center">
                  <span
                    className={`font-mono font-bold ${
                      sub.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {sub.letter}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                  {formatNumberBn(sub.point.toFixed(2), lang)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
              <td className="py-2.5 px-3">{isBn ? 'সর্বমোট' : 'Grand Total'}</td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                {formatNumberBn(result.totalFullMarks, lang)}
              </td>
              <td colSpan={3} className="py-2.5 px-2 text-right text-xs font-normal text-slate-600">
                {result.attendancePercent !== undefined
                  ? `${dict.attendance}: ${formatNumberBn(result.attendancePercent, lang)}%`
                  : ''}
              </td>
              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                {formatNumberBn(result.totalObtained, lang)}
              </td>
              <td className="py-2.5 px-2 text-right text-xs font-normal text-slate-500">
                {isBn ? 'ঐচ্ছিক বাদে GPA:' : 'Base GPA:'}{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {formatNumberBn(result.gpaWithoutOptional.toFixed(2), lang)}
                </span>
              </td>
              <td className="py-2.5 px-3 text-center font-mono font-bold">{result.overallLetter}</td>
              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-800">
                {formatNumberBn(result.gpa.toFixed(2), lang)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Concise Print-Included Progress Note + Grading Scale */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-200 text-xs">
        <div className="md:col-span-7">
          <div className="font-semibold text-slate-800 mb-1.5">
            {isBn ? 'গ্রেডিং পদ্ধতি নির্দেশিকা' : 'Auto-Grading Scale Reference'}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 font-mono tabular-nums">
            {bands.map((b) => (
              <span key={b.letter}>
                <strong className="text-slate-900">{b.letter}</strong> ({formatNumberBn(b.minPercent, lang)}–
                {formatNumberBn(Math.floor(b.maxPercent), lang)}%: {formatNumberBn(b.point.toFixed(2), lang)})
              </span>
            ))}
          </div>
          {comparison && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
              <span className="font-semibold text-slate-900">
                {isBn ? 'পূর্বের পরীক্ষার সাথে তুলনা:' : 'Previous Exam Summary:'}
              </span>{' '}
              {isBn ? comparison.previousExam.nameBn : comparison.previousExam.nameEn} (GPA{' '}
              <span className="font-mono tabular-nums">{formatNumberBn(comparison.previousResult.gpa.toFixed(2), lang)}</span>
              ) →{' '}
              <span className="font-mono tabular-nums font-semibold">
                {comparison.gpaDelta >= 0 ? '+' : ''}
                {formatNumberBn(comparison.gpaDelta.toFixed(2), lang)} GPA
              </span>{' '}
              ({comparison.totalMarksDelta >= 0 ? '+' : ''}
              {formatNumberBn(comparison.totalMarksDelta, lang)} {isBn ? 'নম্বর' : 'marks'})
            </div>
          )}
        </div>

        {/* Official Signatures */}
        <div className="md:col-span-5 grid grid-cols-3 gap-3 items-end pt-8 sm:pt-4 text-center text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-1">
              {isBn ? 'শ্রেণি শিক্ষক' : 'Class Teacher'}
            </div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1">
              {isBn ? 'পরীক্ষা নিয়ন্ত্রক' : 'Exam Controller'}
            </div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-1">
              {isBn ? institution.principalTitleBn : institution.principalTitleEn}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
