export type Language = 'bn' | 'en';

export type GradingPreset = 'bd_gpa_5' | 'college_cgpa_4';

export type UserRole = 'teacher' | 'school_admin' | 'main_admin';

export interface AuthSessionUser {
  role: UserRole;
  name: string;
  teacherId?: string;
  assignedSubjectCodes?: string[];
}

export interface GradeBand {
  minPercent: number;
  maxPercent: number;
  letter: string;
  point: number;
  remarksBn: string;
  remarksEn: string;
}

export interface SmsSettings {
  autoSendOnPublish: boolean;
  includeComparisonNote: boolean;
}

export interface InstitutionConfig {
  isCustomized?: boolean;
  nameBn: string;
  nameEn: string;
  eiin: string;
  addressBn: string;
  addressEn: string;
  session: string;
  principalTitleBn: string;
  principalTitleEn: string;
  gradingPreset: GradingPreset;
  useOptionalSubjectBonus: boolean;
  enforceComponentPass: boolean;
  smsSettings?: SmsSettings;
  activePlanId?: string;
  activePlanName?: string;
  licenseStatus?: 'trial' | 'pending_verification' | 'active';
}

export interface SubjectTeacher {
  id: string;
  role?: 'teacher' | 'school_admin';
  nameBn: string;
  nameEn: string;
  username: string;
  assignedSubjectCodes: string[];
  active: boolean;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  nameBn: string;
  nameEn: string;
  billingCycle: 'monthly' | 'yearly' | 'lifetime';
  priceBdt: number;
  maxStudents: number;
  featuresBn: string[];
  featuresEn: string[];
  highlighted?: boolean;
}

export interface PaymentMethodConfig {
  id: 'bkash' | 'nagad' | 'rocket' | 'bank';
  labelBn: string;
  labelEn: string;
  accountNumber: string;
  accountTypeBn: string;
  accountTypeEn: string;
  enabled: boolean;
}

export interface SchoolOrder {
  id: string;
  schoolNameBn: string;
  schoolNameEn: string;
  eiin: string;
  contactPhone: string;
  planId: string;
  planName: string;
  amountBdt: number;
  paymentMethod: 'bkash' | 'nagad' | 'rocket' | 'bank';
  senderNumber: string;
  transactionId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
}

export interface PlatformCommercialConfig {
  platformBrandBn: string;
  platformBrandEn: string;
  supportPhone: string;
  plans: SubscriptionPlan[];
  paymentMethods: PaymentMethodConfig[];
  orders: SchoolOrder[];
}

export interface ClassDefinition {
  id: string;
  nameBn: string;
  nameEn: string;
  subjects: SubjectTemplate[];
}

export interface SubjectTemplate {
  code: string;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  writtenFull: number;
  mcqFull: number;
  practicalFull: number;
  isOptional?: boolean;
}

export interface ExamDefinition {
  id: string;
  nameBn: string;
  nameEn: string;
  order: number;
  publishedDate: string;
  isPublished?: boolean;
}

export interface StudentRecord {
  id: string;
  roll: string;
  regNo: string;
  nameBn: string;
  nameEn: string;
  fatherNameBn: string;
  fatherNameEn: string;
  motherNameBn: string;
  motherNameEn: string;
  guardianPhone?: string;
  classId: string;
  groupBn: string;
  groupEn: string;
  section: string;
}

export interface RawSubjectMark {
  written: number;
  mcq: number;
  practical: number;
  updatedByName?: string;
  updatedByRole?: 'teacher' | 'school_admin';
  updatedAt?: string;
}

export interface StudentExamMarks {
  studentId: string;
  examId: string;
  marks: Record<string, RawSubjectMark>;
  attendancePercent?: number;
  updatedAt: string;
}

export interface SmsNotificationLog {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  roll: string;
  phone: string;
  message: string;
  status: 'sent' | 'simulated_placeholder' | 'queued_offline' | 'failed';
  providerMode: 'placeholder' | 'live_gateway';
  providerMessageId?: string;
  sentAt: string;
}

export interface ResultDatabase {
  institution: InstitutionConfig;
  platform: PlatformCommercialConfig;
  teachers: SubjectTeacher[];
  classes: ClassDefinition[];
  exams: ExamDefinition[];
  students: StudentRecord[];
  examMarks: StudentExamMarks[];
  smsLogs?: SmsNotificationLog[];
  lastModified: string;
}

export interface ComputedSubjectResult {
  subject: SubjectTemplate;
  written: number;
  mcq: number;
  practical: number;
  total: number;
  percent: number;
  letter: string;
  point: number;
  passed: boolean;
  classHighest: number;
  pointsToNextGrade: number | null;
  nextGradeLetter: string | null;
  updatedByName?: string;
  updatedByRole?: 'teacher' | 'school_admin';
}

export interface ComputedExamResult {
  student: StudentRecord;
  exam: ExamDefinition;
  classDef: ClassDefinition;
  subjects: ComputedSubjectResult[];
  totalObtained: number;
  totalFullMarks: number;
  gpa: number;
  gpaWithoutOptional: number;
  maxScale: number;
  overallLetter: string;
  passed: boolean;
  failedSubjectsCount: number;
  meritPosition: number;
  totalStudentsInClass: number;
  attendancePercent?: number;
}

export interface SubjectComparisonDelta {
  code: string;
  nameBn: string;
  nameEn: string;
  prevTotal: number;
  currTotal: number;
  delta: number;
  prevLetter: string;
  currLetter: string;
}

export interface AdvisoryItem {
  id: string;
  type: 'strength' | 'near_miss' | 'attention' | 'plan';
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
  subjectCode?: string;
}

export interface ComparisonAnalysis {
  previousExam: ExamDefinition;
  previousResult: ComputedExamResult;
  gpaDelta: number;
  totalMarksDelta: number;
  rankDelta: number;
  subjectDeltas: SubjectComparisonDelta[];
  advisories: AdvisoryItem[];
}
