import React, { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Database,
  Download,
  LogOut,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Terminal,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { SEED_DATABASE } from '../data/seedData';
import { t } from '../i18n/translations';
import {
  AuthSessionUser,
  GradingPreset,
  InstitutionConfig,
  Language,
  PaymentMethodConfig,
  ResultDatabase,
  SchoolOrder,
  SubscriptionPlan,
} from '../types/result';
import { formatNumberBn } from '../utils/grading';
import { fetchSmsGatewayStatus, SmsGatewayStatus } from '../utils/smsService';
import { RoleAuthPanel } from './RoleAuthPanel';

interface InstitutionCommercialViewProps {
  db: ResultDatabase;
  lang: Language;
  initialPlanId?: string;
  mainAdminSession: AuthSessionUser | null;
  mainAdminToken: string | null;
  onMainAdminAuth: (token: string, user: AuthSessionUser) => void;
  onMainAdminLogout: () => void;
  onUpdateDb: (nextDb: ResultDatabase) => Promise<void>;
}

type CommercialTab = 'plans_payment' | 'school_settings' | 'owner_admin';

export const InstitutionCommercialView: React.FC<InstitutionCommercialViewProps> = ({
  db,
  lang,
  initialPlanId,
  mainAdminSession,
  mainAdminToken,
  onMainAdminAuth,
  onMainAdminLogout,
  onUpdateDb,
}) => {
  const dict = t(lang);
  const isBn = lang === 'bn';

  const [subTab, setSubTab] = useState<CommercialTab>(
    mainAdminSession && mainAdminToken && !initialPlanId ? 'owner_admin' : 'plans_payment'
  );
  const [inst, setInst] = useState<InstitutionConfig>(db.institution);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [smsGateway, setSmsGateway] = useState<SmsGatewayStatus | null>(null);

  React.useEffect(() => {
    if (mainAdminSession && mainAdminToken && !initialPlanId) {
      setSubTab('owner_admin');
    }
  }, [mainAdminSession, mainAdminToken, initialPlanId]);

  // Sync local form when db updates externally
  React.useEffect(() => {
    setInst(db.institution);
  }, [db.institution]);

  React.useEffect(() => {
    fetchSmsGatewayStatus().then(setSmsGateway);
  }, []);

  // Buyer Checkout State
  const [selectedPlanId, setSelectedPlanId] = useState(
    initialPlanId || db.platform.plans[1]?.id || db.platform.plans[0]?.id || ''
  );

  React.useEffect(() => {
    if (initialPlanId) {
      setSelectedPlanId(initialPlanId);
      setSubTab('plans_payment');
    }
  }, [initialPlanId]);
  const enabledMethods = db.platform.paymentMethods.filter((m) => m.enabled);
  const [selectedMethodId, setSelectedMethodId] = useState<PaymentMethodConfig['id']>(
    enabledMethods[0]?.id || 'bkash'
  );
  const [buyerSchoolBn, setBuyerSchoolBn] = useState(
    db.institution.isCustomized ? db.institution.nameBn : ''
  );
  const [buyerSchoolEn, setBuyerSchoolEn] = useState(
    db.institution.isCustomized ? db.institution.nameEn : ''
  );
  const [buyerEiin, setBuyerEiin] = useState(
    db.institution.isCustomized ? db.institution.eiin : ''
  );
  const [buyerAddressBn, setBuyerAddressBn] = useState(
    db.institution.isCustomized ? db.institution.addressBn : ''
  );
  const [buyerPhone, setBuyerPhone] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Main Admin Editable Drafts
  const [draftPlans, setDraftPlans] = useState<SubscriptionPlan[]>(db.platform.plans);
  const [draftMethods, setDraftMethods] = useState<PaymentMethodConfig[]>(
    db.platform.paymentMethods
  );
  const [draftOrders, setDraftOrders] = useState<SchoolOrder[]>(db.platform.orders || []);
  const [draftSupportPhone, setDraftSupportPhone] = useState(db.platform.supportPhone);

  // Normal Entry Gate Settings (Main Admin)
  const [gateEnabledDraft, setGateEnabledDraft] = useState(true);
  const [gateHintDraft, setGateHintDraft] = useState('');
  const [gateNewCodeDraft, setGateNewCodeDraft] = useState('');

  React.useEffect(() => {
    fetch('/api/gate/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setGateEnabledDraft(Boolean(data.gateEnabled));
          setGateHintDraft(String(data.hint || ''));
        }
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    setDraftPlans(db.platform.plans);
    setDraftMethods(db.platform.paymentMethods);
    setDraftOrders(db.platform.orders || []);
    setDraftSupportPhone(db.platform.supportPhone);
  }, [db.platform]);

  const activePlan =
    db.platform.plans.find((p) => p.id === selectedPlanId) || db.platform.plans[0];
  const activePaymentMethod =
    db.platform.paymentMethods.find((m) => m.id === selectedMethodId) || enabledMethods[0];

  const notifySuccess = (msg: string) => {
    setErrorMsg(null);
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(null), 4500);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !activePaymentMethod) return;
    setErrorMsg(null);
    setSubmittingOrder(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolNameBn: buyerSchoolBn.trim() || buyerSchoolEn.trim(),
          schoolNameEn: buyerSchoolEn.trim() || buyerSchoolBn.trim(),
          eiin: buyerEiin.trim() || '000000',
          addressBn: buyerAddressBn.trim(),
          addressEn: buyerAddressBn.trim(),
          contactPhone: buyerPhone.trim() || senderNumber.trim(),
          planId: activePlan.id,
          paymentMethod: activePaymentMethod.id,
          senderNumber: senderNumber.trim(),
          transactionId: trxId.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit order');
        return;
      }
      await onUpdateDb(data.db);
      setSenderNumber('');
      setTrxId('');
      notifySuccess(
        isBn
          ? `পেমেন্ট জমা হয়েছে (TrxID: ${data.order.transactionId})! আপনার প্রতিষ্ঠানের নাম "${data.order.schoolNameBn}" সেট হয়েছে। মেইন অ্যাডমিন অনুমোদন করলে লাইসেন্স সক্রিয় হবে।`
          : `Payment submitted (TrxID: ${data.order.transactionId})! School "${data.order.schoolNameEn}" onboarded and awaiting Main Admin verification.`
      );
    } catch {
      setErrorMsg(
        isBn
          ? 'পেমেন্ট পাঠাতে সার্ভারের সাথে সংযোগ প্রয়োজন।'
          : 'Online connection required to submit payment order.'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSaveInst = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateDb({
      ...db,
      institution: { ...inst, isCustomized: true },
    });
    notifySuccess(
      isBn
        ? 'প্রতিষ্ঠানের তথ্য ও গ্রেডিং নিয়ম সংরক্ষিত হয়েছে — সকল মার্কশিটে আপডেট হয়েছে।'
        : 'Institution branding & grading rules saved across all transcripts.'
    );
  };

  const saveOwnerPlatformConfig = async (
    nextPlans = draftPlans,
    nextMethods = draftMethods,
    nextOrders = draftOrders
  ) => {
    if (!mainAdminToken) return;
    setErrorMsg(null);
    try {
      const res = await fetch('/api/platform/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mainAdminToken}`,
        },
        body: JSON.stringify({
          platformBrandBn: db.platform.platformBrandBn,
          platformBrandEn: db.platform.platformBrandEn,
          supportPhone: draftSupportPhone,
          plans: nextPlans,
          paymentMethods: nextMethods,
          orders: nextOrders,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to save platform settings');
        return;
      }
      await onUpdateDb(data.db);
      notifySuccess(
        isBn
          ? 'প্যাকেজের দাম, পেমেন্ট অপশন ও অর্ডার স্ট্যাটাস আপডেট করা হয়েছে!'
          : 'Custom plan prices, payment options, and order statuses updated!'
      );
    } catch {
      setErrorMsg(isBn ? 'সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে।' : 'Failed to reach server.');
    }
  };

  const handleAddCustomPlan = () => {
    const newPlan: SubscriptionPlan = {
      id: `plan_${Date.now()}`,
      nameBn: 'কাস্টম প্যাকেজ',
      nameEn: 'Custom Package',
      billingCycle: 'yearly',
      priceBdt: 2990,
      maxStudents: 500,
      featuresBn: ['স্বয়ংক্রিয় গ্রেডিং ও তুলনামূলক বিশ্লেষণ', 'অফলাইন ও অনলাইন ব্যবহার'],
      featuresEn: ['Auto-grading & comparative advisory', 'Offline & online support'],
    };
    setDraftPlans([...draftPlans, newPlan]);
  };

  const handleOrderDecision = async (orderId: string, status: 'approved' | 'rejected') => {
    const updated = draftOrders.map((o) =>
      o.id === orderId ? { ...o, status, reviewedAt: new Date().toISOString() } : o
    );
    setDraftOrders(updated);
    await saveOwnerPlatformConfig(draftPlans, draftMethods, updated);
  };

  const handleSaveGateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mainAdminToken) return;
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gate/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mainAdminToken}`,
        },
        body: JSON.stringify({
          enabled: gateEnabledDraft,
          newCode: gateNewCodeDraft.trim() || undefined,
          hint: gateHintDraft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update entry code settings');
        return;
      }
      setGateNewCodeDraft('');
      notifySuccess(
        isBn ? 'সাধারণ প্রবেশ কোড সেটিংস আপডেট হয়েছে।' : 'Site entry code settings updated.'
      );
    } catch {
      setErrorMsg(isBn ? 'সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে।' : 'Failed to save entry code settings.');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student_result_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ResultDatabase;
      if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.exams)) {
        await onUpdateDb(parsed);
        notifySuccess(isBn ? 'ডাটাবেস ব্যাকআপ পুনরুদ্ধার সম্পন্ন!' : 'Database backup restored!');
      }
    } catch {
      setErrorMsg(isBn ? 'অকার্যকর JSON ফাইল।' : 'Invalid JSON backup file.');
    }
  };

  const handleResetDemo = async () => {
    await onUpdateDb(SEED_DATABASE);
    setInst(SEED_DATABASE.institution);
    setConfirmReset(false);
    notifySuccess(isBn ? 'ডেমো ডাটাবেস রিসেট করা হয়েছে।' : 'Reset to default dataset.');
  };

  const cycleLabel = (c: SubscriptionPlan['billingCycle']) => {
    if (isBn) {
      return c === 'monthly' ? 'মাসিক' : c === 'yearly' ? 'বার্ষিক' : 'এককালীন (আজীবন)';
    }
    return c === 'monthly' ? 'Monthly' : c === 'yearly' ? 'Yearly' : 'One-time Lifetime';
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.businessTitle}</h1>
            <p className="mt-1 text-sm text-slate-600">{dict.businessSubtitle}</p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setSubTab('plans_payment')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'plans_payment'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isBn ? 'প্যাকেজ ও পেমেন্ট' : 'Plans & Payment'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('school_settings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'school_settings'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isBn ? 'স্কুলের নাম ও ব্যাকআপ' : 'School Setup & Backup'}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('owner_admin')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'owner_admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isBn ? 'মেইন অ্যাডমিন (দাম ও অর্ডার)' : 'Main Admin (Pricing)'}
            </button>
          </div>
        </div>

        {/* Active License Status Line */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span>
            {isBn ? 'বর্তমান প্রতিষ্ঠান:' : 'Active Institution:'}{' '}
            <strong className="text-slate-900">
              {isBn ? db.institution.nameBn : db.institution.nameEn}
            </strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            {isBn ? 'প্যাকেজ:' : 'Plan:'}{' '}
            <strong className="text-slate-900">{db.institution.activePlanName || 'Trial'}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            {isBn ? 'লাইসেন্স অবস্থা:' : 'License Status:'}{' '}
            {db.institution.licenseStatus === 'active' ? (
              <span className="font-semibold text-emerald-700">
                {isBn ? '✓ সক্রিয় (Paid)' : '✓ Active (Paid)'}
              </span>
            ) : db.institution.licenseStatus === 'pending_verification' ? (
              <span className="font-semibold text-amber-700">
                {isBn ? 'পেমেন্ট যাচাইয়ের অপেক্ষায়' : 'Pending Verification'}
              </span>
            ) : (
              <span className="font-semibold text-slate-700">
                {isBn ? 'ডেমো / ট্রায়াল মোড' : 'Demo / Trial Mode'}
              </span>
            )}
          </span>
        </div>

        {savedMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">
            {errorMsg}
          </div>
        )}
      </section>

      {/* TAB 1: Pricing Plans & Client Payment Checkout */}
      {subTab === 'plans_payment' && (
        <div className="space-y-6">
          {/* Plan Cards Grid */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {db.platform.plans.map((plan) => {
              const isSelected = plan.id === activePlan?.id;
              return (
                <div
                  key={plan.id}
                  className={`rounded-xl border p-6 flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-emerald-700 bg-white ring-1 ring-emerald-700'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{cycleLabel(plan.billingCycle)}</span>
                      <span className="font-mono tabular-nums">
                        {isBn ? 'সর্বোচ্চ' : 'Up to'} {formatNumberBn(plan.maxStudents, lang)}{' '}
                        {isBn ? 'শিক্ষার্থী' : 'students'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">
                      {isBn ? plan.nameBn : plan.nameEn}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                        ৳{formatNumberBn(plan.priceBdt.toLocaleString('en-US'), lang)}
                      </span>
                      <span className="text-xs text-slate-500">/ {cycleLabel(plan.billingCycle)}</span>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs sm:text-sm text-slate-700">
                      {(isBn ? plan.featuresBn : plan.featuresEn).map((feat, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isSelected
                      ? isBn
                        ? '✓ নির্বাচিত প্যাকেজ'
                        : '✓ Selected Plan'
                      : isBn
                        ? 'এই প্যাকেজটি বেছে নিন'
                        : 'Select This Plan'}
                  </button>
                </div>
              );
            })}
          </section>

          {/* School Onboarding + Payment Form */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn
                    ? 'স্কুল/কলেজের নাম যুক্ত করুন ও পেমেন্ট সম্পন্ন করুন'
                    : 'Register Your School & Complete Payment'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isBn
                    ? 'প্রতিষ্ঠান ক্রেতা এখানে নিজের স্কুলের নাম দিয়ে বিকাশ, নগদ, রকেট বা ব্যাংকের মাধ্যমে পেমেন্ট জমা দেবেন।'
                    : 'Enter your institution name and pay via bKash, Nagad, Rocket, or Bank Transfer.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitOrder} className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'আপনার স্কুল/কলেজের নাম (বাংলা) *' : 'School Name (Bangla) *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerSchoolBn}
                      onChange={(e) => setBuyerSchoolBn(e.target.value)}
                      placeholder={isBn ? 'যেমন: উদয়ন মডেল হাই স্কুল' : 'e.g. Udayan Model High School'}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'স্কুল/কলেজের নাম (ইংরেজি)' : 'School Name (English)'}
                    </label>
                    <input
                      type="text"
                      value={buyerSchoolEn}
                      onChange={(e) => setBuyerSchoolEn(e.target.value)}
                      placeholder="Udayan Model High School"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'EIIN / প্রতিষ্ঠান কোড' : 'EIIN / Code'}
                    </label>
                    <input
                      type="text"
                      value={buyerEiin}
                      onChange={(e) => setBuyerEiin(e.target.value)}
                      placeholder="108520"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'যোগাযোগের মোবাইল *' : 'Contact Phone *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isBn ? 'ঠিকানা' : 'Address'}
                    </label>
                    <input
                      type="text"
                      value={buyerAddressBn}
                      onChange={(e) => setBuyerAddressBn(e.target.value)}
                      placeholder={isBn ? 'উপজেলা, জেলা' : 'City, District'}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Payment Method Buttons */}
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    {isBn ? 'পেমেন্ট মাধ্যম নির্বাচন করুন' : 'Select Payment Method'}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {enabledMethods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMethodId(m.id)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          selectedMethodId === m.id
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isBn ? m.labelBn : m.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Payment Instructions & TrxID Box */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
                {activePlan && activePaymentMethod && (
                  <>
                    <div className="flex items-center justify-between text-sm border-b border-slate-200 pb-3">
                      <span className="text-slate-600">{isBn ? activePlan.nameBn : activePlan.nameEn}</span>
                      <span className="text-lg font-bold font-mono tabular-nums text-emerald-800">
                        ৳{formatNumberBn(activePlan.priceBdt.toLocaleString('en-US'), lang)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-700 space-y-1">
                      <div>
                        <strong>{isBn ? activePaymentMethod.labelBn : activePaymentMethod.labelEn}</strong> (
                        {isBn ? activePaymentMethod.accountTypeBn : activePaymentMethod.accountTypeEn})
                      </div>
                      <div className="font-mono text-sm font-bold text-slate-900">
                        {activePaymentMethod.accountNumber}
                      </div>
                      <div className="text-slate-500">
                        {isBn
                          ? 'উপরের নম্বরে টাকা পাঠিয়ে নিচে প্রেরক নম্বর ও Transaction ID (TrxID) দিন।'
                          : 'Send the exact amount to the account above, then enter your sender number & TrxID below.'}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'যে নম্বর থেকে টাকা পাঠিয়েছেন *' : 'Sender Mobile / Account *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'ট্রানজেকশন আইডি (TrxID) *' : 'Transaction ID (TrxID) *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={trxId}
                        onChange={(e) => setTrxId(e.target.value)}
                        placeholder="BKS89X24LM"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      {submittingOrder
                        ? isBn
                          ? 'জমা হচ্ছে...'
                          : 'Submitting...'
                        : isBn
                          ? 'পেমেন্ট জমা দিয়ে স্কুল সেটআপ করুন'
                          : 'Submit Payment & Onboard School'}
                    </button>
                  </>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: School Branding, SMS Settings & Offline/Python Backup */}
      {subTab === 'school_settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
              <Building2 className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {isBn ? 'স্কুলের নাম, গ্রেডিং স্কেল ও SMS সেটিংস' : 'School Identity, Grading & SMS Settings'}
              </h2>
            </div>

            <form onSubmit={handleSaveInst} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'প্রতিষ্ঠানের নাম (বাংলা)' : 'Institution Name (Bangla)'}
                  </label>
                  <input
                    type="text"
                    value={inst.nameBn}
                    onChange={(e) => setInst({ ...inst, nameBn: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'প্রতিষ্ঠানের নাম (ইংরেজি)' : 'Institution Name (English)'}
                  </label>
                  <input
                    type="text"
                    value={inst.nameEn}
                    onChange={(e) => setInst({ ...inst, nameEn: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'EIIN / কোড' : 'EIIN / Code'}
                  </label>
                  <input
                    type="text"
                    value={inst.eiin}
                    onChange={(e) => setInst({ ...inst, eiin: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'শিক্ষাবর্ষ' : 'Session'}
                  </label>
                  <input
                    type="text"
                    value={inst.session}
                    onChange={(e) => setInst({ ...inst, session: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'গ্রেডিং স্কেল' : 'Grading System'}
                  </label>
                  <select
                    value={inst.gradingPreset}
                    onChange={(e) =>
                      setInst({ ...inst, gradingPreset: e.target.value as GradingPreset })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="bd_gpa_5">
                      {isBn ? 'স্কুল/কলেজ বোর্ড (GPA 5.00)' : 'Board Standard (GPA 5.00)'}
                    </option>
                    <option value="college_cgpa_4">
                      {isBn ? 'অনার্স / বিশ্ববিদ্যালয় (CGPA 4.00)' : 'University (CGPA 4.00)'}
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ঠিকানা (বাংলা)' : 'Address (Bangla)'}
                  </label>
                  <input
                    type="text"
                    value={inst.addressBn}
                    onChange={(e) => setInst({ ...inst, addressBn: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ঠিকানা (ইংরেজি)' : 'Address (English)'}
                  </label>
                  <input
                    type="text"
                    value={inst.addressEn}
                    onChange={(e) => setInst({ ...inst, addressEn: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inst.useOptionalSubjectBonus}
                    onChange={(e) =>
                      setInst({ ...inst, useOptionalSubjectBonus: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  {isBn ? '৪র্থ বিষয় বোনাস জিপিএ চালু রাখুন' : 'Apply 4th Subject Bonus'}
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inst.enforceComponentPass}
                    onChange={(e) =>
                      setInst({ ...inst, enforceComponentPass: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  {isBn ? 'লিখিত ও MCQ আলাদাভাবে পাস বাধ্যতামূলক' : 'Require Written & MCQ pass'}
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <MessageSquare className="w-4 h-4 text-emerald-700" />
                  <span>{isBn ? 'অটোমেটেড SMS বিজ্ঞপ্তি সেটিংস' : 'Automated SMS Notification Settings'}</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inst.smsSettings?.autoSendOnPublish ?? true}
                      onChange={(e) =>
                        setInst({
                          ...inst,
                          smsSettings: {
                            autoSendOnPublish: e.target.checked,
                            includeComparisonNote: inst.smsSettings?.includeComparisonNote ?? true,
                          },
                        })
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    {isBn ? 'রেজাল্ট প্রকাশে অটো-SMS চালু' : 'Auto-SMS on publish'}
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inst.smsSettings?.includeComparisonNote ?? true}
                      onChange={(e) =>
                        setInst({
                          ...inst,
                          smsSettings: {
                            autoSendOnPublish: inst.smsSettings?.autoSendOnPublish ?? true,
                            includeComparisonNote: e.target.checked,
                          },
                        })
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    {isBn ? 'SMS-এ তুলনামূলক অগ্রগতি যোগ করুন' : 'Include comparison delta'}
                  </label>
                </div>

                {smsGateway && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {isBn ? 'সার্ভার SMS গেটওয়ে:' : 'SMS Gateway:'}
                    </span>{' '}
                    {smsGateway.mode === 'placeholder'
                      ? isBn
                        ? 'প্লেসহোল্ডার মোড'
                        : 'Placeholder Mode'
                      : isBn
                        ? 'লাইভ গেটওয়ে'
                        : 'Live Gateway'}{' '}
                    · Sender ID: <span className="font-mono text-slate-800">{smsGateway.senderId}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 cursor-pointer"
              >
                {isBn ? 'প্রতিষ্ঠানের সেটিংস সংরক্ষণ করুন' : 'Save School Settings'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
                <Database className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn ? 'ডাটাবেস ব্যাকআপ ও পুনরুদ্ধার' : 'Database Backup & Restore'}
                </h2>
              </div>
              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isBn ? 'ডাটাবেস ব্যাকআপ ডাউনলোড (JSON)' : 'Download JSON Backup'}
                </button>
                <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {isBn ? 'ব্যাকআপ ফাইল পুনরুদ্ধার (JSON)' : 'Restore JSON Backup'}
                  <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                </label>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isBn ? 'ডিফল্ট ডেটাতে রিসেট করুন' : 'Reset to Default Data'}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                    >
                      {isBn ? 'নিশ্চিত রিসেট' : 'Confirm Reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                <Terminal className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  {isBn ? 'পাইথন (Python) অফলাইন/অনলাইন সার্ভার' : 'Python Offline & Online Server'}
                </h2>
              </div>
              <pre className="mt-3 rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono overflow-x-auto">
{`npm run build
pip install -r python_app/requirements.txt
python python_app/app.py`}
              </pre>
              <a
                href="/api/python-server"
                download="app.py"
                className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                {isBn ? 'Python সার্ভার (app.py) ডাউনলোড' : 'Download Python Server (app.py)'}
              </a>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Main Platform Admin (Owner) — Custom Prices, Payment Accounts, Order Approvals */}
      {subTab === 'owner_admin' && (
        <div className="space-y-6">
          {!mainAdminSession || mainAdminSession.role !== 'main_admin' || !mainAdminToken ? (
            <RoleAuthPanel
              lang={lang}
              allowedRoles={['main_admin']}
              teachers={db.teachers}
              defaultRole="main_admin"
              onAuthenticated={onMainAdminAuth}
            />
          ) : (
            <>
              {/* Owner Identity Strip */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-900">
                  <Crown className="w-5 h-5 text-emerald-700" />
                  <span>
                    {isBn
                      ? 'মেইন অ্যাডমিন কন্ট্রোল প্যানেল — মনমতো প্যাকেজের দাম, পেমেন্ট নম্বর ও স্কুল লাইসেন্স নিয়ন্ত্রণ করুন'
                      : 'Main Platform Admin Console — Set Custom Pricing, Payment Accounts & Approve School Licenses'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => saveOwnerPlatformConfig()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isBn ? 'সকল দাম ও সেটিংস সেভ করুন' : 'Save Pricing & Payment Config'}
                  </button>
                  <button
                    type="button"
                    onClick={onMainAdminLogout}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {isBn ? 'লগআউট' : 'Sign Out'}
                  </button>
                </div>
              </div>

              {/* 1. Custom Plan Price Editor */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {isBn ? 'প্যাকেজ ও মূল্য নির্ধারণ (মনমতো দাম বসান)' : 'Custom Plan & Price Editor'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBn
                        ? 'প্রতিটি প্যাকেজের দাম (৳), শিক্ষার্থী সীমা ও নাম নিজের মতো পরিবর্তন করে "সেভ" বাটনে ক্লিক করুন।'
                        : 'Edit any package price (BDT), student limit, and billing cycle, then click Save.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomPlan}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isBn ? 'নতুন প্যাকেজ যোগ' : 'Add Plan'}
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                  {draftPlans.map((plan, idx) => (
                    <div key={plan.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-slate-500">#{idx + 1}</span>
                        {draftPlans.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPlans(draftPlans.filter((p) => p.id !== plan.id))
                            }
                            className="text-red-600 hover:text-red-800 cursor-pointer"
                            aria-label="Remove plan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isBn ? 'প্যাকেজের নাম (বাংলা)' : 'Plan Name (Bn)'}
                        </label>
                        <input
                          type="text"
                          value={plan.nameBn}
                          onChange={(e) => {
                            const next = [...draftPlans];
                            next[idx] = { ...plan, nameBn: e.target.value };
                            setDraftPlans(next);
                          }}
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {isBn ? 'দাম (৳ টাকা)' : 'Price (BDT)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={plan.priceBdt}
                            onChange={(e) => {
                              const next = [...draftPlans];
                              next[idx] = { ...plan, priceBdt: Math.max(0, Number(e.target.value) || 0) };
                              setDraftPlans(next);
                            }}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums font-bold text-emerald-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {isBn ? 'সময়কাল' : 'Billing Cycle'}
                          </label>
                          <select
                            value={plan.billingCycle}
                            onChange={(e) => {
                              const next = [...draftPlans];
                              next[idx] = {
                                ...plan,
                                billingCycle: e.target.value as SubscriptionPlan['billingCycle'],
                              };
                              setDraftPlans(next);
                            }}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="monthly">{isBn ? 'মাসিক' : 'Monthly'}</option>
                            <option value="yearly">{isBn ? 'বার্ষিক' : 'Yearly'}</option>
                            <option value="lifetime">{isBn ? 'আজীবন' : 'Lifetime'}</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isBn ? 'সর্বোচ্চ শিক্ষার্থী সংখ্যা' : 'Max Students'}
                        </label>
                        <input
                          type="number"
                          min={10}
                          value={plan.maxStudents}
                          onChange={(e) => {
                            const next = [...draftPlans];
                            next[idx] = { ...plan, maxStudents: Math.max(10, Number(e.target.value) || 100) };
                            setDraftPlans(next);
                          }}
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 2. Payment Options & Accounts Manager */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {isBn ? 'পেমেন্ট অপশন ও অ্যাকাউন্ট নম্বর নিয়ন্ত্রণ' : 'Payment Options & Receiver Numbers'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBn
                        ? 'আপনার নিজস্ব বিকাশ, নগদ, রকেট ও ব্যাংক নম্বর দিন এবং কোন অপশনগুলো চালু থাকবে তা ঠিক করুন।'
                        : 'Set your own bKash, Nagad, Rocket, and Bank receiver numbers and toggle availability.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">{isBn ? 'সাপোর্ট ফোন:' : 'Support Phone:'}</span>
                    <input
                      type="text"
                      value={draftSupportPhone}
                      onChange={(e) => setDraftSupportPhone(e.target.value)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {draftMethods.map((m, idx) => (
                    <div key={m.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900">
                          {isBn ? m.labelBn : m.labelEn}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.enabled}
                            onChange={(e) => {
                              const next = [...draftMethods];
                              next[idx] = { ...m, enabled: e.target.checked };
                              setDraftMethods(next);
                            }}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          {isBn ? 'সক্রিয়' : 'Enabled'}
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {isBn ? 'অ্যাকাউন্ট / মোবাইল নম্বর' : 'Account / Wallet Number'}
                          </label>
                          <input
                            type="text"
                            value={m.accountNumber}
                            onChange={(e) => {
                              const next = [...draftMethods];
                              next[idx] = { ...m, accountNumber: e.target.value };
                              setDraftMethods(next);
                            }}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {isBn ? 'ধরন (মার্চেন্ট / পার্সোনাল)' : 'Account Type'}
                          </label>
                          <input
                            type="text"
                            value={m.accountTypeBn}
                            onChange={(e) => {
                              const next = [...draftMethods];
                              next[idx] = { ...m, accountTypeBn: e.target.value };
                              setDraftMethods(next);
                            }}
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 3. Client School Payment Orders & Approvals */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-slate-900 pb-4 border-b border-slate-200">
                  {isBn ? 'ক্লায়েন্ট স্কুলের অর্ডার ও পেমেন্ট অনুমোদন' : 'Client School Orders & Payment Approval'}
                </h2>

                {draftOrders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    {isBn ? 'এখনো কোনো পেমেন্ট অর্ডার আসেনি।' : 'No payment orders yet.'}
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                          <th className="py-2.5 px-3">{isBn ? 'প্রতিষ্ঠান' : 'School'}</th>
                          <th className="py-2.5 px-3">{isBn ? 'প্যাকেজ ও দাম' : 'Plan & Amount'}</th>
                          <th className="py-2.5 px-3">{isBn ? 'পেমেন্ট ও TrxID' : 'Method & TrxID'}</th>
                          <th className="py-2.5 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                          <th className="py-2.5 px-3 text-right">{isBn ? 'পদক্ষেপ' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {draftOrders.map((ord) => (
                          <tr key={ord.id}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">
                                {isBn ? ord.schoolNameBn : ord.schoolNameEn}
                              </div>
                              <div className="text-xs text-slate-500 font-mono">
                                EIIN: {ord.eiin} · {ord.contactPhone}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-900">{ord.planName}</div>
                              <div className="text-xs font-mono font-bold text-emerald-800">
                                ৳{formatNumberBn(ord.amountBdt.toLocaleString('en-US'), lang)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-xs">
                              <div className="uppercase font-semibold text-slate-800">
                                {ord.paymentMethod} · {ord.transactionId}
                              </div>
                              <div className="text-slate-500">{ord.senderNumber}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              {ord.status === 'approved' ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {isBn ? 'অনুমোদিত' : 'Approved'}
                                </span>
                              ) : ord.status === 'rejected' ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                                  <XCircle className="w-3.5 h-3.5" />
                                  {isBn ? 'বাতিল' : 'Rejected'}
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-amber-700">
                                  {isBn ? 'যাচাই বাকি' : 'Pending'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => handleOrderDecision(ord.id, 'approved')}
                                className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                {isBn ? 'অনুমোদন' : 'Approve'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOrderDecision(ord.id, 'rejected')}
                                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                {isBn ? 'বাতিল' : 'Reject'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 4. Normal Entry Code Gate Settings */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                  {isBn
                    ? 'ওয়েবসাইট প্রবেশ কোড (Normal Entry Code)'
                    : 'Normal Website Entry Access Code'}
                </h2>
                <p className="mt-2 text-xs text-slate-600">
                  {isBn
                    ? 'যে কেউ ওয়েবসাইটে ঢোকার আগে যে সাধারণ কোডটি চাইবে তা এখান থেকে পরিবর্তন বা চালু/বন্ধ করতে পারবেন।'
                    : 'Configure or toggle the shared normal access code required before entering the portal.'}
                </p>

                <form onSubmit={handleSaveGateSettings} className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                  <div className="flex items-center gap-2 pb-2">
                    <input
                      id="gate-enabled-toggle"
                      type="checkbox"
                      checked={gateEnabledDraft}
                      onChange={(e) => setGateEnabledDraft(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    <label htmlFor="gate-enabled-toggle" className="text-xs font-semibold text-slate-800 cursor-pointer">
                      {isBn ? 'প্রবেশ কোড গেট চালু রাখুন' : 'Require Entry Code'}
                    </label>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {isBn ? 'নতুন প্রবেশ কোড (ঐচ্ছিক)' : 'New Entry Code (Optional)'}
                    </label>
                    <input
                      type="text"
                      minLength={3}
                      value={gateNewCodeDraft}
                      onChange={(e) => setGateNewCodeDraft(e.target.value)}
                      placeholder={isBn ? 'পরিবর্তন করতে চাইলে লিখুন' : 'Leave blank to keep'}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {isBn ? 'ভিজিটর হিন্ট (ঐচ্ছিক)' : 'Visitor Hint'}
                    </label>
                    <input
                      type="text"
                      value={gateHintDraft}
                      onChange={(e) => setGateHintDraft(e.target.value)}
                      placeholder={isBn ? 'যেমন: অফিস থেকে কোড নিন' : 'Optional hint'}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    {isBn ? 'কোড সংরক্ষণ করুন' : 'Save Entry Code'}
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
};
