import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Eye, MessageSquare, Send, XCircle } from 'lucide-react';
import { Language, ResultDatabase } from '../types/result';
import { t } from '../i18n/translations';
import {
  computeClassExamResults,
  findPreviousComparison,
  formatNumberBn,
  formatOrdinal,
} from '../utils/grading';
import { buildResultSmsMessage, dispatchResultSmsNotifications } from '../utils/smsService';

interface ClassAnalyticsViewProps {
  db: ResultDatabase;
  lang: Language;
  onUpdateDb: (nextDb: ResultDatabase) => Promise<void>;
  onViewStudentResult: (roll: string, classId: string, examId: string) => void;
}

export const ClassAnalyticsView: React.FC<ClassAnalyticsViewProps> = ({
  db,
  lang,
  onUpdateDb,
  onViewStudentResult,
}) => {
  const dict = t(lang);
  const isBn = lang === 'bn';

  const latestExam = useMemo(
    () => [...db.exams].sort((a, b) => b.order - a.order)[0] || db.exams[0],
    [db.exams]
  );

  const [selectedClassId, setSelectedClassId] = useState(db.classes[0]?.id || '');
  const [selectedExamId, setSelectedExamId] = useState(latestExam?.id || '');
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [smsBanner, setSmsBanner] = useState<string | null>(null);

  const results = useMemo(
    () => computeClassExamResults(db, selectedClassId, selectedExamId),
    [db, selectedClassId, selectedExamId]
  );

  const stats = useMemo(() => {
    if (results.length === 0) {
      return { total: 0, passed: 0, passRate: 0, aPlusCount: 0, avgGpa: 0 };
    }
    const passed = results.filter((r) => r.passed).length;
    const aPlusCount = results.filter((r) => r.overallLetter === 'A+').length;
    const avgGpa = results.reduce((acc, r) => acc + r.gpa, 0) / results.length;
    return {
      total: results.length,
      passed,
      passRate: Math.round((passed / results.length) * 100),
      aPlusCount,
      avgGpa: Number(avgGpa.toFixed(2)),
    };
  }, [results]);

  const subjectAverages = useMemo(() => {
    const classDef = db.classes.find((c) => c.id === selectedClassId);
    if (!classDef || results.length === 0) return [];
    return classDef.subjects.map((sub) => {
      const scores = results
        .map((r) => r.subjects.find((s) => s.subject.code === sub.code))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      const avg =
        scores.length > 0
          ? Math.round(scores.reduce((acc, s) => acc + s.total, 0) / scores.length)
          : 0;
      const highest = scores.length > 0 ? Math.max(...scores.map((s) => s.total)) : 0;
      return {
        code: sub.code,
        name: isBn ? sub.nameBn : sub.nameEn,
        full: sub.fullMarks,
        avg,
        highest,
      };
    });
  }, [db.classes, selectedClassId, results, isBn]);

  const eligibleRecipients = useMemo(
    () => results.filter((r) => (r.student.guardianPhone || '').trim().length >= 6),
    [results]
  );

  const sampleSmsPreview = useMemo(() => {
    if (eligibleRecipients.length === 0) return '';
    const first = eligibleRecipients[0];
    const comp = findPreviousComparison(db, first);
    return buildResultSmsMessage(first, db.institution, comp, lang);
  }, [eligibleRecipients, db, lang]);

  const handlePublishAndSendSms = async () => {
    if (eligibleRecipients.length === 0 || isSendingSms) return;
    setIsSendingSms(true);
    try {
      const payload = eligibleRecipients.map((r) => {
        const comp = findPreviousComparison(db, r);
        return {
          studentId: r.student.id,
          studentName: isBn ? r.student.nameBn : r.student.nameEn,
          roll: r.student.roll,
          phone: r.student.guardianPhone!.trim(),
          message: buildResultSmsMessage(r, db.institution, comp, lang),
        };
      });

      const newLogs = await dispatchResultSmsNotifications(selectedExamId, payload);
      const updatedExams = db.exams.map((ex) =>
        ex.id === selectedExamId
          ? { ...ex, isPublished: true, publishedDate: new Date().toISOString().slice(0, 10) }
          : ex
      );

      await onUpdateDb({
        ...db,
        exams: updatedExams,
        smsLogs: [...newLogs, ...(db.smsLogs || [])],
      });

      const sentCount = newLogs.filter(
        (l) => l.status === 'sent' || l.status === 'simulated_placeholder'
      ).length;
      const queuedCount = newLogs.filter((l) => l.status === 'queued_offline').length;

      setSmsBanner(
        queuedCount > 0
          ? isBn
            ? `${formatNumberBn(queuedCount, lang)} টি SMS অফলাইনে কিউ করা হয়েছে; অনলাইন হলে সিঙ্ক হবে।`
            : `${queuedCount} SMS notifications queued offline.`
          : isBn
            ? `ফলাফল প্রকাশিত হয়েছে এবং ${formatNumberBn(sentCount, lang)} জন অভিভাবকের নম্বরে স্বয়ংক্রিয় SMS পাঠানো হয়েছে (Placeholder Gateway)।`
            : `Result published and ${sentCount} automated SMS notifications dispatched.`
      );
      setTimeout(() => setSmsBanner(null), 5000);
    } finally {
      setIsSendingSms(false);
    }
  };

  const recentExamSmsLogs = useMemo(() => {
    return (db.smsLogs || []).filter((l) => l.examId === selectedExamId).slice(0, 20);
  }, [db.smsLogs, selectedExamId]);

  return (
    <div className="space-y-6">
      {/* Header + Selectors */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.analyticsTitle}</h1>
            <p className="mt-1 text-sm text-slate-600">{dict.analyticsSubtitle}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              aria-label={dict.selectClass}
            >
              {db.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {isBn ? cls.nameBn : cls.nameEn}
                </option>
              ))}
            </select>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              aria-label={dict.selectExam}
            >
              {db.exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {isBn ? ex.nameBn : ex.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'মোট পরীক্ষার্থী' : 'Total Examinees'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatNumberBn(stats.total, lang)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'পাসের হার' : 'Pass Rate'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {formatNumberBn(stats.passRate, lang)}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {formatNumberBn(stats.passed, lang)} / {formatNumberBn(stats.total, lang)}{' '}
              {isBn ? 'উত্তীর্ণ' : 'Passed'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'A+ প্রাপ্ত সংখ্যা' : 'A+ Achievers'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatNumberBn(stats.aPlusCount, lang)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'গড় জিপিএ' : 'Class Avg GPA'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatNumberBn(stats.avgGpa.toFixed(2), lang)}
            </div>
          </div>
        </div>
      </section>

      {/* Automated Result Publish & SMS Dispatch Panel */}
      {results.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-emerald-700 shrink-0" />
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn
                    ? 'ফলাফল প্রকাশ ও স্বয়ংক্রিয় অভিভাবক SMS বিজ্ঞপ্তি'
                    : 'Publish Results & Trigger Automated Guardian SMS'}
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                {isBn
                  ? `এই শ্রেণির ${formatNumberBn(eligibleRecipients.length, lang)} জন শিক্ষার্থী/অভিভাবকের মোবাইল নম্বর নিবন্ধিত রয়েছে। ফলাফল প্রকাশ বাটনে ক্লিক করলে প্লেসহোল্ডার SMS গেটওয়ে API এর মাধ্যমে স্বয়ংক্রিয়ভাবে রেজাল্ট পাঠানো হবে।`
                  : `${eligibleRecipients.length} students have guardian phone numbers on file. Publishing dispatches automated SMS notifications via the server SMS gateway API.`}
              </p>
            </div>

            <button
              type="button"
              onClick={handlePublishAndSendSms}
              disabled={isSendingSms || eligibleRecipients.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {isSendingSms
                ? isBn
                  ? 'SMS পাঠানো হচ্ছে...'
                  : 'Sending SMS...'
                : isBn
                  ? `ফলাফল প্রকাশ ও SMS পাঠান (${formatNumberBn(eligibleRecipients.length, lang)})`
                  : `Publish & Send SMS (${eligibleRecipients.length})`}
            </button>
          </div>

          {sampleSmsPreview && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">
                {isBn ? 'SMS বার্তার নমুনা:' : 'Sample SMS Preview:'}
              </span>{' '}
              {sampleSmsPreview}
            </div>
          )}

          {smsBanner && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{smsBanner}</span>
            </div>
          )}
        </section>
      )}

      {/* Merit List Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {isBn ? 'স্বয়ংক্রিয় মেধাতালিকা' : 'Auto-Ranked Merit List'}
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {isBn ? 'জিপিএ ও মোট নম্বরের ভিত্তিতে ক্রমবিন্যাসিত' : 'Ranked by GPA then Total Marks'}
          </span>
        </div>

        {results.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {isBn
              ? 'এই শ্রেণি ও পরীক্ষার জন্য এখনো কোনো নম্বর এন্ট্রি করা হয়নি।'
              : 'No marks entered yet for this class and exam.'}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="py-2.5 px-3">{dict.meritPos}</th>
                  <th className="py-2.5 px-3">{isBn ? 'রোল' : 'Roll'}</th>
                  <th className="py-2.5 px-3">{isBn ? 'নাম ও অভিভাবকের মোবাইল' : 'Name & Guardian Phone'}</th>
                  <th className="py-2.5 px-3 text-right">{dict.totalMarks}</th>
                  <th className="py-2.5 px-3 text-right">{dict.gpaLabel}</th>
                  <th className="py-2.5 px-3 text-center">{dict.gradeCol}</th>
                  <th className="py-2.5 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="py-2.5 px-3 text-right">{isBn ? 'পদক্ষেপ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {results.map((r) => (
                  <tr key={r.student.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-slate-900">
                      {formatOrdinal(r.meritPosition, lang)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                      {formatNumberBn(r.student.roll, lang)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">
                        {isBn ? r.student.nameBn : r.student.nameEn}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {r.student.guardianPhone || '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatNumberBn(r.totalObtained, lang)} / {formatNumberBn(r.totalFullMarks, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatNumberBn(r.gpa.toFixed(2), lang)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900">
                      {r.overallLetter}
                    </td>
                    <td className="py-2.5 px-3">
                      {r.passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {dict.passed}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          {dict.failed} ({formatNumberBn(r.failedSubjectsCount, lang)})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onViewStudentResult(r.student.roll, selectedClassId, selectedExamId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isBn ? 'মার্কশিট' : 'Transcript'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SMS Dispatch Log Table */}
      {recentExamSmsLogs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              {isBn ? 'SMS প্রেরণ তালিকা (Dispatch Log)' : 'Automated SMS Dispatch Log'}
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {formatNumberBn(recentExamSmsLogs.length, lang)} {isBn ? 'টি রেকর্ড' : 'records'}
            </span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="py-2 px-3">{isBn ? 'রোল' : 'Roll'}</th>
                  <th className="py-2 px-3">{isBn ? 'শিক্ষার্থী' : 'Student'}</th>
                  <th className="py-2 px-3">{isBn ? 'মোবাইল' : 'Phone'}</th>
                  <th className="py-2 px-3">{isBn ? 'SMS বার্তা' : 'Message'}</th>
                  <th className="py-2 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentExamSmsLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">
                      {formatNumberBn(log.roll, lang)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {log.studentName}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {log.phone}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 max-w-md">{log.message}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {log.status === 'sent' || log.status === 'simulated_placeholder' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {log.status === 'sent'
                            ? isBn
                              ? 'প্রেরিত'
                              : 'Sent'
                            : isBn
                              ? 'প্লেসহোল্ডার প্রেরিত'
                              : 'Placeholder Sent'}
                        </span>
                      ) : log.status === 'queued_offline' ? (
                        <span className="text-xs font-medium text-amber-700">
                          {isBn ? 'অফলাইন কিউ' : 'Queued Offline'}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-red-700">
                          {isBn ? 'ব্যর্থ' : 'Failed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Subject-Wise Average vs Highest */}
      {subjectAverages.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900 pb-4 border-b border-slate-200">
            {isBn ? 'বিষয়ভিত্তিক শ্রেণি গড় ও সর্বোচ্চ নম্বর' : 'Subject-Wise Class Average vs Highest'}
          </h2>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {subjectAverages.map((sub) => {
              const avgPct = Math.min(100, Math.round((sub.avg / sub.full) * 100));
              const highPct = Math.min(100, Math.round((sub.highest / sub.full) * 100));
              return (
                <div key={sub.code} className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>{sub.name}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {isBn ? 'গড়' : 'Avg'}: {formatNumberBn(sub.avg, lang)} · {isBn ? 'সর্বোচ্চ' : 'Max'}:{' '}
                      {formatNumberBn(sub.highest, lang)} / {formatNumberBn(sub.full, lang)}
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 bg-slate-100 rounded-sm overflow-hidden relative">
                    <div
                      className="absolute inset-y-0 left-0 bg-emerald-200"
                      style={{ width: `${highPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-emerald-700"
                      style={{ width: `${avgPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
