import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SEED_DATABASE } from './src/data/seedData.ts';
import type {
  AuthSessionUser,
  PlatformCommercialConfig,
  ResultDatabase,
  SchoolOrder,
  SubjectTeacher,
} from './src/types/result.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'results_db.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth_store.json');

interface AuthStore {
  mainAdminHash: string | null;
  mainAdminName?: string;
  schoolAdminHash: string | null;
  schoolAdminName?: string;
  teacherHashes: Record<string, string>;
  siteGateHash?: string | null;
  siteGateEnabled?: boolean;
  siteGateHint?: string;
}

interface SessionEntry {
  user: AuthSessionUser;
  expiresAt: number;
}

const sessions = new Map<string, SessionEntry>();
const gateTokens = new Map<string, number>();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeDb(raw: Partial<ResultDatabase>): ResultDatabase {
  return {
    institution: {
      ...SEED_DATABASE.institution,
      ...(raw.institution || {}),
      smsSettings: {
        ...SEED_DATABASE.institution.smsSettings!,
        ...(raw.institution?.smsSettings || {}),
      },
    },
    platform: {
      ...SEED_DATABASE.platform,
      ...(raw.platform || {}),
      plans: Array.isArray(raw.platform?.plans) && raw.platform.plans.length > 0
        ? raw.platform.plans
        : SEED_DATABASE.platform.plans,
      paymentMethods:
        Array.isArray(raw.platform?.paymentMethods) && raw.platform.paymentMethods.length > 0
          ? raw.platform.paymentMethods
          : SEED_DATABASE.platform.paymentMethods,
      orders: Array.isArray(raw.platform?.orders) ? raw.platform.orders : SEED_DATABASE.platform.orders,
    },
    teachers: Array.isArray(raw.teachers) ? raw.teachers : SEED_DATABASE.teachers,
    classes: Array.isArray(raw.classes) && raw.classes.length > 0 ? raw.classes : SEED_DATABASE.classes,
    exams: Array.isArray(raw.exams) && raw.exams.length > 0 ? raw.exams : SEED_DATABASE.exams,
    students: Array.isArray(raw.students) && raw.students.length > 0 ? raw.students : SEED_DATABASE.students,
    examMarks: Array.isArray(raw.examMarks) ? raw.examMarks : SEED_DATABASE.examMarks,
    smsLogs: Array.isArray(raw.smsLogs) ? raw.smsLogs : [],
    lastModified: raw.lastModified || new Date().toISOString(),
  };
}

function readDb(): ResultDatabase {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(SEED_DATABASE, null, 2), 'utf-8');
    return SEED_DATABASE;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as Partial<ResultDatabase>;
    return normalizeDb(raw);
  } catch {
    return SEED_DATABASE;
  }
}

function writeDb(payload: ResultDatabase) {
  ensureDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(payload, null, 2), 'utf-8');
}

function readAuthStore(): AuthStore {
  ensureDir();
  if (!fs.existsSync(AUTH_FILE)) {
    const initial: AuthStore = { mainAdminHash: null, schoolAdminHash: null, teacherHashes: {} };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as Partial<AuthStore>;
    return {
      mainAdminHash: parsed.mainAdminHash || null,
      mainAdminName: parsed.mainAdminName,
      schoolAdminHash: parsed.schoolAdminHash || null,
      schoolAdminName: parsed.schoolAdminName,
      teacherHashes: parsed.teacherHashes || {},
      siteGateHash: parsed.siteGateHash || null,
      siteGateEnabled: parsed.siteGateEnabled !== false,
      siteGateHint: parsed.siteGateHint || '',
    };
  } catch {
    return {
      mainAdminHash: null,
      schoolAdminHash: null,
      teacherHashes: {},
      siteGateHash: null,
      siteGateEnabled: true,
      siteGateHint: '',
    };
  }
}

function writeAuthStore(store: AuthStore) {
  ensureDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function timingSafeComparePlain(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueSession(user: AuthSessionUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { user, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getAuthFromHeader(req: express.Request): AuthSessionUser | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const entry = sessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return entry.user;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'online', timestamp: new Date().toISOString() });
  });

  // --- Normal Entry Code Gate ---
  app.get('/api/gate/status', (_req, res) => {
    const auth = readAuthStore();
    const envCode = (process.env.SITE_ACCESS_CODE || '').trim();
    const gateClaimed = envCode.length > 0 || Boolean(auth.siteGateHash);
    const gateEnabled = envCode.length > 0 ? true : auth.siteGateEnabled !== false;
    res.json({
      gateEnabled,
      gateClaimed,
      hint: auth.siteGateHint || '',
      envConfigured: envCode.length > 0,
    });
  });

  app.post('/api/gate/setup', (req, res) => {
    const { code, hint, skip } = req.body || {};
    const auth = readAuthStore();
    const envCode = (process.env.SITE_ACCESS_CODE || '').trim();
    if (envCode.length > 0 || auth.siteGateHash) {
      res.status(409).json({ error: 'Entry code is already configured' });
      return;
    }

    if (skip === true) {
      auth.siteGateEnabled = false;
      auth.siteGateHash = null;
      writeAuthStore(auth);
      const token = crypto.randomBytes(24).toString('hex');
      gateTokens.set(token, Date.now() + SESSION_TTL_MS);
      res.json({ ok: true, gateToken: token, gateEnabled: false });
      return;
    }

    if (typeof code !== 'string' || code.trim().length < 3) {
      res.status(400).json({ error: 'Entry code must be at least 3 characters' });
      return;
    }
    auth.siteGateHash = hashPassword(code.trim());
    auth.siteGateEnabled = true;
    auth.siteGateHint = typeof hint === 'string' ? hint.trim().slice(0, 120) : '';
    writeAuthStore(auth);

    const token = crypto.randomBytes(24).toString('hex');
    gateTokens.set(token, Date.now() + SESSION_TTL_MS);
    res.json({ ok: true, gateToken: token, gateEnabled: true });
  });

  app.post('/api/gate/verify', (req, res) => {
    const { code } = req.body || {};
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ error: 'Please enter the access code' });
      return;
    }
    const auth = readAuthStore();
    const envCode = (process.env.SITE_ACCESS_CODE || '').trim();
    if (envCode.length === 0 && auth.siteGateEnabled === false) {
      const token = crypto.randomBytes(24).toString('hex');
      gateTokens.set(token, Date.now() + SESSION_TTL_MS);
      res.json({ ok: true, gateToken: token });
      return;
    }

    const valid =
      envCode.length > 0
        ? timingSafeComparePlain(code.trim(), envCode)
        : auth.siteGateHash
          ? verifyPassword(code.trim(), auth.siteGateHash)
          : false;

    if (!valid) {
      res.status(401).json({ error: 'Invalid entry code' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    gateTokens.set(token, Date.now() + SESSION_TTL_MS);
    res.json({ ok: true, gateToken: token });
  });

  app.post('/api/gate/config', (req, res) => {
    const user = getAuthFromHeader(req);
    if (!user || (user.role !== 'school_admin' && user.role !== 'main_admin')) {
      res.status(403).json({ error: 'Only School Head or Main Admin can update the entry code' });
      return;
    }
    const { enabled, newCode, hint } = req.body || {};
    const auth = readAuthStore();
    if (typeof enabled === 'boolean') {
      auth.siteGateEnabled = enabled;
    }
    if (typeof newCode === 'string' && newCode.trim().length > 0) {
      if (newCode.trim().length < 3) {
        res.status(400).json({ error: 'Entry code must be at least 3 characters' });
        return;
      }
      auth.siteGateHash = hashPassword(newCode.trim());
    }
    if (typeof hint === 'string') {
      auth.siteGateHint = hint.trim().slice(0, 120);
    }
    writeAuthStore(auth);
    res.json({
      ok: true,
      gateEnabled: auth.siteGateEnabled !== false,
      gateClaimed: Boolean(auth.siteGateHash),
      hint: auth.siteGateHint || '',
    });
  });

  app.get('/api/store', (_req, res) => {
    res.json(readDb());
  });

  app.post('/api/store', (req, res) => {
    const body = req.body as Partial<ResultDatabase>;
    if (!body || !Array.isArray(body.students) || !Array.isArray(body.exams)) {
      res.status(400).json({ error: 'Invalid database payload' });
      return;
    }
    const existing = readDb();
    // Preserve server-authoritative platform config unless caller has main_admin auth
    const user = getAuthFromHeader(req);
    const nextDb = normalizeDb(body);
    if (user?.role !== 'main_admin') {
      nextDb.platform = existing.platform;
    }
    writeDb(nextDb);
    res.json({ ok: true, savedAt: new Date().toISOString() });
  });

  // --- Auth & Role Management ---
  app.get('/api/auth/status', (_req, res) => {
    const auth = readAuthStore();
    const db = readDb();
    const envMainPass = (process.env.MAIN_ADMIN_PASSCODE || '').trim();
    const teachersStatus = db.teachers.map((t) => ({
      id: t.id,
      username: t.username,
      hasPassword: Boolean(auth.teacherHashes[t.id]),
    }));
    res.json({
      mainAdminClaimed: Boolean(auth.mainAdminHash) || envMainPass.length > 0,
      schoolAdminClaimed: Boolean(auth.schoolAdminHash),
      envMainAdminConfigured: envMainPass.length > 0,
      teachersStatus,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthFromHeader(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/auth/claim', (req, res) => {
    const { role, password, displayName } = req.body || {};
    if (role !== 'main_admin' && role !== 'school_admin') {
      res.status(400).json({ error: 'Invalid claim role' });
      return;
    }
    if (typeof password !== 'string' || password.trim().length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters' });
      return;
    }

    const auth = readAuthStore();
    const envMainPass = (process.env.MAIN_ADMIN_PASSCODE || '').trim();
    const cleanName = typeof displayName === 'string' && displayName.trim() ? displayName.trim() : '';

    if (role === 'main_admin') {
      if (envMainPass.length > 0 || auth.mainAdminHash) {
        res.status(409).json({ error: 'Main Admin passcode is already configured' });
        return;
      }
      auth.mainAdminHash = hashPassword(password.trim());
      auth.mainAdminName = cleanName || 'Main Admin';
      writeAuthStore(auth);
      const user: AuthSessionUser = { role: 'main_admin', name: auth.mainAdminName };
      const token = issueSession(user);
      res.json({ ok: true, token, user });
      return;
    }

    if (auth.schoolAdminHash) {
      res.status(409).json({ error: 'School Head / Admin passcode is already claimed' });
      return;
    }

    auth.schoolAdminHash = hashPassword(password.trim());
    auth.schoolAdminName = cleanName || 'School Head / Admin';
    writeAuthStore(auth);
    const user: AuthSessionUser = { role: 'school_admin', name: auth.schoolAdminName };
    const token = issueSession(user);
    res.json({ ok: true, token, user });
  });

  app.post('/api/auth/login', (req, res) => {
    const { role, username, password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Password is required' });
      return;
    }

    const auth = readAuthStore();
    const envMainPass = (process.env.MAIN_ADMIN_PASSCODE || '').trim();

    if (role === 'main_admin') {
      const valid =
        envMainPass.length > 0
          ? timingSafeComparePlain(password, envMainPass)
          : auth.mainAdminHash
            ? verifyPassword(password, auth.mainAdminHash)
            : false;
      if (!valid) {
        res.status(401).json({ error: 'Invalid Main Admin password' });
        return;
      }
      const user: AuthSessionUser = {
        role: 'main_admin',
        name: auth.mainAdminName || 'Main Admin',
      };
      const token = issueSession(user);
      res.json({ ok: true, token, user });
      return;
    }

    if (role === 'school_admin') {
      const cleanUsername = String(username || '').trim().toLowerCase();
      if (cleanUsername) {
        const db = readDb();
        const customHead = db.teachers.find(
          (t) =>
            t.username.toLowerCase() === cleanUsername &&
            t.role === 'school_admin' &&
            t.active
        );
        const hash = customHead ? auth.teacherHashes[customHead.id] : null;
        if (!customHead || !hash || !verifyPassword(password, hash)) {
          res.status(401).json({ error: 'Invalid School Head / Admin credentials' });
          return;
        }
        const user: AuthSessionUser = {
          role: 'school_admin',
          name: customHead.nameBn,
          teacherId: customHead.id,
        };
        const token = issueSession(user);
        res.json({ ok: true, token, user });
        return;
      }

      if (!auth.schoolAdminHash || !verifyPassword(password, auth.schoolAdminHash)) {
        res.status(401).json({ error: 'Invalid School Head / Admin password' });
        return;
      }
      const user: AuthSessionUser = {
        role: 'school_admin',
        name: auth.schoolAdminName || 'School Head / Admin',
      };
      const token = issueSession(user);
      res.json({ ok: true, token, user });
      return;
    }

    if (role === 'teacher') {
      const db = readDb();
      const teacher = db.teachers.find(
        (t) => t.username.toLowerCase() === String(username || '').trim().toLowerCase()
      );
      if (!teacher || !teacher.active) {
        res.status(401).json({ error: 'Teacher account not found or inactive' });
        return;
      }
      const hash = auth.teacherHashes[teacher.id];
      if (!hash || !verifyPassword(password, hash)) {
        res.status(401).json({ error: 'Invalid teacher password' });
        return;
      }
      const effectiveRole = teacher.role === 'school_admin' ? 'school_admin' : 'teacher';
      const user: AuthSessionUser = {
        role: effectiveRole,
        name: teacher.nameBn,
        teacherId: teacher.id,
        assignedSubjectCodes:
          effectiveRole === 'school_admin' ? undefined : teacher.assignedSubjectCodes,
      };
      const token = issueSession(user);
      res.json({ ok: true, token, user });
      return;
    }

    res.status(400).json({ error: 'Invalid role' });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      sessions.delete(header.slice(7).trim());
    }
    res.json({ ok: true });
  });

  // --- Teacher Management (School Admin / Main Admin only) ---
  app.post('/api/teachers', (req, res) => {
    const user = getAuthFromHeader(req);
    if (!user || (user.role !== 'school_admin' && user.role !== 'main_admin')) {
      res.status(403).json({ error: 'Only School Head / Admin can manage teachers' });
      return;
    }

    const { action, teacher, password } = req.body || {};
    const db = readDb();
    const auth = readAuthStore();

    if (action === 'delete' && teacher?.id) {
      db.teachers = db.teachers.filter((t) => t.id !== teacher.id);
      delete auth.teacherHashes[teacher.id];
      writeDb(db);
      writeAuthStore(auth);
      res.json({ ok: true, teachers: db.teachers });
      return;
    }

    if (!teacher || !teacher.username || (!teacher.nameBn && !teacher.nameEn)) {
      res.status(400).json({ error: 'Teacher name and username are required' });
      return;
    }

    const id = String(teacher.id || `tch_${Date.now()}`);
    const cleanTeacher: SubjectTeacher = {
      id,
      role: teacher.role === 'school_admin' ? 'school_admin' : 'teacher',
      nameBn: String(teacher.nameBn || teacher.nameEn).trim(),
      nameEn: String(teacher.nameEn || teacher.nameBn).trim(),
      username: String(teacher.username).trim().toLowerCase(),
      assignedSubjectCodes: Array.isArray(teacher.assignedSubjectCodes)
        ? teacher.assignedSubjectCodes.map(String)
        : [],
      active: teacher.active !== false,
      createdAt: teacher.createdAt || new Date().toISOString(),
    };

    const existingIdx = db.teachers.findIndex((t) => t.id === id);
    if (existingIdx >= 0) {
      db.teachers[existingIdx] = cleanTeacher;
    } else {
      if (db.teachers.some((t) => t.username === cleanTeacher.username)) {
        res.status(409).json({ error: 'Teacher username already exists' });
        return;
      }
      db.teachers.push(cleanTeacher);
    }

    if (typeof password === 'string' && password.trim().length >= 4) {
      auth.teacherHashes[id] = hashPassword(password.trim());
    } else if (!auth.teacherHashes[id]) {
      res.status(400).json({ error: 'Initial password (min 4 chars) is required for new teacher' });
      return;
    }

    db.lastModified = new Date().toISOString();
    writeDb(db);
    writeAuthStore(auth);
    res.json({ ok: true, teachers: db.teachers });
  });

  // --- Role-Enforced Marks Saving ---
  app.post('/api/marks/teacher-save', (req, res) => {
    const user = getAuthFromHeader(req);
    if (!user || (user.role !== 'teacher' && user.role !== 'school_admin' && user.role !== 'main_admin')) {
      res.status(401).json({ error: 'Authentication required to save marks' });
      return;
    }

    const { examId, entries } = req.body || {};
    if (typeof examId !== 'string' || !Array.isArray(entries)) {
      res.status(400).json({ error: 'examId and entries array are required' });
      return;
    }

    const db = readDb();
    let allowedSubjects: string[] | null = null;
    let actorName = user.name;

    if (user.role === 'teacher') {
      const freshTeacher = db.teachers.find((t) => t.id === user.teacherId);
      if (!freshTeacher || !freshTeacher.active) {
        res.status(403).json({ error: 'Teacher account inactive' });
        return;
      }
      allowedSubjects = freshTeacher.assignedSubjectCodes;
      actorName = freshTeacher.nameBn;
    }

    const now = new Date().toISOString();
    for (const item of entries) {
      const studentId = String(item.studentId || '');
      const subjectMarks = item.marks || {};
      const attendancePercent =
        typeof item.attendancePercent === 'number' ? item.attendancePercent : undefined;

      // Enforce subject ownership for teacher role
      const codes = Object.keys(subjectMarks);
      if (allowedSubjects !== null) {
        for (const code of codes) {
          if (!allowedSubjects.includes(code)) {
            res.status(403).json({
              error: `Permission denied: subject ${code} is not assigned to your account`,
            });
            return;
          }
        }
      }

      let record = db.examMarks.find((m) => m.studentId === studentId && m.examId === examId);
      if (!record) {
        record = {
          studentId,
          examId,
          marks: {},
          attendancePercent: attendancePercent ?? 90,
          updatedAt: now,
        };
        db.examMarks.push(record);
      }

      if (attendancePercent !== undefined && user.role !== 'teacher') {
        record.attendancePercent = attendancePercent;
      } else if (attendancePercent !== undefined && record.attendancePercent === undefined) {
        record.attendancePercent = attendancePercent;
      }

      for (const code of codes) {
        const raw = subjectMarks[code];
        record.marks[code] = {
          written: Math.max(0, Number(raw?.written) || 0),
          mcq: Math.max(0, Number(raw?.mcq) || 0),
          practical: Math.max(0, Number(raw?.practical) || 0),
          updatedByName: actorName,
          updatedByRole: user.role === 'teacher' ? 'teacher' : 'school_admin',
          updatedAt: now,
        };
      }
      record.updatedAt = now;
    }

    db.lastModified = now;
    writeDb(db);
    res.json({ ok: true, examMarks: db.examMarks });
  });

  // --- Platform Owner (Main Admin) Pricing, Payment Accounts & Order Approval ---
  app.post('/api/platform/config', (req, res) => {
    const user = getAuthFromHeader(req);
    if (!user || user.role !== 'main_admin') {
      res.status(403).json({ error: 'Only Main Platform Admin can modify pricing and payment settings' });
      return;
    }

    const body = req.body as Partial<PlatformCommercialConfig>;
    if (!body || !Array.isArray(body.plans) || !Array.isArray(body.paymentMethods)) {
      res.status(400).json({ error: 'Invalid platform configuration' });
      return;
    }

    const db = readDb();
    db.platform = {
      platformBrandBn: body.platformBrandBn || db.platform.platformBrandBn,
      platformBrandEn: body.platformBrandEn || db.platform.platformBrandEn,
      supportPhone: body.supportPhone || db.platform.supportPhone,
      plans: body.plans.map((p) => ({
        ...p,
        priceBdt: Math.max(0, Number(p.priceBdt) || 0),
        maxStudents: Math.max(1, Number(p.maxStudents) || 100),
      })),
      paymentMethods: body.paymentMethods,
      orders: Array.isArray(body.orders) ? body.orders : db.platform.orders,
    };

    // Sync active institution license if any matching approved/rejected order changed
    const latestMatching = db.platform.orders.find(
      (o) =>
        o.schoolNameBn === db.institution.nameBn ||
        o.schoolNameEn === db.institution.nameEn ||
        (db.institution.eiin !== '000000' && o.eiin === db.institution.eiin)
    );
    if (latestMatching) {
      db.institution.activePlanId = latestMatching.planId;
      db.institution.activePlanName = latestMatching.planName;
      db.institution.licenseStatus =
        latestMatching.status === 'approved'
          ? 'active'
          : latestMatching.status === 'pending'
            ? 'pending_verification'
            : 'trial';
    }

    db.lastModified = new Date().toISOString();
    writeDb(db);
    res.json({ ok: true, db });
  });

  // --- Client School Order & Payment Submission ---
  app.post('/api/orders', (req, res) => {
    const {
      schoolNameBn,
      schoolNameEn,
      eiin,
      addressBn,
      addressEn,
      contactPhone,
      planId,
      paymentMethod,
      senderNumber,
      transactionId,
    } = req.body || {};

    if ((!schoolNameBn && !schoolNameEn) || !planId || !paymentMethod || !senderNumber || !transactionId) {
      res.status(400).json({ error: 'School name, plan, payment method, sender phone, and TrxID are required' });
      return;
    }

    const db = readDb();
    const plan = db.platform.plans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Selected plan not found' });
      return;
    }

    const order: SchoolOrder = {
      id: `ord_${Date.now()}`,
      schoolNameBn: String(schoolNameBn || schoolNameEn).trim(),
      schoolNameEn: String(schoolNameEn || schoolNameBn).trim(),
      eiin: String(eiin || '000000').trim(),
      contactPhone: String(contactPhone || senderNumber).trim(),
      planId: plan.id,
      planName: plan.nameBn,
      amountBdt: plan.priceBdt,
      paymentMethod,
      senderNumber: String(senderNumber).trim(),
      transactionId: String(transactionId).trim().toUpperCase(),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    db.platform.orders = [order, ...(db.platform.orders || [])];
    // Onboard this buyer school's name cleanly
    db.institution = {
      ...db.institution,
      isCustomized: true,
      nameBn: order.schoolNameBn,
      nameEn: order.schoolNameEn,
      eiin: order.eiin,
      addressBn: addressBn ? String(addressBn).trim() : db.institution.addressBn,
      addressEn: addressEn ? String(addressEn).trim() : db.institution.addressEn,
      activePlanId: plan.id,
      activePlanName: plan.nameBn,
      licenseStatus: 'pending_verification',
    };
    db.lastModified = new Date().toISOString();
    writeDb(db);
    res.json({ ok: true, order, db });
  });

  // --- SMS Endpoints ---
  app.get('/api/sms/config', (_req, res) => {
    const rawUrl = process.env.SMS_GATEWAY_URL || 'https://api.example-sms-gateway.com/v1/send';
    const rawKey = process.env.SMS_API_KEY || '';
    const senderId = process.env.SMS_SENDER_ID || 'StudentResult';
    const isPlaceholder =
      !rawKey ||
      rawKey === 'MY_SMS_GATEWAY_API_KEY' ||
      rawUrl.includes('example-sms-gateway.com');

    let endpointHost = 'api.example-sms-gateway.com';
    try {
      endpointHost = new URL(rawUrl).host;
    } catch {
      // keep fallback host
    }

    res.json({
      mode: isPlaceholder ? 'placeholder' : 'live_gateway',
      senderId,
      endpointHost,
    });
  });

  app.post('/api/sms/dispatch', async (req, res) => {
    const { examId, recipients } = req.body || {};
    if (typeof examId !== 'string' || !Array.isArray(recipients) || recipients.length === 0) {
      res.status(400).json({ error: 'examId and non-empty recipients array are required' });
      return;
    }
    if (recipients.length > 200) {
      res.status(400).json({ error: 'Maximum 200 recipients per batch' });
      return;
    }

    const gatewayUrl = process.env.SMS_GATEWAY_URL || 'https://api.example-sms-gateway.com/v1/send';
    const apiKey = process.env.SMS_API_KEY || '';
    const senderId = process.env.SMS_SENDER_ID || 'StudentResult';
    const isPlaceholder =
      !apiKey ||
      apiKey === 'MY_SMS_GATEWAY_API_KEY' ||
      gatewayUrl.includes('example-sms-gateway.com');

    let parsedGateway: URL | null = null;
    if (!isPlaceholder) {
      try {
        parsedGateway = new URL(gatewayUrl);
        const h = parsedGateway.hostname.toLowerCase();
        const isPrivate =
          h === 'localhost' ||
          h === '127.0.0.1' ||
          h === '::1' ||
          h.startsWith('10.') ||
          h.startsWith('192.168.') ||
          h === '169.254.169.254';
        if ((parsedGateway.protocol !== 'https:' && parsedGateway.protocol !== 'http:') || isPrivate) {
          res.status(400).json({ error: 'Configured SMS_GATEWAY_URL is not an allowed external endpoint' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Invalid SMS_GATEWAY_URL configuration' });
        return;
      }
    }

    const logs = [];
    const now = new Date().toISOString();

    for (let i = 0; i < recipients.length; i++) {
      const item = recipients[i] || {};
      const phone = String(item.phone || '').trim();
      const message = String(item.message || '').trim().slice(0, 480);
      const studentId = String(item.studentId || '').trim();
      const studentName = String(item.studentName || '').trim();
      const roll = String(item.roll || '').trim();

      if (!/^\+?[0-9\-\s]{6,20}$/.test(phone) || !message) {
        logs.push({
          id: `sms_${Date.now()}_${i}`,
          examId,
          studentId,
          studentName,
          roll,
          phone,
          message,
          status: 'failed',
          providerMode: isPlaceholder ? 'placeholder' : 'live_gateway',
          sentAt: now,
        });
        continue;
      }

      if (isPlaceholder || !parsedGateway) {
        logs.push({
          id: `sms_${Date.now()}_${i}`,
          examId,
          studentId,
          studentName,
          roll,
          phone,
          message,
          status: 'simulated_placeholder',
          providerMode: 'placeholder',
          providerMessageId: `PLH-${Date.now().toString(36).toUpperCase()}-${i + 1}`,
          sentAt: now,
        });
      } else {
        try {
          const gwRes = await fetch(parsedGateway.toString(), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              senderId,
              to: phone,
              message,
            }),
          });
          logs.push({
            id: `sms_${Date.now()}_${i}`,
            examId,
            studentId,
            studentName,
            roll,
            phone,
            message,
            status: gwRes.ok ? 'sent' : 'failed',
            providerMode: 'live_gateway',
            providerMessageId: gwRes.ok ? `GW-${Date.now().toString(36).toUpperCase()}-${i + 1}` : undefined,
            sentAt: now,
          });
        } catch {
          logs.push({
            id: `sms_${Date.now()}_${i}`,
            examId,
            studentId,
            studentName,
            roll,
            phone,
            message,
            status: 'failed',
            providerMode: 'live_gateway',
            sentAt: now,
          });
        }
      }
    }

    res.json({ ok: true, logs });
  });

  app.get('/api/python-server', (_req, res) => {
    const pyPath = path.join(__dirname, 'python_app', 'app.py');
    if (fs.existsSync(pyPath)) {
      res.setHeader('Content-Disposition', 'attachment; filename="app.py"');
      res.type('text/plain').send(fs.readFileSync(pyPath, 'utf-8'));
    } else {
      res.status(404).json({ error: 'Python server file not found' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Result server running at http://localhost:${PORT}`);
  });
}

startServer();
