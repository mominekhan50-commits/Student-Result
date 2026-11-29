import {
  ComparisonAnalysis,
  ComputedExamResult,
  InstitutionConfig,
  Language,
  SmsNotificationLog,
} from '../types/result';
import { formatNumberBn, formatOrdinal } from './grading';

export interface SmsGatewayStatus {
  mode: 'placeholder' | 'live_gateway';
  senderId: string;
  endpointHost: string;
}

export interface SmsDispatchRecipient {
  studentId: string;
  studentName: string;
  roll: string;
  phone: string;
  message: string;
}

export function buildResultSmsMessage(
  result: ComputedExamResult,
  institution: InstitutionConfig,
  comparison: ComparisonAnalysis | null,
  lang: Language
): string {
  const isBn = lang === 'bn';
  const inst = isBn ? institution.nameBn : institution.nameEn;
  const studentName = isBn ? result.student.nameBn : result.student.nameEn;
  const examName = isBn ? result.exam.nameBn : result.exam.nameEn;
  const includeComp = institution.smsSettings?.includeComparisonNote ?? true;

  if (isBn) {
    const statusText = result.passed ? 'উত্তীর্ণ' : 'অকৃতকার্য';
    const base = `${inst}: ${studentName} (রোল: ${formatNumberBn(result.student.roll, 'bn')}), ${examName}-এ ${statusText}। GPA: ${formatNumberBn(result.gpa.toFixed(2), 'bn')} (${result.overallLetter}), মোট নম্বর: ${formatNumberBn(result.totalObtained, 'bn')}, মেধাক্রম: ${formatOrdinal(result.meritPosition, 'bn')}।`;
    if (includeComp && comparison) {
      const deltaStr =
        comparison.gpaDelta >= 0
          ? `+${formatNumberBn(comparison.gpaDelta.toFixed(2), 'bn')} উন্নতি`
          : `${formatNumberBn(Math.abs(comparison.gpaDelta).toFixed(2), 'bn')} হ্রাস`;
      return `${base} পূর্বের তুলনায় GPA ${deltaStr}।`;
    }
    return base;
  }

  const statusText = result.passed ? 'Passed' : 'Failed';
  const base = `${inst}: ${studentName} (Roll: ${result.student.roll}), ${examName} — ${statusText}. GPA: ${result.gpa.toFixed(2)} (${result.overallLetter}), Total: ${result.totalObtained}, Rank: ${formatOrdinal(result.meritPosition, 'en')}.`;
  if (includeComp && comparison) {
    const deltaStr =
      comparison.gpaDelta >= 0
        ? `+${comparison.gpaDelta.toFixed(2)} improved`
        : `-${Math.abs(comparison.gpaDelta).toFixed(2)} declined`;
    return `${base} Vs previous exam: ${deltaStr}.`;
  }
  return base;
}

export async function fetchSmsGatewayStatus(): Promise<SmsGatewayStatus> {
  if (!navigator.onLine) {
    return {
      mode: 'placeholder',
      senderId: 'StudentResult',
      endpointHost: 'api.example-sms-gateway.com',
    };
  }
  try {
    const res = await fetch('/api/sms/config', { cache: 'no-store' });
    if (res.ok) {
      return (await res.json()) as SmsGatewayStatus;
    }
  } catch {
    // fallback to placeholder info
  }
  return {
    mode: 'placeholder',
    senderId: 'StudentResult',
    endpointHost: 'api.example-sms-gateway.com',
  };
}

export async function dispatchResultSmsNotifications(
  examId: string,
  recipients: SmsDispatchRecipient[]
): Promise<SmsNotificationLog[]> {
  const validRecipients = recipients.filter((r) => r.phone.trim().length >= 6);
  if (validRecipients.length === 0) return [];

  const now = new Date().toISOString();

  if (!navigator.onLine) {
    return validRecipients.map((r, idx) => ({
      id: `sms_${Date.now()}_${idx}`,
      examId,
      studentId: r.studentId,
      studentName: r.studentName,
      roll: r.roll,
      phone: r.phone,
      message: r.message,
      status: 'queued_offline',
      providerMode: 'placeholder',
      sentAt: now,
    }));
  }

  try {
    const res = await fetch('/api/sms/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ examId, recipients: validRecipients }),
    });
    if (res.ok) {
      const data = (await res.json()) as { logs: SmsNotificationLog[] };
      return data.logs || [];
    }
  } catch {
    // fallback offline queue on network failure
  }

  return validRecipients.map((r, idx) => ({
    id: `sms_${Date.now()}_${idx}`,
    examId,
    studentId: r.studentId,
    studentName: r.studentName,
    roll: r.roll,
    phone: r.phone,
    message: r.message,
    status: 'queued_offline',
    providerMode: 'placeholder',
    sentAt: now,
  }));
}
