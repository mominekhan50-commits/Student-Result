import { useEffect, useState } from 'react';
import {
  Globe,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Printer,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ClassAnalyticsView } from './components/ClassAnalyticsView';
import { EntryGateView, GateStatusState } from './components/EntryGateView';
import { InstitutionCommercialView } from './components/InstitutionCommercialView';
import { LoginDashboard } from './components/LoginDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ResultLookupView } from './components/ResultLookupView';
import { TeacherEntryView } from './components/TeacherEntryView';
import { WebsiteHomeView } from './components/WebsiteHomeView';
import { SEED_DATABASE } from './data/seedData';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { t } from './i18n/translations';
import { AuthSessionUser, Language, ResultDatabase, UserRole } from './types/result';
import {
  bootstrapDatabase,
  pushToServer,
  saveDatabaseOfflineFirst,
  setPendingSyncFlag,
} from './utils/offlineDb';

type ActiveTab = 'home' | 'lookup' | 'teacher' | 'analytics' | 'business';

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [preferredLoginRole, setPreferredLoginRole] = useState<UserRole | undefined>(undefined);
  const [preselectedPlanId, setPreselectedPlanId] = useState<string | undefined>(undefined);
  const [db, setDb] = useState<ResultDatabase>(SEED_DATABASE);
  const [isLoaded, setIsLoaded] = useState(false);
  const [pendingSync, setPendingSync] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Normal Site Entry Code Gate (required before entering site when enabled)
  const [gateChecked, setGateChecked] = useState(false);
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [gateStatus, setGateStatus] = useState<GateStatusState>({
    gateEnabled: true,
    gateClaimed: false,
    hint: '',
  });

  // In-memory Bearer session tokens (never persisted in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<AuthSessionUser | null>(null);

  const [jumpTarget, setJumpTarget] = useState<{
    roll?: string;
    classId?: string;
    examId?: string;
  }>({});

  const isOnline = useOnlineStatus();
  const dict = t(lang);
  const isBn = lang === 'bn';

  useEffect(() => {
    let mounted = true;
    fetch('/api/gate/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted) return;
        if (data) {
          setGateStatus({
            gateEnabled: Boolean(data.gateEnabled),
            gateClaimed: Boolean(data.gateClaimed),
            hint: String(data.hint || ''),
            envConfigured: Boolean(data.envConfigured),
          });
          setGateUnlocked(!data.gateEnabled);
        } else {
          setGateUnlocked(true);
        }
        setGateChecked(true);
      })
      .catch(() => {
        if (!mounted) return;
        // Offline PWA fallback
        setGateUnlocked(true);
        setGateChecked(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    bootstrapDatabase().then((res) => {
      if (!mounted) return;
      setDb(res.data);
      setPendingSync(res.pendingSync);
      setIsLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (isOnline && pendingSync && isLoaded) {
      setIsSyncing(true);
      pushToServer(db)
        .then((ok) => {
          if (ok) {
            setPendingSyncFlag(false);
            setPendingSync(false);
          }
        })
        .finally(() => setIsSyncing(false));
    }
  }, [isOnline, pendingSync, isLoaded, db]);

  const handleAuthenticated = (token: string, user: AuthSessionUser) => {
    setAuthToken(token);
    setSessionUser(user);
    setShowLoginScreen(false);
    if (user.role === 'main_admin') {
      setActiveTab('business');
    } else {
      setActiveTab('teacher');
    }
  };

  const handleLogout = () => {
    if (authToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setSessionUser(null);
    setShowLoginScreen(true);
  };

  const navigateTab = (tab: ActiveTab) => {
    setShowLoginScreen(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLogin = (role?: UserRole) => {
    setPreferredLoginRole(role);
    setShowLoginScreen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLookup = (rollOrReg?: string) => {
    if (rollOrReg) {
      setJumpTarget((prev) => ({
        roll: rollOrReg,
        classId: prev.classId,
        examId: prev.examId,
      }));
    }
    navigateTab('lookup');
  };

  const handleSelectPlan = (planId: string) => {
    setPreselectedPlanId(planId);
    navigateTab('business');
  };

  const handleUpdateDb = async (nextDb: ResultDatabase) => {
    setDb(nextDb);
    const res = await saveDatabaseOfflineFirst(nextDb);
    setPendingSync(!res.syncedToServer);
  };

  const handleManualSync = async () => {
    if (!isOnline || isSyncing) return;
    setIsSyncing(true);
    const ok = await pushToServer(db);
    if (ok) {
      setPendingSyncFlag(false);
      setPendingSync(false);
    }
    setIsSyncing(false);
  };

  const handleViewStudentResult = (roll: string, classId: string, examId: string) => {
    setJumpTarget({ roll, classId, examId });
    setShowLoginScreen(false);
    setActiveTab('lookup');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGateUnlocked = (_token: string, updated?: Partial<GateStatusState>) => {
    if (updated) {
      setGateStatus((prev) => ({ ...prev, ...updated }));
    }
    setGateUnlocked(true);
  };

  const handleLockGate = () => {
    handleLogout();
    setGateUnlocked(false);
    fetch('/api/gate/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setGateStatus({
            gateEnabled: Boolean(data.gateEnabled),
            gateClaimed: Boolean(data.gateClaimed),
            hint: String(data.hint || ''),
            envConfigured: Boolean(data.envConfigured),
          });
        }
      })
      .catch(() => {});
  };

  const handlePrimaryAction = () => {
    if (!showLoginScreen && activeTab === 'lookup') {
      window.print();
    } else if (sessionUser) {
      navigateTab(sessionUser.role === 'main_admin' ? 'business' : 'teacher');
    } else {
      openLogin('school_admin');
    }
  };

  if (!gateChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 space-y-3">
          <div className="h-6 w-40 bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-64 bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!gateUnlocked && gateStatus.gateEnabled) {
    return (
      <EntryGateView
        lang={lang}
        onToggleLang={setLang}
        gateStatus={gateStatus}
        onUnlocked={handleGateUnlocked}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract (Hidden when printing) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTab('home')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dict.brand}
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['home', dict.navHome],
                ['lookup', dict.navLookup],
                ['teacher', dict.navTeacher],
                ['analytics', dict.navAnalytics],
                ['business', dict.navBusiness],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigateTab(key)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !showLoginScreen && activeTab === key
                    ? 'border-emerald-700 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {!showLoginScreen && activeTab === 'lookup' ? (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  {dict.primaryPrint}
                </>
              ) : sessionUser ? (
                <>
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  {isBn ? 'ড্যাশবোর্ড' : 'Dashboard'}
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  {dict.primaryLogin}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Compact Nav Row */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {(
            [
              ['home', dict.navHome],
              ['lookup', dict.navLookup],
              ['teacher', dict.navTeacher],
              ['analytics', dict.navAnalytics],
              ['business', dict.navBusiness],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => navigateTab(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                !showLoginScreen && activeTab === key
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Sub-Bar */}
      <div className="no-print border-b border-slate-200 bg-slate-100/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-600 truncate">
            <span className="font-semibold text-slate-800">
              {db.institution.isCustomized
                ? isBn
                  ? db.institution.nameBn
                  : db.institution.nameEn
                : isBn
                  ? 'স্টুডেন্ট রেজাল্ট · মাল্টি-স্কুল প্ল্যাটফর্ম'
                  : 'Student Result · Multi-School Platform'}
            </span>
            {db.institution.isCustomized && (
              <>
                <span className="mx-2 text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span>
                  {isBn ? 'ইআইআইএন' : 'EIIN'}{' '}
                  <span className="font-mono tabular-nums">{db.institution.eiin}</span>
                </span>
              </>
            )}
            <span className="hidden sm:inline mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">
              {db.institution.gradingPreset === 'bd_gpa_5' ? 'GPA 5.00' : 'CGPA 4.00'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium">
              {isOnline ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <Wifi className="w-3.5 h-3.5" />
                  {dict.onlineMode}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <WifiOff className="w-3.5 h-3.5" />
                  {dict.offlineMode}
                </span>
              )}
              {pendingSync && isOnline && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isSyncing}
                  className="ml-1 inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  {dict.syncNow}
                </button>
              )}
            </div>

            <PWAInstallButton lang={lang} />

            {sessionUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
                <span className="max-w-[140px] truncate">{sessionUser.name}</span>
                <span className="text-slate-400">·</span>
                <span className="text-red-700">{isBn ? 'লগআউট' : 'Logout'}</span>
              </button>
            ) : (
              !showLoginScreen && (
                <button
                  type="button"
                  onClick={() => openLogin('school_admin')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {isBn ? 'লগইন ড্যাশবোর্ড' : 'Login Portal'}
                </button>
              )
            )}

            {gateStatus.gateEnabled && (
              <button
                type="button"
                onClick={handleLockGate}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                title={isBn ? 'প্রবেশ কোড স্ক্রিনে ফিরে যান' : 'Lock to Entry Code Screen'}
              >
                <Lock className="w-3 h-3 text-slate-500" />
                {isBn ? 'লক' : 'Lock'}
              </button>
            )}

            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5">
              <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-1" />
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  lang === 'bn' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!isLoaded ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-4">
            <div className="h-7 w-72 bg-slate-100 rounded-md animate-pulse" />
            <div className="h-4 w-96 bg-slate-100 rounded-md animate-pulse" />
            <div className="h-48 w-full bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : showLoginScreen ? (
          <LoginDashboard
            db={db}
            lang={lang}
            initialRole={preferredLoginRole}
            onAuthenticated={handleAuthenticated}
            onOpenLookup={() => navigateTab('lookup')}
            onOpenPlans={() => navigateTab('business')}
            onBackHome={() => navigateTab('home')}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <WebsiteHomeView
                db={db}
                lang={lang}
                onOpenLookup={handleOpenLookup}
                onOpenAnalytics={() => navigateTab('analytics')}
                onOpenLogin={openLogin}
                onSelectPlan={handleSelectPlan}
                onOpenPlans={() => navigateTab('business')}
              />
            )}
            {activeTab === 'lookup' && (
              <ResultLookupView
                db={db}
                lang={lang}
                initialRoll={jumpTarget.roll}
                initialClassId={jumpTarget.classId}
                initialExamId={jumpTarget.examId}
                onJumpToTeacher={() => navigateTab('teacher')}
                onJumpToPlans={() => navigateTab('business')}
              />
            )}
            {activeTab === 'teacher' && (
              <TeacherEntryView
                db={db}
                lang={lang}
                sessionUser={sessionUser}
                authToken={authToken}
                onAuthenticated={handleAuthenticated}
                onLogout={handleLogout}
                onUpdateDb={handleUpdateDb}
                onViewStudentResult={handleViewStudentResult}
              />
            )}
            {activeTab === 'analytics' && (
              <ClassAnalyticsView
                db={db}
                lang={lang}
                onUpdateDb={handleUpdateDb}
                onViewStudentResult={handleViewStudentResult}
              />
            )}
            {activeTab === 'business' && (
              <InstitutionCommercialView
                db={db}
                lang={lang}
                initialPlanId={preselectedPlanId}
                mainAdminSession={sessionUser?.role === 'main_admin' ? sessionUser : null}
                mainAdminToken={sessionUser?.role === 'main_admin' ? authToken : null}
                onMainAdminAuth={handleAuthenticated}
                onMainAdminLogout={handleLogout}
                onUpdateDb={handleUpdateDb}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Editorial Website Footer */}
      <footer className="no-print border-t border-slate-200 bg-white py-8 text-xs text-slate-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 space-y-2">
            <div className="text-sm font-bold text-slate-900">
              {db.institution.isCustomized
                ? isBn
                  ? db.institution.nameBn
                  : db.institution.nameEn
                : dict.brand}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">
              {isBn
                ? 'শিক্ষা প্রতিষ্ঠানের জন্য স্বয়ংক্রিয় রেজাল্ট প্রকাশ, A4 মার্কশিট প্রিন্ট, বিষয়ভিত্তিক শিক্ষক প্যানেল, মেধাতালিকা এবং পেইড প্যাকেজ ওয়েবসাইট।'
                : 'Academic result publication, A4 marksheet printing, subject-teacher workflow, merit analytics, and school licensing platform.'}
            </p>
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-x-6 gap-y-2 font-medium text-slate-700">
            <button
              type="button"
              onClick={() => navigateTab('home')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              {dict.navHome}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('lookup')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              {dict.navLookup}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('analytics')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              {dict.navAnalytics}
            </button>
            <button
              type="button"
              onClick={() => navigateTab('business')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              {dict.navBusiness}
            </button>
            <button
              type="button"
              onClick={() => openLogin('school_admin')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              {dict.primaryLogin}
            </button>
          </div>

          <div className="md:col-span-3 md:text-right space-y-1 text-slate-500">
            <div className="font-mono tabular-nums text-slate-700">
              {isBn ? 'সাপোর্ট:' : 'Support:'} {db.platform.supportPhone}
            </div>
            <div>
              {isBn
                ? 'অফলাইন PWA + Python লোকাল সার্ভার সমর্থিত'
                : 'Offline PWA + Python Server Ready'}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
