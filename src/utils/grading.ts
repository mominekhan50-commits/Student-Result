import {
  AdvisoryItem,
  ClassDefinition,
  ComparisonAnalysis,
  ComputedExamResult,
  ComputedSubjectResult,
  ExamDefinition,
  GradeBand,
  GradingPreset,
  InstitutionConfig,
  ResultDatabase,
  StudentExamMarks,
  StudentRecord,
  SubjectComparisonDelta,
  SubjectTemplate,
} from '../types/result';

export const BD_GPA_5_BANDS: GradeBand[] = [
  { minPercent: 80, maxPercent: 100, letter: 'A+', point: 5.0, remarksBn: 'অসাধারণ', remarksEn: 'Outstanding' },
  { minPercent: 70, maxPercent: 79.99, letter: 'A', point: 4.0, remarksBn: 'চমৎকার', remarksEn: 'Excellent' },
  { minPercent: 60, maxPercent: 69.99, letter: 'A-', point: 3.5, remarksBn: 'খুব ভালো', remarksEn: 'Very Good' },
  { minPercent: 50, maxPercent: 59.99, letter: 'B', point: 3.0, remarksBn: 'ভালো', remarksEn: 'Good' },
  { minPercent: 40, maxPercent: 49.99, letter: 'C', point: 2.0, remarksBn: 'সন্তোষজনক', remarksEn: 'Satisfactory' },
  { minPercent: 33, maxPercent: 39.99, letter: 'D', point: 1.0, remarksBn: 'সাধারণ', remarksEn: 'Pass' },
  { minPercent: 0, maxPercent: 32.99, letter: 'F', point: 0.0, remarksBn: 'অকৃতকার্য', remarksEn: 'Fail' },
];

export const COLLEGE_CGPA_4_BANDS: GradeBand[] = [
  { minPercent: 80, maxPercent: 100, letter: 'A+', point: 4.0, remarksBn: 'অসাধারণ', remarksEn: 'Outstanding' },
  { minPercent: 75, maxPercent: 79.99, letter: 'A', point: 3.75, remarksBn: 'চমৎকার', remarksEn: 'Excellent' },
  { minPercent: 70, maxPercent: 74.99, letter: 'A-', point: 3.5, remarksBn: 'খুব ভালো', remarksEn: 'Very Good' },
  { minPercent: 65, maxPercent: 69.99, letter: 'B+', point: 3.25, remarksBn: 'ভালো+', remarksEn: 'Good+' },
  { minPercent: 60, maxPercent: 64.99, letter: 'B', point: 3.0, remarksBn: 'ভালো', remarksEn: 'Good' },
  { minPercent: 55, maxPercent: 59.99, letter: 'B-', point: 2.75, remarksBn: 'সন্তোষজনক+', remarksEn: 'Above Average' },
  { minPercent: 50, maxPercent: 54.99, letter: 'C+', point: 2.5, remarksBn: 'সন্তোষজনক', remarksEn: 'Average' },
  { minPercent: 45, maxPercent: 49.99, letter: 'C', point: 2.25, remarksBn: 'মোটামুটি', remarksEn: 'Below Average' },
  { minPercent: 40, maxPercent: 44.99, letter: 'D', point: 2.0, remarksBn: 'সাধারণ', remarksEn: 'Pass' },
  { minPercent: 0, maxPercent: 39.99, letter: 'F', point: 0.0, remarksBn: 'অকৃতকার্য', remarksEn: 'Fail' },
];

export function getGradeBands(preset: GradingPreset): GradeBand[] {
  return preset === 'college_cgpa_4' ? COLLEGE_CGPA_4_BANDS : BD_GPA_5_BANDS;
}

export function getMaxScale(preset: GradingPreset): number {
  return preset === 'college_cgpa_4' ? 4.0 : 5.0;
}

export function evaluateSubjectMark(
  subject: SubjectTemplate,
  raw: { written: number; mcq: number; practical: number; updatedByName?: string; updatedByRole?: 'teacher' | 'school_admin' } | undefined,
  institution: InstitutionConfig,
  classHighest = 0
): ComputedSubjectResult {
  const written = Math.max(0, Math.min(subject.writtenFull, raw?.written ?? 0));
  const mcq = Math.max(0, Math.min(subject.mcqFull, raw?.mcq ?? 0));
  const practical = Math.max(0, Math.min(subject.practicalFull, raw?.practical ?? 0));
  const total = written + mcq + practical;
  const percent = subject.fullMarks > 0 ? (total / subject.fullMarks) * 100 : 0;

  const bands = getGradeBands(institution.gradingPreset);
  const passThreshold = institution.gradingPreset === 'college_cgpa_4' ? 40 : 33;

  // Component pass check (if enabled, must score >= passThreshold% in written & mcq individually when full > 0)
  let componentPassed = true;
  if (institution.enforceComponentPass) {
    const writtenPass = subject.writtenFull === 0 || (written / subject.writtenFull) * 100 >= passThreshold;
    const mcqPass = subject.mcqFull === 0 || (mcq / subject.mcqFull) * 100 >= passThreshold;
    const practicalPass = subject.practicalFull === 0 || (practical / subject.practicalFull) * 100 >= passThreshold;
    componentPassed = writtenPass && mcqPass && practicalPass;
  }

  let matchedBand = bands[bands.length - 1];
  for (const band of bands) {
    if (percent >= band.minPercent) {
      matchedBand = band;
      break;
    }
  }

  if (!componentPassed) {
    matchedBand = bands[bands.length - 1];
  }

  const passed = matchedBand.letter !== 'F';

  // Calculate how many raw marks away from the next higher grade
  let pointsToNextGrade: number | null = null;
  let nextGradeLetter: string | null = null;
  const bandIndex = bands.findIndex((b) => b.letter === matchedBand.letter);
  if (bandIndex > 0 && componentPassed) {
    const higherBand = bands[bandIndex - 1];
    const targetMarks = Math.ceil((higherBand.minPercent / 100) * subject.fullMarks);
    const diff = targetMarks - total;
    if (diff > 0) {
      pointsToNextGrade = diff;
      nextGradeLetter = higherBand.letter;
    }
  }

  return {
    subject,
    written,
    mcq,
    practical,
    total,
    percent: Number(percent.toFixed(1)),
    letter: matchedBand.letter,
    point: matchedBand.point,
    passed,
    classHighest: Math.max(classHighest, total),
    pointsToNextGrade,
    nextGradeLetter,
    updatedByName: raw?.updatedByName,
    updatedByRole: raw?.updatedByRole,
  };
}

export function pointToOverallLetter(gpa: number, preset: GradingPreset, passed: boolean): string {
  if (!passed || gpa <= 0) return 'F';
  const bands = getGradeBands(preset);
  for (const band of bands) {
    if (gpa >= band.point) {
      return band.letter;
    }
  }
  return 'D';
}

export function computeClassExamResults(
  db: ResultDatabase,
  classId: string,
  examId: string
): ComputedExamResult[] {
  const classDef = db.classes.find((c) => c.id === classId);
  const exam = db.exams.find((e) => e.id === examId);
  if (!classDef || !exam) return [];

  const classStudents = db.students.filter((s) => s.classId === classId);
  const marksMap = new Map<string, StudentExamMarks>();
  for (const m of db.examMarks) {
    if (m.examId === examId) {
      marksMap.set(m.studentId, m);
    }
  }

  // Compute class highest per subject
  const subjectHighest: Record<string, number> = {};
  for (const sub of classDef.subjects) {
    let maxScore = 0;
    for (const student of classStudents) {
      const entry = marksMap.get(student.id);
      if (!entry) continue;
      const raw = entry.marks[sub.code];
      if (!raw) continue;
      const tot = (raw.written || 0) + (raw.mcq || 0) + (raw.practical || 0);
      if (tot > maxScore) maxScore = tot;
    }
    subjectHighest[sub.code] = maxScore;
  }

  const maxScale = getMaxScale(db.institution.gradingPreset);

  const preliminary: ComputedExamResult[] = [];
  for (const student of classStudents) {
    const entry = marksMap.get(student.id);
    if (!entry) continue;

    const subjectResults: ComputedSubjectResult[] = classDef.subjects.map((sub) =>
      evaluateSubjectMark(sub, entry.marks[sub.code], db.institution, subjectHighest[sub.code] || 0)
    );

    const compulsory = subjectResults.filter((r) => !r.subject.isOptional);
    const optional = subjectResults.filter((r) => r.subject.isOptional);

    const failedCompulsory = compulsory.filter((r) => !r.passed);
    const passed = failedCompulsory.length === 0 && compulsory.length > 0;

    const totalObtained = subjectResults.reduce((acc, r) => acc + r.total, 0);
    const totalFullMarks = subjectResults.reduce((acc, r) => acc + r.subject.fullMarks, 0);

    let gpaWithoutOptional = 0;
    if (passed && compulsory.length > 0) {
      const sumPts = compulsory.reduce((acc, r) => acc + r.point, 0);
      gpaWithoutOptional = Number((sumPts / compulsory.length).toFixed(2));
    }

    let gpa = gpaWithoutOptional;
    if (passed && compulsory.length > 0) {
      if (db.institution.useOptionalSubjectBonus && optional.length > 0) {
        const optBonus = optional.reduce((acc, r) => acc + Math.max(0, r.point - 2.0), 0);
        const sumWithBonus = compulsory.reduce((acc, r) => acc + r.point, 0) + optBonus;
        gpa = Number(Math.min(maxScale, sumWithBonus / compulsory.length).toFixed(2));
      } else if (!db.institution.useOptionalSubjectBonus && optional.length > 0) {
        // If optional bonus rule is off, check if all subjects averaged
        const allFailed = subjectResults.some((r) => !r.passed);
        if (allFailed) {
          gpa = 0;
        } else {
          const allSum = subjectResults.reduce((acc, r) => acc + r.point, 0);
          gpa = Number((allSum / subjectResults.length).toFixed(2));
        }
      }
    }

    const overallLetter = pointToOverallLetter(gpa, db.institution.gradingPreset, passed);

    preliminary.push({
      student,
      exam,
      classDef,
      subjects: subjectResults,
      totalObtained,
      totalFullMarks,
      gpa,
      gpaWithoutOptional,
      maxScale,
      overallLetter,
      passed,
      failedSubjectsCount: subjectResults.filter((r) => !r.passed).length,
      meritPosition: 0,
      totalStudentsInClass: 0,
      attendancePercent: entry.attendancePercent,
    });
  }

  // Sort for Merit Position: Passed first, higher GPA first, higher Total Marks second, lower Roll tiebreaker
  const sorted = [...preliminary].sort((a, b) => {
    if (a.passed !== b.passed) return a.passed ? -1 : 1;
    if (b.gpa !== a.gpa) return b.gpa - a.gpa;
    if (b.totalObtained !== a.totalObtained) return b.totalObtained - a.totalObtained;
    return Number(a.student.roll) - Number(b.student.roll);
  });

  sorted.forEach((res, idx) => {
    res.meritPosition = idx + 1;
    res.totalStudentsInClass = sorted.length;
  });

  return sorted;
}

export function findPreviousComparison(
  db: ResultDatabase,
  currentResult: ComputedExamResult
): ComparisonAnalysis | null {
  const sortedExams = [...db.exams].sort((a, b) => a.order - b.order);
  const currentIdx = sortedExams.findIndex((e) => e.id === currentResult.exam.id);
  if (currentIdx <= 0) return null;

  // Walk backwards to find the most recent exam this student participated in
  for (let i = currentIdx - 1; i >= 0; i--) {
    const prevExam = sortedExams[i];
    const prevClassResults = computeClassExamResults(db, currentResult.classDef.id, prevExam.id);
    const prevResult = prevClassResults.find((r) => r.student.id === currentResult.student.id);
    if (!prevResult) continue;

    const gpaDelta = Number((currentResult.gpa - prevResult.gpa).toFixed(2));
    const totalMarksDelta = currentResult.totalObtained - prevResult.totalObtained;
    const rankDelta = prevResult.meritPosition - currentResult.meritPosition;

    const subjectDeltas: SubjectComparisonDelta[] = currentResult.subjects.map((currSub) => {
      const prevSub = prevResult.subjects.find((p) => p.subject.code === currSub.subject.code);
      const prevTotal = prevSub ? prevSub.total : currSub.total;
      return {
        code: currSub.subject.code,
        nameBn: currSub.subject.nameBn,
        nameEn: currSub.subject.nameEn,
        prevTotal,
        currTotal: currSub.total,
        delta: currSub.total - prevTotal,
        prevLetter: prevSub ? prevSub.letter : currSub.letter,
        currLetter: currSub.letter,
      };
    });

    const advisories = generateAdvisories(currentResult, prevResult, subjectDeltas, gpaDelta);

    return {
      previousExam: prevExam,
      previousResult: prevResult,
      gpaDelta,
      totalMarksDelta,
      rankDelta,
      subjectDeltas,
      advisories,
    };
  }

  return null;
}

function generateAdvisories(
  curr: ComputedExamResult,
  prev: ComputedExamResult,
  deltas: SubjectComparisonDelta[],
  gpaDelta: number
): AdvisoryItem[] {
  const items: AdvisoryItem[] = [];

  // 1. Most improved subject
  const improved = [...deltas].filter((d) => d.delta > 0).sort((a, b) => b.delta - a.delta);
  if (improved.length > 0) {
    const top = improved[0];
    items.push({
      id: 'adv-strength',
      type: 'strength',
      subjectCode: top.code,
      titleBn: `${top.nameBn}-এ উল্লেখযোগ্য অগ্রগতি (+${top.delta} নম্বর)`,
      titleEn: `Strong Progress in ${top.nameEn} (+${top.delta} marks)`,
      messageBn: `পূর্বের ${prev.exam.nameBn}-এ প্রাপ্ত ${top.prevTotal} নম্বর থেকে উন্নতি হয়ে এবার ${top.currTotal} (${top.currLetter}) হয়েছে। এই অধ্যবসায় ও নোট অনুশীলনের ধারা ধরে রাখলে বোর্ড পরীক্ষায় আরও ভালো ফলাফল নিশ্চিত হবে।`,
      messageEn: `Improved from ${top.prevTotal} in ${prev.exam.nameEn} to ${top.currTotal} (${top.currLetter}). Maintaining this weekly practice rhythm will lock in top performance.`,
    });
  } else if (curr.gpa >= curr.maxScale * 0.9) {
    items.push({
      id: 'adv-strength-steady',
      type: 'strength',
      titleBn: `শীর্ষ মানের ধারাবাহিকতা বজায় রয়েছে (GPA ${curr.gpa.toFixed(2)})`,
      titleEn: `Consistent Top-Tier Academic Standing (GPA ${curr.gpa.toFixed(2)})`,
      messageBn: `পূর্বের পরীক্ষার তুলনায় ফলাফল স্থিতিশীল ও উচ্চমানের রয়েছে। এখন সৃজনশীল প্রশ্নের উত্তর লেখার গতি ও নির্ভুলতা ঝালিয়ে নেওয়াই মূল লক্ষ্য হওয়া উচিত।`,
      messageEn: `Performance remains consistently high across core subjects. Focus on timed past-paper practice to sustain peak accuracy.`,
    });
  }

  // 2. Near-miss grade boundary opportunities (within 1-4 marks of next grade)
  const nearMisses = curr.subjects
    .filter((s) => s.pointsToNextGrade !== null && s.pointsToNextGrade <= 4 && s.nextGradeLetter)
    .sort((a, b) => (a.pointsToNextGrade ?? 99) - (b.pointsToNextGrade ?? 99));

  if (nearMisses.length > 0) {
    const target = nearMisses[0];
    items.push({
      id: 'adv-near-miss',
      type: 'near_miss',
      subjectCode: target.subject.code,
      titleBn: `${target.subject.nameBn}-এ আর মাত্র ${target.pointsToNextGrade} নম্বর পেলে ${target.nextGradeLetter} গ্রেড হতো`,
      titleEn: `Only ${target.pointsToNextGrade} marks short of ${target.nextGradeLetter} in ${target.subject.nameEn}`,
      messageBn: `${target.subject.nameBn}-এ মোট নম্বর ${target.total} (${target.letter})। বহুনির্বাচনি ও সংক্ষিপ্ত প্রশ্নে একটু সতর্ক হলেই অতিরিক্ত ${target.pointsToNextGrade} নম্বর তুলে সহজেই ${target.nextGradeLetter} অর্জন করা সম্ভব।`,
      messageEn: `Scored ${target.total} (${target.letter}). Reviewing MCQ accuracy and structured question steps can easily bridge this ${target.pointsToNextGrade}-mark gap to ${target.nextGradeLetter}.`,
    });
  }

  // 3. Declined or Failed subjects requiring attention
  const failedSubs = curr.subjects.filter((s) => !s.passed);
  const declined = [...deltas].filter((d) => d.delta <= -4).sort((a, b) => a.delta - b.delta);

  if (failedSubs.length > 0) {
    const fSub = failedSubs[0];
    items.push({
      id: 'adv-attention-fail',
      type: 'attention',
      subjectCode: fSub.subject.code,
      titleBn: `${fSub.subject.nameBn}-এ জরুরি মনোযোগ প্রয়োজন (${fSub.total} নম্বর — অকৃতকার্য)`,
      titleEn: `Urgent Intervention Needed in ${fSub.subject.nameEn} (${fSub.total} — Fail)`,
      messageBn: `${fSub.subject.nameBn}-এ ন্যূনতম পাস নম্বর পূরণ হয়নি। বিষয় শিক্ষকের তত্ত্বাবধানে মৌলিক অধ্যায়গুলো পুনরায় অনুশীলন এবং সপ্তাহে ২টি মডেল টেস্ট নেওয়ার সুপারিশ করা হচ্ছে।`,
      messageEn: `Did not meet the pass threshold in ${fSub.subject.nameEn}. Schedule guided remedial sessions on core chapters and 2 weekly diagnostic quizzes.`,
    });
  } else if (declined.length > 0) {
    const drop = declined[0];
    items.push({
      id: 'adv-attention-drop',
      type: 'attention',
      subjectCode: drop.code,
      titleBn: `${drop.nameBn}-এ পূর্বের চেয়ে ${Math.abs(drop.delta)} নম্বর কমেছে`,
      titleEn: `Score Dropped by ${Math.abs(drop.delta)} Marks in ${drop.nameEn}`,
      messageBn: `পূর্বের পরীক্ষায় ${drop.prevTotal} নম্বর ছিল, এবার কমে ${drop.currTotal} (${drop.currLetter}) হয়েছে। যে অধ্যায়গুলোতে ভুল বেশি হয়েছে তা চিহ্নিত করে সপ্তাহে অতিরিক্ত ৩ ঘণ্টা অনুশীলনের পরামর্শ দেওয়া হচ্ছে।`,
      messageEn: `Dropped from ${drop.prevTotal} to ${drop.currTotal} (${drop.currLetter}). Audit lost marks by chapter and allocate 3 extra weekly review hours.`,
    });
  }

  // 4. Overall actionable study plan
  const weakest = [...curr.subjects].sort((a, b) => a.percent - b.percent)[0];
  const nextTargetGpa = Math.min(curr.maxScale, Number((curr.gpa + (gpaDelta >= 0 ? 0.25 : 0.35)).toFixed(2)));
  items.push({
    id: 'adv-plan',
    type: 'plan',
    subjectCode: weakest?.subject.code,
    titleBn: `পরবর্তী পরীক্ষার লক্ষ্য: GPA ${nextTargetGpa.toFixed(2)} অর্জন`,
    titleEn: `Next Exam Action Plan: Target GPA ${nextTargetGpa.toFixed(2)}`,
    messageBn:
      gpaDelta >= 0
        ? `সামগ্রিক GPA পূর্বের চেয়ে ${gpaDelta >= 0 ? '+' : ''}${gpaDelta.toFixed(2)} পরিবর্তন হয়ে ${curr.gpa.toFixed(2)} হয়েছে। তুলনামূলক কম নম্বর পাওয়া বিষয় (${weakest?.subject.nameBn}: ${weakest?.total}) এ বাড়তি গুরুত্ব দিলে পরবর্তী পরীক্ষায় মেধাক্রম আরও এগিয়ে যাবে।`
        : `সামগ্রিক GPA ${Math.abs(gpaDelta).toFixed(2)} কমে ${curr.gpa.toFixed(2)} হয়েছে। নিয়মিত উপস্থিতি বজায় রেখে ${weakest?.subject.nameBn} (${weakest?.total} নম্বর) বিষয়ে নিয়মিত রিভিশন রুটিন অনুসরণ করলে দ্রুত পূর্বের অবস্থান ফিরে পাওয়া যাবে।`,
    messageEn:
      gpaDelta >= 0
        ? `Overall GPA changed by +${gpaDelta.toFixed(2)} to ${curr.gpa.toFixed(2)}. Prioritizing ${weakest?.subject.nameEn} (${weakest?.total} marks) will push overall class rank higher.`
        : `Overall GPA dipped by ${Math.abs(gpaDelta).toFixed(2)} to ${curr.gpa.toFixed(2)}. Structured daily revision focusing on ${weakest?.subject.nameEn} (${weakest?.total}) will restore upward momentum.`,
  });

  return items;
}

export function formatNumberBn(val: number | string, lang: 'bn' | 'en'): string {
  const str = String(val);
  if (lang === 'en') return str;
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return str.replace(/\d/g, (d) => bnDigits[Number(d)]);
}

export function formatOrdinal(rank: number, lang: 'bn' | 'en'): string {
  if (lang === 'bn') {
    const n = formatNumberBn(rank, 'bn');
    if (rank === 1) return `${n}ম`;
    if (rank === 2 || rank === 3) return `${n}য়`;
    if (rank === 4) return `${n}র্থ`;
    if (rank === 5) return `${n}ম`;
    if (rank === 6) return `${n}ষ্ঠ`;
    if (rank === 7 || rank === 8) return `${n}ম`;
    if (rank === 9) return `${n}ম`;
    if (rank === 10) return `${n}ম`;
    return `${n}তম`;
  }
  const j = rank % 10;
  const k = rank % 100;
  if (j === 1 && k !== 11) return `${rank}st`;
  if (j === 2 && k !== 12) return `${rank}nd`;
  if (j === 3 && k !== 13) return `${rank}rd`;
  return `${rank}th`;
}
