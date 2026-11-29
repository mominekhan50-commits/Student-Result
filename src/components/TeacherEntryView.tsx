import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarPlus,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Lock,
  LogOut,
  MessageSquare,
  Pencil,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AuthSessionUser,
  ComputedExamResult,
  ExamDefinition,
  Language,
  RawSubjectMark,
  ResultDatabase,
  StudentRecord,
  SubjectTeacher,
} from '../types/result';
import { t } from '../i18n/translations';
import {
  computeClassExamResults,
  evaluateSubjectMark,
  findPreviousComparison,
  formatNumberBn,
  formatOrdinal,
  getMaxScale,
  pointToOverallLetter,
} from '../utils/grading';
import { buildResultSmsMessage, dispatchResultSmsNotifications } from '../utils/smsService';
import { RoleAuthPanel } from './RoleAuthPanel';

interface TeacherEntryViewProps {
  db: ResultDatabase;
  lang: Language;
  sessionUser: AuthSessionUser | null;
  authToken: string | null;
  onAuthenticated: (token: string, user: AuthSessionUser) => void;
  onLogout: () => void;
  onUpdateDb: (nextDb: ResultDatabase) => Promise<void>;
  onViewStudentResult: (roll: string, classId: string, examId: string) => void;
}

type EntryMode = 'all_results' | 'single' | 'batch' | 'student_csv' | 'teachers';

export const TeacherEntryView: React.FC<TeacherEntryViewProps> = ({
  db,
  lang,
  sessionUser,
  authToken,
  onAuthenticated,
  onLogout,
  onUpdateDb,
  onViewStudentResult,
}) => {
  const dict = t(lang);
  const isBn = lang === 'bn';

  const latestExam = useMemo(
    () => [...db.exams].sort((a, b) => b.order - a.order)[0] || db.exams[0],
    [db.exams]
  );

  const isHeadOrAdmin =
    sessionUser?.role === 'school_admin' || sessionUser?.role === 'main_admin';
  const isTeacher = sessionUser?.role === 'teacher';

  const allowedSubjectCodes = useMemo(() => {
    if (isHeadOrAdmin) return null; // null = unrestricted access to all subjects
    if (isTeacher) {
      const freshTeacher = db.teachers.find((t) => t.id === sessionUser?.teacherId);
      return freshTeacher?.assignedSubjectCodes || sessionUser?.assignedSubjectCodes || [];
    }
    return [];
  }, [isHeadOrAdmin, isTeacher, db.teachers, sessionUser]);

  const canEditSubject = (code: string) => {
    if (allowedSubjectCodes === null) return true;
    return allowedSubjectCodes.includes(code);
  };

  const [mode, setMode] = useState<EntryMode>(isHeadOrAdmin ? 'all_results' : 'single');

  // Switch Head/Admin automatically to 'all_results' when logging in
  React.useEffect(() => {
    if (isHeadOrAdmin) {
      setMode('all_results');
    } else if (isTeacher && (mode === 'all_results' || mode === 'teachers')) {
      setMode('single');
    }
  }, [isHeadOrAdmin, isTeacher]);

  const [selectedClassId, setSelectedClassId] = useState(db.classes[0]?.id || '');
  const [selectedExamId, setSelectedExamId] = useState(latestExam?.id || '');

  // All-Results Master Tabulation Filters
  const [masterClassFilter, setMasterClassFilter] = useState<string>(db.classes[0]?.id || '__ALL__');
  const [masterStatusFilter, setMasterStatusFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const [masterSearch, setMasterSearch] = useState('');

  const classDef = useMemo(
    () => db.classes.find((c) => c.id === selectedClassId) || db.classes[0],
    [db.classes, selectedClassId]
  );

  const editableSubjectsInClass = useMemo(() => {
    if (!classDef) return [];
    return classDef.subjects.filter((s) => canEditSubject(s.code));
  }, [classDef, allowedSubjectCodes]);

  const classStudents = useMemo(
    () => db.students.filter((s) => s.classId === selectedClassId),
    [db.students, selectedClassId]
  );

  const [selectedStudentId, setSelectedStudentId] = useState(classStudents[0]?.id || '');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState(
    editableSubjectsInClass[0]?.code || classDef?.subjects[0]?.code || ''
  );

  React.useEffect(() => {
    if (!classStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classStudents[0]?.id || '');
    }
  }, [classStudents, selectedStudentId]);

  React.useEffect(() => {
    const validList =
      editableSubjectsInClass.length > 0 ? editableSubjectsInClass : classDef?.subjects || [];
    if (validList.length > 0 && !validList.some((sub) => sub.code === selectedSubjectCode)) {
      setSelectedSubjectCode(validList[0].code);
    }
  }, [editableSubjectsInClass, classDef, selectedSubjectCode]);

  const [draftMarks, setDraftMarks] = useState<Record<string, RawSubjectMark>>({});
  const [draftAttendance, setDraftAttendance] = useState<number>(90);
  const [draftPhone, setDraftPhone] = useState<string>('');
  const [sendSmsOnSave, setSendSmsOnSave] = useState<boolean>(
    db.institution.smsSettings?.autoSendOnPublish ?? true
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (!selectedStudentId || !selectedExamId || !classDef) return;
    const existing = db.examMarks.find(
      (m) => m.studentId === selectedStudentId && m.examId === selectedExamId
    );
    const initial: Record<string, RawSubjectMark> = {};
    for (const sub of classDef.subjects) {
      const m = existing?.marks[sub.code];
      initial[sub.code] = {
        written: m?.written ?? 0,
        mcq: m?.mcq ?? 0,
        practical: m?.practical ?? 0,
        updatedByName: m?.updatedByName,
        updatedByRole: m?.updatedByRole,
      };
    }
    setDraftMarks(initial);
    setDraftAttendance(existing?.attendancePercent ?? 90);
    const stu = db.students.find((s) => s.id === selectedStudentId);
    setDraftPhone(stu?.guardianPhone || '');
  }, [db.examMarks, db.students, selectedStudentId, selectedExamId, classDef]);

  const livePreview = useMemo(() => {
    if (!classDef) return null;
    const evaluated = classDef.subjects.map((sub) =>
      evaluateSubjectMark(sub, draftMarks[sub.code], db.institution)
    );
    const compulsory = evaluated.filter((e) => !e.subject.isOptional);
    const optional = evaluated.filter((e) => e.subject.isOptional);
    const passed = compulsory.length > 0 && compulsory.every((e) => e.passed);
    const maxScale = getMaxScale(db.institution.gradingPreset);

    let gpa = 0;
    if (passed) {
      const baseSum = compulsory.reduce((acc, e) => acc + e.point, 0);
      if (db.institution.useOptionalSubjectBonus && optional.length > 0) {
        const bonus = optional.reduce((acc, e) => acc + Math.max(0, e.point - 2.0), 0);
        gpa = Number(Math.min(maxScale, (baseSum + bonus) / compulsory.length).toFixed(2));
      } else {
        gpa = Number((baseSum / compulsory.length).toFixed(2));
      }
    }
    const totalObtained = evaluated.reduce((acc, e) => acc + e.total, 0);
    const totalFull = evaluated.reduce((acc, e) => acc + e.subject.fullMarks, 0);
    const overallLetter = pointToOverallLetter(gpa, db.institution.gradingPreset, passed);

    return { evaluated, passed, gpa, maxScale, totalObtained, totalFull, overallLetter };
  }, [classDef, draftMarks, db.institution]);

  // All Results Master Computation
  const masterClassDef = useMemo(
    () => (masterClassFilter === '__ALL__' ? null : db.classes.find((c) => c.id === masterClassFilter) || null),
    [db.classes, masterClassFilter]
  );

  const masterResults = useMemo(() => {
    let list: ComputedExamResult[] = [];
    if (masterClassFilter === '__ALL__') {
      for (const cls of db.classes) {
        list.push(...computeClassExamResults(db, cls.id, selectedExamId));
      }
    } else {
      list = computeClassExamResults(db, masterClassFilter, selectedExamId);
    }

    if (masterStatusFilter === 'passed') {
      list = list.filter((r) => r.passed);
    } else if (masterStatusFilter === 'failed') {
      list = list.filter((r) => !r.passed);
    }

    const q = masterSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.student.roll.toLowerCase().includes(q) ||
          r.student.regNo.toLowerCase().includes(q) ||
          r.student.nameBn.toLowerCase().includes(q) ||
          r.student.nameEn.toLowerCase().includes(q) ||
          (r.student.guardianPhone || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [db, masterClassFilter, selectedExamId, masterStatusFilter, masterSearch]);

  const masterSummary = useMemo(() => {
    const total = masterResults.length;
    if (total === 0) return { total: 0, passed: 0, failed: 0, passRate: 0, aPlus: 0, avgGpa: 0 };
    const passed = masterResults.filter((r) => r.passed).length;
    const failed = total - passed;
    const aPlus = masterResults.filter((r) => r.overallLetter === 'A+').length;
    const avgGpa = Number(
      (masterResults.reduce((acc, r) => acc + r.gpa, 0) / total).toFixed(2)
    );
    return {
      total,
      passed,
      failed,
      passRate: Math.round((passed / total) * 100),
      aPlus,
      avgGpa,
    };
  }, [masterResults]);

  const handleExportMasterCsv = () => {
    if (masterResults.length === 0) return;
    const subjectHeaders = masterClassDef
      ? masterClassDef.subjects.map((s) => `${s.nameEn} (${s.code})`)
      : [];
    const header = [
      'Class',
      'Roll',
      'RegNo',
      'Name',
      ...subjectHeaders,
      'Total',
      'FullMarks',
      'GPA',
      'Grade',
      'Merit',
      'Status',
    ];
    const rows = masterResults.map((r) => {
      const subjectCells = masterClassDef
        ? masterClassDef.subjects.map((sub) => {
            const found = r.subjects.find((s) => s.subject.code === sub.code);
            return found ? `${found.total} (${found.letter})` : '—';
          })
        : [];
      return [
        `"${r.classDef.nameEn}"`,
        r.student.roll,
        r.student.regNo,
        `"${r.student.nameEn}"`,
        ...subjectCells,
        r.totalObtained,
        r.totalFullMarks,
        r.gpa.toFixed(2),
        r.overallLetter,
        r.meritPosition,
        r.passed ? 'Passed' : 'Failed',
      ].join(',');
    });
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `all_results_${masterClassFilter}_${selectedExamId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleJumpToEditStudent = (r: ComputedExamResult) => {
    setSelectedClassId(r.classDef.id);
    setSelectedStudentId(r.student.id);
    setMode('single');
  };

  const persistTeacherMarks = async (
    entries: Array<{
      studentId: string;
      marks: Record<string, RawSubjectMark>;
      attendancePercent?: number;
    }>
  ): Promise<ResultDatabase | null> => {
    setErrorNotice(null);
    if (navigator.onLine && authToken) {
      try {
        const res = await fetch('/api/marks/teacher-save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ examId: selectedExamId, entries }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorNotice(data.error || 'Failed to save marks');
          return null;
        }
        const nextDb: ResultDatabase = { ...db, examMarks: data.examMarks };
        await onUpdateDb(nextDb);
        return nextDb;
      } catch {
        // Fall through to offline save
      }
    }

    const nextExamMarks = [...db.examMarks];
    const now = new Date().toISOString();
    const actorName = sessionUser?.name || 'Teacher';
    const actorRole = sessionUser?.role === 'teacher' ? 'teacher' : 'school_admin';

    for (const entry of entries) {
      const idx = nextExamMarks.findIndex(
        (m) => m.studentId === entry.studentId && m.examId === selectedExamId
      );
      const taggedMarks: Record<string, RawSubjectMark> = {};
      for (const [code, val] of Object.entries(entry.marks)) {
        if (!canEditSubject(code)) continue;
        taggedMarks[code] = {
          ...val,
          updatedByName: actorName,
          updatedByRole: actorRole,
          updatedAt: now,
        };
      }
      if (idx >= 0) {
        nextExamMarks[idx] = {
          ...nextExamMarks[idx],
          marks: { ...nextExamMarks[idx].marks, ...taggedMarks },
          attendancePercent:
            isHeadOrAdmin && entry.attendancePercent !== undefined
              ? entry.attendancePercent
              : nextExamMarks[idx].attendancePercent,
          updatedAt: now,
        };
      } else {
        nextExamMarks.push({
          studentId: entry.studentId,
          examId: selectedExamId,
          marks: taggedMarks,
          attendancePercent: entry.attendancePercent ?? 90,
          updatedAt: now,
        });
      }
    }
    const nextDb: ResultDatabase = { ...db, examMarks: nextExamMarks };
    await onUpdateDb(nextDb);
    return nextDb;
  };

  const handleSaveSingle = async () => {
    if (!selectedStudentId || !selectedExamId) return;
    const allowedOnly: Record<string, RawSubjectMark> = {};
    for (const [code, val] of Object.entries(draftMarks)) {
      if (canEditSubject(code)) {
        allowedOnly[code] = val;
      }
    }

    let updatedDb = await persistTeacherMarks([
      {
        studentId: selectedStudentId,
        marks: allowedOnly,
        attendancePercent: isHeadOrAdmin ? draftAttendance : undefined,
      },
    ]);
    if (!updatedDb) return;

    if (isHeadOrAdmin) {
      const updatedStudents = updatedDb.students.map((s) =>
        s.id === selectedStudentId ? { ...s, guardianPhone: draftPhone.trim() } : s
      );
      updatedDb = { ...updatedDb, students: updatedStudents };
      await onUpdateDb(updatedDb);
    }

    let smsSummary = '';
    if (sendSmsOnSave && draftPhone.trim().length >= 6) {
      const computedList = computeClassExamResults(updatedDb, selectedClassId, selectedExamId);
      const stuResult = computedList.find((r) => r.student.id === selectedStudentId);
      if (stuResult) {
        const comp = findPreviousComparison(updatedDb, stuResult);
        const msg = buildResultSmsMessage(stuResult, updatedDb.institution, comp, lang);
        const logs = await dispatchResultSmsNotifications(selectedExamId, [
          {
            studentId: stuResult.student.id,
            studentName: isBn ? stuResult.student.nameBn : stuResult.student.nameEn,
            roll: stuResult.student.roll,
            phone: draftPhone.trim(),
            message: msg,
          },
        ]);
        updatedDb = { ...updatedDb, smsLogs: [...logs, ...(updatedDb.smsLogs || [])] };
        await onUpdateDb(updatedDb);
        if (logs.length > 0) {
          smsSummary = isBn
            ? ` অভিভাবকের নম্বরে (${draftPhone.trim()}) অটো-SMS পাঠানো হয়েছে।`
            : ` Automated SMS sent to ${draftPhone.trim()}.`;
        }
      }
    }

    setSaveNotice(`${dict.savedSuccess}${smsSummary}`);
    setTimeout(() => setSaveNotice(null), 4500);
  };

  // Batch grid state
  const [batchDraft, setBatchDraft] = useState<Record<string, RawSubjectMark>>({});
  React.useEffect(() => {
    const next: Record<string, RawSubjectMark> = {};
    for (const stu of classStudents) {
      const entry = db.examMarks.find(
        (m) => m.studentId === stu.id && m.examId === selectedExamId
      );
      const raw = entry?.marks[selectedSubjectCode];
      next[stu.id] = {
        written: raw?.written ?? 0,
        mcq: raw?.mcq ?? 0,
        practical: raw?.practical ?? 0,
      };
    }
    setBatchDraft(next);
  }, [db.examMarks, classStudents, selectedExamId, selectedSubjectCode]);

  const activeSubject =
    classDef?.subjects.find((s) => s.code === selectedSubjectCode) || classDef?.subjects[0];

  const handleSaveBatch = async () => {
    if (!activeSubject || !canEditSubject(activeSubject.code)) return;
    const entries = classStudents.map((stu) => ({
      studentId: stu.id,
      marks: {
        [activeSubject.code]: batchDraft[stu.id] || { written: 0, mcq: 0, practical: 0 },
      },
    }));
    const ok = await persistTeacherMarks(entries);
    if (!ok) return;
    setSaveNotice(
      isBn
        ? `${activeSubject.nameBn}-এর সকল শিক্ষার্থীর নম্বর সংরক্ষিত ও অটো-গ্রেড হয়েছে।`
        : `Saved & auto-graded all students for ${activeSubject.nameEn}.`
    );
    setTimeout(() => setSaveNotice(null), 3500);
  };

  // Add Student, Exam & CSV state (School Head only)
  const [newRoll, setNewRoll] = useState('');
  const [newReg, setNewReg] = useState('');
  const [newNameBn, setNewNameBn] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newFatherBn, setNewFatherBn] = useState('');
  const [newMotherBn, setNewMotherBn] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newSection, setNewSection] = useState('A');
  const [csvText, setCsvText] = useState('');

  const [newExamBn, setNewExamBn] = useState('');
  const [newExamEn, setNewExamEn] = useState('');

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadOrAdmin || !newRoll.trim() || (!newNameBn.trim() && !newNameEn.trim())) return;
    const id = `stu_${Date.now()}`;
    const student: StudentRecord = {
      id,
      roll: newRoll.trim(),
      regNo: newReg.trim() || `2026${newRoll.trim().padStart(6, '0')}`,
      nameBn: newNameBn.trim() || newNameEn.trim(),
      nameEn: newNameEn.trim() || newNameBn.trim(),
      fatherNameBn: newFatherBn.trim() || '—',
      fatherNameEn: newFatherBn.trim() || '—',
      motherNameBn: newMotherBn.trim() || '—',
      motherNameEn: newMotherBn.trim() || '—',
      guardianPhone: newPhone.trim() || undefined,
      classId: selectedClassId,
      groupBn: selectedClassId.includes('sci') ? 'বিজ্ঞান' : 'ব্যবসায় শিক্ষা',
      groupEn: selectedClassId.includes('sci') ? 'Science' : 'Business Studies',
      section: newSection.trim() || 'A',
    };
    await onUpdateDb({ ...db, students: [...db.students, student] });
    setSelectedStudentId(id);
    setMode('single');
    setNewRoll('');
    setNewReg('');
    setNewNameBn('');
    setNewNameEn('');
    setNewFatherBn('');
    setNewMotherBn('');
    setNewPhone('');
    setSaveNotice(
      isBn ? 'নতুন শিক্ষার্থী যুক্ত হয়েছে! এখন নম্বর এন্ট্রি করুন।' : 'Student added! Enter marks now.'
    );
    setTimeout(() => setSaveNotice(null), 3500);
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadOrAdmin || (!newExamBn.trim() && !newExamEn.trim())) return;
    const nextOrder = db.exams.reduce((m, ex) => Math.max(m, ex.order), 0) + 1;
    const newExam: ExamDefinition = {
      id: `exam_${Date.now()}`,
      nameBn: newExamBn.trim() || newExamEn.trim(),
      nameEn: newExamEn.trim() || newExamBn.trim(),
      order: nextOrder,
      publishedDate: new Date().toISOString().slice(0, 10),
      isPublished: false,
    };
    await onUpdateDb({ ...db, exams: [...db.exams, newExam] });
    setSelectedExamId(newExam.id);
    setNewExamBn('');
    setNewExamEn('');
    setSaveNotice(isBn ? 'নতুন পরীক্ষা ডাটাবেসে যুক্ত হয়েছে!' : 'New exam added to database!');
    setTimeout(() => setSaveNotice(null), 3500);
  };

  const handleDownloadCsvTemplate = () => {
    if (!activeSubject) return;
    const header = 'Roll,Written,MCQ,Practical';
    const rows = classStudents.map((stu) => {
      const m = batchDraft[stu.id] || { written: 0, mcq: 0, practical: 0 };
      return `${stu.roll},${m.written},${m.mcq},${m.practical}`;
    });
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marks_${selectedClassId}_${activeSubject.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async () => {
    if (!activeSubject || !csvText.trim() || !canEditSubject(activeSubject.code)) return;
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const entries: Array<{ studentId: string; marks: Record<string, RawSubjectMark> }> = [];
    for (const line of lines) {
      if (line.toLowerCase().startsWith('roll')) continue;
      const parts = line.split(',').map((p) => p.trim());
      const stu = classStudents.find((s) => s.roll === parts[0]);
      if (!stu) continue;
      entries.push({
        studentId: stu.id,
        marks: {
          [activeSubject.code]: {
            written: Math.max(0, Math.min(activeSubject.writtenFull, Number(parts[1]) || 0)),
            mcq: Math.max(0, Math.min(activeSubject.mcqFull, Number(parts[2]) || 0)),
            practical: Math.max(0, Math.min(activeSubject.practicalFull, Number(parts[3]) || 0)),
          },
        },
      });
    }
    if (entries.length === 0) return;
    const ok = await persistTeacherMarks(entries);
    if (!ok) return;
    setCsvText('');
    setSaveNotice(
      isBn
        ? `${formatNumberBn(entries.length, lang)} জন শিক্ষার্থীর CSV নম্বর ইমপোর্ট ও অটো-গ্রেড সম্পন্ন!`
        : `Imported & auto-graded ${entries.length} student rows from CSV.`
    );
    setTimeout(() => setSaveNotice(null), 4000);
  };

  // Teacher & Co-Head Management (School Head / Main Admin only)
  const allUniqueSubjects = useMemo(() => {
    const map = new Map<string, { code: string; nameBn: string; nameEn: string }>();
    for (const cls of db.classes) {
      for (const s of cls.subjects) {
        if (!map.has(s.code)) {
          map.set(s.code, { code: s.code, nameBn: s.nameBn, nameEn: s.nameEn });
        }
      }
    }
    return Array.from(map.values());
  }, [db.classes]);

  const [tchRole, setTchRole] = useState<'teacher' | 'school_admin'>('teacher');
  const [tchNameBn, setTchNameBn] = useState('');
  const [tchNameEn, setTchNameEn] = useState('');
  const [tchUsername, setTchUsername] = useState('');
  const [tchPassword, setTchPassword] = useState('');
  const [tchSubjects, setTchSubjects] = useState<string[]>([]);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadOrAdmin || !authToken) return;
    setErrorNotice(null);

    const payload: Partial<SubjectTeacher> = {
      id: editingTeacherId || undefined,
      role: tchRole,
      nameBn: tchNameBn.trim() || tchNameEn.trim(),
      nameEn: tchNameEn.trim() || tchNameBn.trim(),
      username: tchUsername.trim().toLowerCase(),
      assignedSubjectCodes: tchRole === 'school_admin' ? [] : tchSubjects,
      active: true,
    };

    try {
      const res = await fetch('/api/teachers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          action: 'upsert',
          teacher: payload,
          password: tchPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorNotice(data.error || 'Could not save account');
        return;
      }
      await onUpdateDb({ ...db, teachers: data.teachers });
      setEditingTeacherId(null);
      setTchRole('teacher');
      setTchNameBn('');
      setTchNameEn('');
      setTchUsername('');
      setTchPassword('');
      setTchSubjects([]);
      setSaveNotice(
        isBn
          ? 'অ্যাকাউন্ট ও দায়িত্ব সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Staff / Admin account saved successfully.'
      );
      setTimeout(() => setSaveNotice(null), 3500);
    } catch {
      setErrorNotice(isBn ? 'সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে।' : 'Server error while saving account.');
    }
  };

  const handleDeleteTeacher = async (teacher: SubjectTeacher) => {
    if (!isHeadOrAdmin || !authToken) return;
    try {
      const res = await fetch('/api/teachers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action: 'delete', teacher }),
      });
      const data = await res.json();
      if (res.ok) {
        await onUpdateDb({ ...db, teachers: data.teachers });
      }
    } catch {
      // ignore
    }
  };

  const startEditTeacher = (tch: SubjectTeacher) => {
    setEditingTeacherId(tch.id);
    setTchRole(tch.role === 'school_admin' ? 'school_admin' : 'teacher');
    setTchNameBn(tch.nameBn);
    setTchNameEn(tch.nameEn);
    setTchUsername(tch.username);
    setTchSubjects(tch.assignedSubjectCodes || []);
    setTchPassword('');
  };

  // Gate entry workspace until signed in
  if (!sessionUser || !authToken) {
    return (
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.teacherTitle}</h1>
          <p className="mt-1 text-sm text-slate-600">{dict.teacherSubtitle}</p>
        </section>

        <RoleAuthPanel
          lang={lang}
          allowedRoles={['school_admin', 'teacher', 'main_admin']}
          teachers={db.teachers}
          defaultRole="school_admin"
          onAuthenticated={onAuthenticated}
        />
      </div>
    );
  }

  const selectedStudent = classStudents.find((s) => s.id === selectedStudentId);

  return (
    <div className="space-y-6">
      {/* Header & Role Identity Bar */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-800 mb-1">
              {isHeadOrAdmin ? (
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {sessionUser.name} ·{' '}
                  {isBn
                    ? 'সকল রেজাল্ট, মার্কস ও শিক্ষক-অ্যাডমিন নিয়ন্ত্রণ'
                    : 'Full Results, Marks & Staff Control'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4" />
                  {sessionUser.name} ·{' '}
                  {isBn ? 'নির্ধারিত বিষয় কোড:' : 'Assigned Subjects:'}{' '}
                  <span className="font-mono">{(allowedSubjectCodes || []).join(', ') || '—'}</span>
                </span>
              )}
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                {isBn ? 'ভূমিকা পরিবর্তন / লগআউট' : 'Switch Role'}
              </button>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.teacherTitle}</h1>
          </div>

          {/* Segmented Control Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {isHeadOrAdmin && (
              <button
                type="button"
                onClick={() => setMode('all_results')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'all_results'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5 text-emerald-700" />
                {dict.allResultsTab}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'single' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dict.singleEntryTab}
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'batch' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dict.batchGridTab}
            </button>
            <button
              type="button"
              onClick={() => setMode('student_csv')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'student_csv' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dict.addStudentTab}
            </button>
            {isHeadOrAdmin && (
              <button
                type="button"
                onClick={() => setMode('teachers')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'teachers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dict.manageTeachersTab}
              </button>
            )}
          </div>
        </div>

        {/* Shared Class & Exam Context Selectors (for Entry Tabs) */}
        {mode !== 'teachers' && mode !== 'all_results' && (
          <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {dict.selectClass}
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {db.classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {isBn ? cls.nameBn : cls.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {dict.selectExam}
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {db.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {isBn ? ex.nameBn : ex.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {mode === 'single' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isBn ? 'শিক্ষার্থী নির্বাচন' : 'Select Student'}
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {classStudents.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {formatNumberBn(stu.roll, lang)} — {isBn ? stu.nameBn : stu.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isBn ? 'বিষয় নির্বাচন (আপনার অনুমোদিত)' : 'Select Assigned Subject'}
                </label>
                <select
                  value={selectedSubjectCode}
                  onChange={(e) => setSelectedSubjectCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {editableSubjectsInClass.map((sub) => (
                    <option key={sub.code} value={sub.code}>
                      {sub.code} — {isBn ? sub.nameBn : sub.nameEn} ({sub.fullMarks})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {saveNotice && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveNotice}</span>
          </div>
        )}

        {errorNotice && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">
            {errorNotice}
          </div>
        )}
      </section>

      {/* Mode 0: ALL RESULTS MASTER TABULATION SHEET (Head / Admin Only) */}
      {mode === 'all_results' && isHeadOrAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          {/* Top Filters & Actions */}
          <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {dict.selectClass}
                </label>
                <select
                  value={masterClassFilter}
                  onChange={(e) => setMasterClassFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="__ALL__">
                    {isBn ? 'সকল শ্রেণি (একসাথে সব)' : 'All Classes'}
                  </option>
                  {db.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {isBn ? cls.nameBn : cls.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {dict.selectExam}
                </label>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {db.exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {isBn ? ex.nameBn : ex.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'ফলাফলের অবস্থা' : 'Result Status'}
                </label>
                <select
                  value={masterStatusFilter}
                  onChange={(e) =>
                    setMasterStatusFilter(e.target.value as 'all' | 'passed' | 'failed')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="all">{isBn ? 'সকল শিক্ষার্থী' : 'All Students'}</option>
                  <option value="passed">{isBn ? 'শুধু উত্তীর্ণ (Pass)' : 'Passed Only'}</option>
                  <option value="failed">{isBn ? 'শুধু অকৃতকার্য (Fail)' : 'Failed Only'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isBn ? 'রোল / রেজিঃ / নাম খুঁজুন' : 'Search Roll / Name'}
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={masterSearch}
                    onChange={(e) => setMasterSearch(e.target.value)}
                    placeholder={isBn ? 'রোল বা নাম...' : 'Roll or name...'}
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportMasterCsv}
                disabled={masterResults.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {isBn ? 'CSV ডাউনলোড' : 'Export CSV'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={masterResults.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                {isBn ? 'ট্যাবুলেশন প্রিন্ট' : 'Print Tabulation'}
              </button>
            </div>
          </div>

          {/* Print Header (Visible when printing) */}
          <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              {db.institution.isCustomized
                ? isBn
                  ? db.institution.nameBn
                  : db.institution.nameEn
                : dict.brand}
            </h2>
            <p className="text-xs text-slate-600">
              {isBn ? 'অ্যাডমিন মাস্টার ট্যাবুলেশন শিট — সকল ফলাফল' : 'Admin Master Tabulation Sheet'} ·{' '}
              {masterClassDef
                ? isBn
                  ? masterClassDef.nameBn
                  : masterClassDef.nameEn
                : isBn
                  ? 'সকল শ্রেণি'
                  : 'All Classes'}
            </p>
          </div>

          {/* 4 Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">{isBn ? 'মোট ফলাফল' : 'Total Results'}</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatNumberBn(masterSummary.total, lang)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">{isBn ? 'উত্তীর্ণ / পাসের হার' : 'Passed / Rate'}</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
                {formatNumberBn(masterSummary.passed, lang)} ({formatNumberBn(masterSummary.passRate, lang)}%)
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">{isBn ? 'অকৃতকার্য (Fail)' : 'Failed'}</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
                {formatNumberBn(masterSummary.failed, lang)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500">{isBn ? 'A+ ও গড় জিপিএ' : 'A+ & Avg GPA'}</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatNumberBn(masterSummary.aPlus, lang)} ·{' '}
                {formatNumberBn(masterSummary.avgGpa.toFixed(2), lang)}
              </div>
            </div>
          </div>

          {/* Master Tabulation Table */}
          {masterResults.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              {isBn
                ? 'নির্বাচিত শ্রেণি ও পরীক্ষার জন্য এখনো কোনো ফলাফল পাওয়া যায়নি।'
                : 'No results found for the selected filter.'}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                    {!masterClassDef && <th className="py-2.5 px-3">{isBn ? 'শ্রেণি' : 'Class'}</th>}
                    <th className="py-2.5 px-3">{isBn ? 'রোল' : 'Roll'}</th>
                    <th className="py-2.5 px-3">{isBn ? 'শিক্ষার্থী ও রেজিঃ' : 'Student & Reg'}</th>
                    {masterClassDef &&
                      masterClassDef.subjects.map((sub) => (
                        <th key={sub.code} className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <div>{isBn ? sub.nameBn : sub.nameEn}</div>
                          <div className="text-[10px] font-mono font-normal text-slate-500">
                            {sub.code}
                          </div>
                        </th>
                      ))}
                    <th className="py-2.5 px-3 text-right">{dict.totalCol}</th>
                    <th className="py-2.5 px-3 text-right">GPA</th>
                    <th className="py-2.5 px-3 text-center">{dict.gradeCol}</th>
                    <th className="py-2.5 px-3 text-center">{dict.meritPos}</th>
                    <th className="py-2.5 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="no-print py-2.5 px-3 text-right">{isBn ? 'পদক্ষেপ' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {masterResults.map((r) => (
                    <tr key={`${r.classDef.id}_${r.student.id}`} className="hover:bg-slate-50/70">
                      {!masterClassDef && (
                        <td className="py-2.5 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                          {isBn ? r.classDef.nameBn : r.classDef.nameEn}
                        </td>
                      )}
                      <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumberBn(r.student.roll, lang)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 whitespace-nowrap">
                          {isBn ? r.student.nameBn : r.student.nameEn}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {r.student.regNo}
                        </div>
                      </td>
                      {masterClassDef &&
                        masterClassDef.subjects.map((sub) => {
                          const s = r.subjects.find((x) => x.subject.code === sub.code);
                          if (!s) {
                            return (
                              <td key={sub.code} className="py-2.5 px-2.5 text-center text-slate-400">
                                —
                              </td>
                            );
                          }
                          return (
                            <td
                              key={sub.code}
                              className={`py-2.5 px-2.5 text-center font-mono tabular-nums text-xs whitespace-nowrap ${
                                s.passed ? 'text-slate-800' : 'text-red-700 font-semibold bg-red-50/50'
                              }`}
                            >
                              {formatNumberBn(s.total, lang)}{' '}
                              <span className="text-[11px] text-slate-500">({s.letter})</span>
                            </td>
                          );
                        })}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatNumberBn(r.totalObtained, lang)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatNumberBn(r.gpa.toFixed(2), lang)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900">
                        {r.overallLetter}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                        {formatOrdinal(r.meritPosition, lang)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {r.passed ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {dict.passed}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            {dict.failed}
                          </span>
                        )}
                      </td>
                      <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onViewStudentResult(r.student.roll, r.classDef.id, selectedExamId)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            title={isBn ? 'মার্কশিট দেখুন ও প্রিন্ট করুন' : 'View Marksheet'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isBn ? 'মার্কশিট' : 'Sheet'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleJumpToEditStudent(r)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            title={isBn ? 'নম্বর এডিট করুন' : 'Edit Marks'}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {isBn ? 'এডিট' : 'Edit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Mode 1: Single Student Auto-Grading Table */}
      {mode === 'single' && classDef && livePreview && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {selectedStudent ? (isBn ? selectedStudent.nameBn : selectedStudent.nameEn) : ''} ·{' '}
                {isBn ? 'রোল' : 'Roll'}:{' '}
                <span className="font-mono tabular-nums">
                  {selectedStudent ? formatNumberBn(selectedStudent.roll, lang) : ''}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isHeadOrAdmin
                  ? isBn
                    ? 'প্রধান শিক্ষক / অ্যাডমিন হিসেবে আপনি সকল শিক্ষকের এন্ট্রিকৃত নম্বর দেখতে ও আপডেট করতে পারবেন।'
                    : 'As Head / Admin, you can inspect who entered each mark and update any subject.'
                  : isBn
                    ? 'শুধুমাত্র আপনার নির্ধারিত বিষয়ের নম্বর এন্ট্রি করুন; অন্য বিষয়গুলো তালাবদ্ধ থাকবে।'
                    : 'Only your assigned subjects are editable; other subjects remain read-only.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-500">{isBn ? 'লাইভ অটো-জিপিএ' : 'Live Auto GPA'}</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                  {formatNumberBn(livePreview.gpa.toFixed(2), lang)} ({livePreview.overallLetter})
                </div>
              </div>
              <button
                type="button"
                onClick={handleSaveSingle}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                {dict.saveMarks}
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="py-2.5 px-3">{dict.subjectCol}</th>
                  <th className="py-2.5 px-2 text-center">{dict.writtenCol}</th>
                  <th className="py-2.5 px-2 text-center">{dict.mcqCol}</th>
                  <th className="py-2.5 px-2 text-center">{dict.practicalCol}</th>
                  <th className="py-2.5 px-3 text-right">{dict.totalCol}</th>
                  <th className="py-2.5 px-3 text-center">{dict.gradeCol}</th>
                  <th className="py-2.5 px-3 text-right">{dict.gpCol}</th>
                  <th className="py-2.5 px-3">{isBn ? 'প্রবিষ্টকারী' : 'Entered By'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {livePreview.evaluated.map((row) => {
                  const sub = row.subject;
                  const editable = canEditSubject(sub.code);
                  const currentRaw = draftMarks[sub.code] || { written: 0, mcq: 0, practical: 0 };
                  const updateField = (field: keyof RawSubjectMark, valStr: string, max: number) => {
                    if (!editable) return;
                    const num = Math.max(0, Math.min(max, Number(valStr) || 0));
                    setDraftMarks((prev) => ({
                      ...prev,
                      [sub.code]: { ...currentRaw, [field]: num },
                    }));
                  };

                  return (
                    <tr
                      key={sub.code}
                      className={editable ? 'hover:bg-slate-50/70' : 'bg-slate-50/50 text-slate-500'}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900">
                          {!editable && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                          <span>{isBn ? sub.nameBn : sub.nameEn}</span>
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {sub.code} · {isBn ? 'পূর্ণমান' : 'Full'}: {formatNumberBn(sub.fullMarks, lang)}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        {sub.writtenFull > 0 ? (
                          <input
                            type="number"
                            disabled={!editable}
                            min={0}
                            max={sub.writtenFull}
                            value={currentRaw.written}
                            onChange={(e) => updateField('written', e.target.value, sub.writtenFull)}
                            className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums text-sm disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {sub.mcqFull > 0 ? (
                          <input
                            type="number"
                            disabled={!editable}
                            min={0}
                            max={sub.mcqFull}
                            value={currentRaw.mcq}
                            onChange={(e) => updateField('mcq', e.target.value, sub.mcqFull)}
                            className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums text-sm disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {sub.practicalFull > 0 ? (
                          <input
                            type="number"
                            disabled={!editable}
                            min={0}
                            max={sub.practicalFull}
                            value={currentRaw.practical}
                            onChange={(e) => updateField('practical', e.target.value, sub.practicalFull)}
                            className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums text-sm disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumberBn(row.total, lang)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`font-mono font-bold ${row.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                          {row.letter}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatNumberBn(row.point.toFixed(2), lang)}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {row.updatedByName ? (
                          <span>
                            {row.updatedByName}
                            {row.updatedByRole === 'school_admin' ? ` (${isBn ? 'অ্যাডমিন' : 'Head'})` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              {isHeadOrAdmin && (
                <>
                  <div className="flex items-center gap-2">
                    <label htmlFor="att-input" className="text-slate-600 font-medium">
                      {dict.attendance} (%):
                    </label>
                    <input
                      id="att-input"
                      type="number"
                      min={0}
                      max={100}
                      value={draftAttendance}
                      onChange={(e) =>
                        setDraftAttendance(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                      }
                      className="w-20 rounded-md border border-slate-300 px-2 py-1 font-mono tabular-nums text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="guardian-phone-input" className="text-slate-600 font-medium">
                      {isBn ? 'অভিভাবকের মোবাইল:' : 'Guardian Phone:'}
                    </label>
                    <input
                      id="guardian-phone-input"
                      type="tel"
                      value={draftPhone}
                      onChange={(e) => setDraftPhone(e.target.value)}
                      placeholder="+8801711000000"
                      className="w-40 rounded-md border border-slate-300 px-2.5 py-1 font-mono tabular-nums text-sm"
                    />
                  </div>
                </>
              )}

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendSmsOnSave}
                  onChange={(e) => setSendSmsOnSave(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                {isBn ? 'সংরক্ষণে অটো-SMS পাঠান' : 'Auto-send SMS on save'}
              </label>
            </div>

            {selectedStudent && (
              <button
                type="button"
                onClick={() => onViewStudentResult(selectedStudent.roll, selectedClassId, selectedExamId)}
                className="text-sm font-medium text-emerald-700 hover:text-emerald-900 underline underline-offset-4 cursor-pointer self-start md:self-auto"
              >
                {isBn ? 'এই শিক্ষার্থীর মার্কশিট ও পরামর্শ দেখুন →' : 'View Printable Transcript & Advisory →'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Mode 2: Batch Subject Grid */}
      {mode === 'batch' && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          {editableSubjectsInClass.length === 0 || !activeSubject ? (
            <div className="py-8 text-center text-sm text-slate-600">
              {isBn
                ? 'এই শ্রেণিতে আপনার নির্ধারিত কোনো বিষয় নেই। অন্য শ্রেণি নির্বাচন করুন।'
                : 'No subjects assigned to your account in this class.'}
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {isBn ? activeSubject.nameBn : activeSubject.nameEn} ({activeSubject.code}) —{' '}
                    {isBn ? 'বাল্ক নম্বর এন্ট্রি' : 'Batch Marks Grid'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isBn
                      ? `পূর্ণমান: ${formatNumberBn(activeSubject.fullMarks, lang)} (লিখিত ${formatNumberBn(activeSubject.writtenFull, lang)}, নৈর্ব্যক্তিক ${formatNumberBn(activeSubject.mcqFull, lang)}, ব্যবহারিক ${formatNumberBn(activeSubject.practicalFull, lang)})`
                      : `Full Marks: ${activeSubject.fullMarks}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveBatch}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  {isBn ? 'সকল নম্বর সংরক্ষণ করুন' : 'Save All Rows'}
                </button>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3">{isBn ? 'রোল' : 'Roll'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                      <th className="py-2.5 px-2 text-center">{dict.writtenCol}</th>
                      <th className="py-2.5 px-2 text-center">{dict.mcqCol}</th>
                      <th className="py-2.5 px-2 text-center">{dict.practicalCol}</th>
                      <th className="py-2.5 px-3 text-right">{dict.totalCol}</th>
                      <th className="py-2.5 px-3 text-center">{dict.gradeCol}</th>
                      <th className="py-2.5 px-3 text-right">{dict.gpCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {classStudents.map((stu) => {
                      const raw = batchDraft[stu.id] || { written: 0, mcq: 0, practical: 0 };
                      const evaluated = evaluateSubjectMark(activeSubject, raw, db.institution);
                      const updateStuField = (field: keyof RawSubjectMark, valStr: string, max: number) => {
                        const num = Math.max(0, Math.min(max, Number(valStr) || 0));
                        setBatchDraft((prev) => ({
                          ...prev,
                          [stu.id]: { ...raw, [field]: num },
                        }));
                      };

                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-900">
                            {formatNumberBn(stu.roll, lang)}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            {isBn ? stu.nameBn : stu.nameEn}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {activeSubject.writtenFull > 0 ? (
                              <input
                                type="number"
                                min={0}
                                max={activeSubject.writtenFull}
                                value={raw.written}
                                onChange={(e) => updateStuField('written', e.target.value, activeSubject.writtenFull)}
                                className="w-20 rounded-md border border-slate-300 px-2 py-1 text-center font-mono tabular-nums text-sm"
                              />
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {activeSubject.mcqFull > 0 ? (
                              <input
                                type="number"
                                min={0}
                                max={activeSubject.mcqFull}
                                value={raw.mcq}
                                onChange={(e) => updateStuField('mcq', e.target.value, activeSubject.mcqFull)}
                                className="w-20 rounded-md border border-slate-300 px-2 py-1 text-center font-mono tabular-nums text-sm"
                              />
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {activeSubject.practicalFull > 0 ? (
                              <input
                                type="number"
                                min={0}
                                max={activeSubject.practicalFull}
                                value={raw.practical}
                                onChange={(e) => updateStuField('practical', e.target.value, activeSubject.practicalFull)}
                                className="w-20 rounded-md border border-slate-300 px-2 py-1 text-center font-mono tabular-nums text-sm"
                              />
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatNumberBn(evaluated.total, lang)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`font-mono font-bold ${evaluated.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                              {evaluated.letter}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                            {formatNumberBn(evaluated.point.toFixed(2), lang)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Mode 3: New Student, New Exam (Head only) + CSV Import */}
      {mode === 'student_csv' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
                <UserPlus className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn ? 'নতুন শিক্ষার্থী নিবন্ধন' : 'Register New Student'}
                </h2>
              </div>

              {!isHeadOrAdmin ? (
                <p className="mt-4 text-sm text-slate-600">
                  {isBn
                    ? 'নতুন শিক্ষার্থী যুক্ত করতে "প্রধান শিক্ষক / স্কুল অ্যাডমিন" হিসেবে প্রবেশ করুন।'
                    : 'Sign in as School Head / Admin to register new students.'}
                </p>
              ) : (
                <form onSubmit={handleAddStudent} className="mt-4 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'রোল নং *' : 'Roll No *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={newRoll}
                        onChange={(e) => setNewRoll(e.target.value)}
                        placeholder="106"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'রেজিস্ট্রেশন নং' : 'Registration No'}
                      </label>
                      <input
                        type="text"
                        value={newReg}
                        onChange={(e) => setNewReg(e.target.value)}
                        placeholder="2026100106"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'শিক্ষার্থীর নাম (বাংলা) *' : 'Name (Bangla)'}
                      </label>
                      <input
                        type="text"
                        value={newNameBn}
                        onChange={(e) => setNewNameBn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'শিক্ষার্থীর নাম (ইংরেজি)' : 'Name (English) *'}
                      </label>
                      <input
                        type="text"
                        value={newNameEn}
                        onChange={(e) => setNewNameEn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'পিতার নাম' : "Father's Name"}
                      </label>
                      <input
                        type="text"
                        value={newFatherBn}
                        onChange={(e) => setNewFatherBn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'মাতার নাম' : "Mother's Name"}
                      </label>
                      <input
                        type="text"
                        value={newMotherBn}
                        onChange={(e) => setNewMotherBn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'শাখা' : 'Section'}
                      </label>
                      <input
                        type="text"
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'অভিভাবকের মোবাইল নং (SMS এর জন্য)' : 'Guardian Phone'}
                    </label>
                    <input
                      type="tel"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+8801711000106"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    {isBn ? 'শিক্ষার্থী যুক্ত করুন' : 'Add Student'}
                  </button>
                </form>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    {isBn ? 'Excel / CSV থেকে বাল্ক ইমপোর্ট' : 'CSV / Excel Bulk Import'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isBn ? 'CSV টেমপ্লেট' : 'CSV Template'}
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-600">
                {isBn
                  ? `নির্বাচিত বিষয় (${activeSubject?.nameBn || '—'}) এর জন্য Roll,Written,MCQ,Practical কপি-পেস্ট করুন:`
                  : `Paste Roll,Written,MCQ,Practical for ${activeSubject?.nameEn || '—'}:`}
              </p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'101,58,24,0\n102,62,27,0'}
                className="mt-2.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800"
              />
              <button
                type="button"
                onClick={handleImportCsv}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {isBn ? 'CSV নম্বর ইমপোর্ট ও অটো-গ্রেড করুন' : 'Import & Auto-Grade CSV'}
              </button>
            </section>
          </div>

          {/* Add New Exam (Head / Admin Only) */}
          {isHeadOrAdmin && (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
                <CalendarPlus className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn ? 'নতুন পরীক্ষা যোগ করুন (ডাটাবেস)' : 'Add New Exam Term'}
                </h2>
              </div>
              <form
                onSubmit={handleAddExam}
                className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'পরীক্ষার নাম (বাংলা) *' : 'Exam Name (Bangla)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newExamBn}
                    onChange={(e) => setNewExamBn(e.target.value)}
                    placeholder="যেমন: টেস্ট পরীক্ষা ২০২৬"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'পরীক্ষার নাম (ইংরেজি)' : 'Exam Name (English)'}
                  </label>
                  <input
                    type="text"
                    value={newExamEn}
                    onChange={(e) => setNewExamEn(e.target.value)}
                    placeholder="e.g. Test Examination 2026"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
                >
                  {isBn ? 'পরীক্ষা যুক্ত করুন' : 'Add Exam'}
                </button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* Mode 4: Create & Manage Custom Teachers / Heads / Admins (Head / Main Admin Only) */}
      {mode === 'teachers' && isHeadOrAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
              <Users className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {editingTeacherId
                  ? isBn
                    ? 'অ্যাকাউন্ট তথ্য আপডেট করুন'
                    : 'Update Staff / Head Account'
                  : isBn
                    ? 'নিজের পছন্দমতো স্যার / হেড তৈরি করুন'
                    : 'Create Custom Teacher or Head'}
              </h2>
            </div>

            <form onSubmit={handleSaveTeacher} className="mt-4 space-y-4">
              {/* Role Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isBn ? 'অ্যাকাউন্টের ভূমিকা (Role)' : 'Account Role'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTchRole('teacher')}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left cursor-pointer flex items-center gap-1.5 ${
                      tchRole === 'teacher'
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{isBn ? 'বিষয় শিক্ষক (স্যার)' : 'Subject Teacher'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTchRole('school_admin')}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left cursor-pointer flex items-center gap-1.5 ${
                      tchRole === 'school_admin'
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{isBn ? 'হেড / কো-অ্যাডমিন' : 'School Head / Admin'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'নাম (বাংলা) *' : 'Name (Bn)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={tchNameBn}
                    onChange={(e) => setTchNameBn(e.target.value)}
                    placeholder="যেমন: রফিকুল ইসলাম স্যার"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'নাম (ইংরেজি)' : 'Name (En)'}
                  </label>
                  <input
                    type="text"
                    value={tchNameEn}
                    onChange={(e) => setTchNameEn(e.target.value)}
                    placeholder="e.g. Rafiqul Islam"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ইউজারনেম *' : 'Username *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={tchUsername}
                    onChange={(e) => setTchUsername(e.target.value)}
                    placeholder="rafiq_sir"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingTeacherId
                      ? isBn
                        ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)'
                        : 'New Password (Optional)'
                      : isBn
                        ? 'পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর) *'
                        : 'Password (min 4 chars) *'}
                  </label>
                  <input
                    type="password"
                    required={!editingTeacherId}
                    minLength={4}
                    value={tchPassword}
                    onChange={(e) => setTchPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {tchRole === 'teacher' ? (
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    {isBn ? 'নির্ধারিত বিষয়সমূহ (শুধু এগুলো এডিট করতে পারবেন):' : 'Assigned Subjects:'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {allUniqueSubjects.map((sub) => {
                      const checked = tchSubjects.includes(sub.code);
                      return (
                        <label
                          key={sub.code}
                          className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 cursor-pointer hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setTchSubjects([...tchSubjects, sub.code]);
                              } else {
                                setTchSubjects(tchSubjects.filter((c) => c !== sub.code));
                              }
                            }}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          <span className="truncate">
                            {sub.code} · {isBn ? sub.nameBn : sub.nameEn}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  {isBn
                    ? 'হেড / কো-অ্যাডমিন সকল শ্রেণির সকল রেজাল্ট দেখতে, যেকোনো বিষয়ের নম্বর পরিবর্তন করতে এবং শিক্ষার্থী/শিক্ষক যুক্ত করতে পারবেন।'
                    : 'School Head / Co-Admin accounts have full access to all results, all subjects, and student/teacher management.'}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 cursor-pointer"
                >
                  {editingTeacherId
                    ? isBn
                      ? 'আপডেট সংরক্ষণ করুন'
                      : 'Update Account'
                    : isBn
                      ? 'অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Account'}
                </button>
                {editingTeacherId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTeacherId(null);
                      setTchRole('teacher');
                      setTchNameBn('');
                      setTchNameEn('');
                      setTchUsername('');
                      setTchPassword('');
                      setTchSubjects([]);
                    }}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-4 border-b border-slate-200">
              {isBn ? 'আপনার তৈরি করা স্যার ও হেড/অ্যাডমিন তালিকা' : 'Created Teachers & Heads'}
            </h2>
            {db.teachers.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {isBn
                  ? 'এখনো কোনো বিষয় শিক্ষক বা কো-অ্যাডমিন তৈরি করা হয়নি। বাম পাশের ফর্ম থেকে নিজের পছন্দমতো যোগ করুন।'
                  : 'No custom teachers or co-admins added yet. Use the form on the left to add them.'}
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3">{isBn ? 'নাম' : 'Name'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'ভূমিকা' : 'Role'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'ইউজারনেম' : 'Username'}</th>
                      <th className="py-2.5 px-3">{isBn ? 'দায়িত্ব / বিষয়' : 'Scope / Subjects'}</th>
                      <th className="py-2.5 px-3 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {db.teachers.map((tch) => (
                      <tr key={tch.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {isBn ? tch.nameBn : tch.nameEn}
                        </td>
                        <td className="py-2.5 px-3 text-xs">
                          {tch.role === 'school_admin' ? (
                            <span className="font-semibold text-emerald-800">
                              {isBn ? 'হেড / অ্যাডমিন' : 'Head / Admin'}
                            </span>
                          ) : (
                            <span className="text-slate-700">{isBn ? 'বিষয় শিক্ষক' : 'Teacher'}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{tch.username}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-700">
                          {tch.role === 'school_admin'
                            ? isBn
                              ? 'সকল বিষয় ও সকল রেজাল্ট'
                              : 'All Subjects & All Results'
                            : (tch.assignedSubjectCodes || [])
                                .map((c) => {
                                  const found = allUniqueSubjects.find((s) => s.code === c);
                                  return found ? `${isBn ? found.nameBn : found.nameEn} (${c})` : c;
                                })
                                .join(' · ') || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => startEditTeacher(tch)}
                            className="text-xs font-medium text-emerald-700 hover:underline mr-3 cursor-pointer"
                          >
                            {isBn ? 'এডিট' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacher(tch)}
                            className="inline-flex items-center text-xs text-red-600 hover:text-red-800 cursor-pointer"
                            aria-label="Delete account"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
