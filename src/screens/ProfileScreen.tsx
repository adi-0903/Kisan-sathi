import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Leaf, LogOut, Settings, FileText, Cloud, CloudOff, ChevronRight,
  CheckCircle2, Heart, Smartphone, Edit3, Save, X, RefreshCw, AlertCircle,
  Moon, Sun, ShieldCheck, Sprout, Milk, MapPin, Phone, Crown, Ruler,
  Tractor, Store, ReceiptText, Users, Calendar, ShoppingBag, Languages,
  Check, Truck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../lib/AuthContext';
import { useTheme } from '../lib/ThemeContext';
import { useSyncState } from '../lib/store';
import type { CropRecord, CattleRecord, TaskRecord } from '../lib/models';
import { useSubscription } from '../lib/subscription';
import { dbClient } from '../lib/dbClient';
import { PremiumModal } from '../components/PremiumModal';
import {
  Tilt3DCard,
  AnimatedCounter,
  AmbientParticles,
  PulseRadarDot,
  DepthProgressBar,
  StaggerReveal,
  StaggerTile,
} from '../components/Motion3D';
import { useNavigate } from 'react-router-dom';

export function ProfileScreen() {
  const { t } = useTranslation();
  const { user, logout, updateUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isExpired, daysLeft } = useSubscription();
  const navigate = useNavigate();

  const [crops] = useSyncState<CropRecord[]>('ks_crops', []);
  const [cattle] = useSyncState<CattleRecord[]>('ks_cattle', []);
  const [tasks] = useSyncState<TaskRecord[]>('ks_tasks', []);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showPremium, setShowPremium] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Live consumer data for Supporter Account Hub
  interface ConsumerOrderItem {
    quantity?: number | string;
    unit?: string;
  }
  interface ConsumerOrder {
    supplierId?: string;
    totalAmount?: number | string;
    items?: ConsumerOrderItem[];
    createdAt?: string | { toDate?: () => Date };
  }
  interface ConsumerSubscription {
    status?: string;
    interval?: string;
  }
  const [consumerOrders, setConsumerOrders] = useState<ConsumerOrder[]>([]);
  const [consumerSubs, setConsumerSubs] = useState<ConsumerSubscription[]>([]);

  useEffect(() => {
    if (!user || user.role !== 'consumer') return;
    const unsubOrders = dbClient.subscribe(
      'orders',
      [{ field: 'buyerId', op: '==', value: user.uid }],
      (items) => { setConsumerOrders(Array.isArray(items) ? (items as ConsumerOrder[]) : []); }
    );
    const unsubSubs = dbClient.subscribe(
      'subscriptions',
      [{ field: 'consumerId', op: '==', value: user.uid }],
      (items) => { setConsumerSubs(Array.isArray(items) ? (items as ConsumerSubscription[]) : []); }
    );
    return () => {
      unsubOrders();
      unsubSubs();
    };
  }, [user]);

  // Profile edit states
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editPincode, setEditPincode] = useState('');
  const [editLandSize, setEditLandSize] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setEditName(user.name || '');
      setEditPhone(user.phone || '');
      setEditVillage(user.village || '');
      setEditDistrict(user.district || '');
      setEditCity(user.city || '');
      setEditState(user.state || '');
      setEditPincode(user.pincode || '');
      setEditLandSize(user.landSize || '');
    }
  }, [user]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const resetEditsFromUser = () => {
    if (!user) return;
    setEditName(user.name || '');
    setEditPhone(user.phone || '');
    setEditVillage(user.village || '');
    setEditDistrict(user.district || '');
    setEditCity(user.city || '');
    setEditState(user.state || '');
    setEditPincode(user.pincode || '');
    setEditLandSize(user.landSize || '');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    if (!editName.trim()) {
      setProfileNotice({ text: 'Name cannot be empty.', isError: true });
      return;
    }
    if (editPincode && !/^\d{6}$/.test(editPincode.trim())) {
      setProfileNotice({ text: 'Please enter a valid 6-digit pincode.', isError: true });
      return;
    }
    setSaving(true);
    try {
      await updateUser({
        name: editName.trim(),
        phone: editPhone.trim(),
        village: editVillage.trim(),
        district: editDistrict.trim(),
        city: editCity.trim(),
        state: editState.trim(),
        pincode: editPincode.trim(),
        landSize: editLandSize,
      });
      setIsEditing(false);
      setProfileNotice({ text: 'Profile updated successfully!' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save profile changes.';
      setProfileNotice({ text: msg, isError: true });
    } finally {
      setSaving(false);
    }
  };

  const isConsumer = user?.role === 'consumer';
  const landValue = parseFloat(String(user?.landSize || '0')) || 0;
  const trialPercent = isExpired ? 100 : Math.max(8, Math.min(100, ((30 - daysLeft) / 30) * 100));
  const pendingTasksCount = (tasks || []).filter((task) => !task?.completed).length;

  // Live consumer KPI calculations (100% real DB data)
  const consumerOrderCount = consumerOrders.length;
  const consumerFarmsSupported = new Set(consumerOrders.map(o => o.supplierId).filter(Boolean)).size;
  const consumerTotalSpent = consumerOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  const activeConsumerSubs = consumerSubs.filter(s => s.status === 'Active');
  const hasYearlySub = activeConsumerSubs.some(s => s.interval === 'year');
  const hasMonthlySub = activeConsumerSubs.some(s => s.interval === 'month');
  const toKg = (qty: number, unit?: string) => {
    const u = (unit || '').toLowerCase();
    if (u === 'g' || u === 'gram' || u === 'grams' || u === 'ml') return qty / 1000;
    if (u === 'quintal' || u === 'quintals') return qty * 100;
    if (u === 'ton' || u === 'tons') return qty * 1000;
    return qty;
  };
  const monthStartMs = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const yearStartMs = new Date(new Date().getFullYear(), 0, 1).getTime();
  const calcOrdersKg = (list: ConsumerOrder[]) =>
    list.reduce(
      (s, o) =>
        s + (o.items || []).reduce((isum: number, item: ConsumerOrderItem) => isum + toKg(Number(item.quantity) || 0, item.unit), 0),
      0
    );
  const quotaPeriodOrders = consumerOrders.filter((o) => {
    const rawDate = typeof o.createdAt === 'object' && o.createdAt.toDate
      ? o.createdAt.toDate()
      : o.createdAt || 0;
    const ts = new Date(rawDate).getTime();
    return ts >= (hasYearlySub ? yearStartMs : monthStartMs);
  });
  const usedKg = calcOrdersKg(quotaPeriodOrders);
  const quotaKg = hasYearlySub ? 3000 : hasMonthlySub ? 1500 : 500;
  const quotaPercent = Math.min(100, Math.round((usedKg / quotaKg) * 100));
  const consumerPlanLabel = hasYearlySub
    ? 'Yearly Fresh Plan'
    : hasMonthlySub
      ? 'Monthly Fresh Plan'
      : !isExpired
        ? 'Free Trial'
        : 'Free Tier';

  const formattedLocation = [
    user?.village,
    user?.city,
    user?.district,
    user?.state,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-32">
      {/* Stitch Sticky Header (Shell Parity + Theme Toggle) */}
      <header className="sticky top-0 z-30 bg-[#F7FAF3]/92 dark:bg-[#101410]/92 backdrop-blur-xl border-b border-[#BFC9BD]/70 dark:border-[#404940] px-4 py-3 pt-safe flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl leading-tight text-[#181D18] dark:text-[#E0E4DC]">
            {t('profile')}
          </h1>
          <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">
            {isConsumer ? 'Supporter Account Hub' : 'Kisan Saathi Account Hub'}
          </p>
        </div>

        <motion.button
          type="button"
          whileHover={{ rotate: 16, scale: 1.06 }}
          whileTap={{ scale: 0.9 }}
          onClick={toggleTheme}
          aria-label="Toggle light or dark mode"
          className="w-11 h-11 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center shrink-0 shadow-xs"
        >
          {theme === 'dark' ? (
            <Sun size={19} className="text-[#FEB64D]" />
          ) : (
            <Moon size={19} className="text-[#005223]" />
          )}
        </motion.button>
      </header>

      <main className="flex flex-col gap-5">
        {/* Hero Identity Banner + Overlapping 2x2 Farm Stat Tiles */}
        <div className="flex flex-col">
          <section
            aria-label="Account identity banner"
            className="relative overflow-hidden ks-aurora-hero text-white px-4 pt-5 pb-14 flex flex-col gap-4"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-45" />
            <AmbientParticles count={10} />
            <div aria-hidden="true" className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/10 blur-xl ks-float-slow" />
            <div aria-hidden="true" className="pointer-events-none absolute bottom-2 -left-10 w-32 h-32 rounded-full bg-[#FEB64D]/22 blur-2xl" />

            {/* Top Role & Verification Row */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="bg-white text-[#005223] dark:bg-[#101410]/85 dark:text-[#8ED799] px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs">
                {isConsumer ? <ShoppingBag size={13} /> : <Tractor size={13} />}
                <span>{isConsumer ? 'Consumer Account' : 'Farmer Account'}</span>
              </span>
              <span className="bg-[#FEB64D] text-[#181D18] px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shadow-xs">
                {isConsumer ? <Heart size={12} className="fill-current" /> : <ShieldCheck size={13} />}
                <span>{isConsumer ? 'Farm Supporter' : 'Verified Farmer'}</span>
              </span>
            </div>

            {/* Avatar + Identity + Quick Edit */}
            <div className="relative z-10 flex items-center gap-4">
              <motion.div
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                className="relative shrink-0"
              >
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#F7FAF3] to-[#DCE8D8] text-[#005223] border-[3px] border-[#FEB64D] shadow-[0_12px_28px_-6px_rgba(0,0,0,0.45)] flex items-center justify-center font-display text-3xl uppercase">
                  {user?.name?.charAt(0) || 'K'}
                </div>
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full border-2 border-[#005223] flex items-center justify-center ${
                    isOnline ? 'bg-[#FEB64D] text-[#181D18]' : 'bg-[#ECEFE7] text-[#404940]'
                  }`}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              </motion.div>

              <div className="flex-1 min-w-0">
                <h2 className="font-display text-2xl leading-tight text-white truncate drop-shadow-xs">
                  {user?.name || (isConsumer ? 'Urban Consumer' : 'Farmer')}
                </h2>
                <p className="font-tabular text-xs font-medium text-[#E0E4DC]/95 flex items-center gap-1.5 mt-1">
                  <Phone size={12} className="text-[#9FE9A9] shrink-0" />
                  <span className="truncate">{user?.phone || 'No phone linked'}</span>
                </p>
                <p className="text-xs text-[#E0E4DC]/85 flex items-center gap-1.5 mt-0.5">
                  <MapPin size={12} className="text-[#FEB64D] shrink-0" />
                  <span className="truncate">
                    {formattedLocation || 'Add village & district'}
                    {user?.pincode ? ` - ${user.pincode}` : ''}
                  </span>
                </p>
              </div>
            </div>

            {/* Edit Profile Action Strip */}
            <div className="relative z-10 flex items-center justify-end">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  if (isEditing) {
                    resetEditsFromUser();
                    setIsEditing(false);
                  } else {
                    setIsEditing(true);
                  }
                }}
                className="min-h-[40px] px-4 rounded-full bg-white text-[#005223] font-bold text-xs inline-flex items-center gap-1.5 shadow-md hover:bg-[#F1F5ED] transition-colors"
              >
                {isEditing ? <X size={14} /> : <Edit3 size={14} />}
                <span>{isEditing ? 'Close Editor' : 'Edit Profile'}</span>
              </motion.button>
            </div>
          </section>

          {/* Overlapping 2x2 Farm Stat Tiles (Stitch ProfileHub layout + 3D tilt) */}
          <StaggerReveal
            delay={0.08}
            className="grid grid-cols-2 gap-3 px-4 -mt-9 relative z-20"
          >
            {isConsumer ? (
              <>
                <StaggerTile>
                  <Tilt3DCard maxTilt={9} onClick={() => { navigate('/?tab=orders'); }} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#236B38]/12 dark:bg-[#236B38]/60 text-[#005223] dark:text-[#9FE9A9] flex items-center justify-center shrink-0">
                      <ReceiptText size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Orders</span>
                      <span className="font-display text-base font-tabular text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        <AnimatedCounter value={consumerOrderCount} />
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>

                <StaggerTile>
                  <Tilt3DCard maxTilt={9} onClick={() => { navigate('/directory'); }} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#236B38]/12 dark:bg-[#236B38]/60 text-[#005223] dark:text-[#9FE9A9] flex items-center justify-center shrink-0">
                      <Tractor size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Farms</span>
                      <span className="font-display text-base font-tabular text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        <AnimatedCounter value={consumerFarmsSupported} /> <span className="text-xs font-sans font-semibold">Backed</span>
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>

                <StaggerTile>
                  <Tilt3DCard maxTilt={9} onClick={() => { navigate('/?tab=orders'); }} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
                      <ShoppingBag size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Total Spent</span>
                      <span className="font-display text-base font-tabular text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        ₹<AnimatedCounter value={consumerTotalSpent} />
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>

                <StaggerTile>
                  <Tilt3DCard maxTilt={9} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isOnline
                        ? 'bg-[#236B38]/12 dark:bg-[#236B38]/60 text-[#005223] dark:text-[#9FE9A9]'
                        : 'bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D]'
                    }`}>
                      {isOnline ? <Cloud size={19} /> : <CloudOff size={19} />}
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Sync Status</span>
                      <span className={`font-display text-base flex items-center gap-1.5 ${
                        isOnline ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#835400] dark:text-[#FEB64D]'
                      }`}>
                        <PulseRadarDot color={isOnline ? 'emerald' : 'gold'} />
                        <span>{isOnline ? 'Online' : 'Offline'}</span>
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>
              </>
            ) : (
              <>
                <StaggerTile>
                  <Tilt3DCard maxTilt={9} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#236B38]/12 dark:bg-[#236B38] text-[#005223] dark:text-[#9FE9A9] flex items-center justify-center shrink-0">
                      <Ruler size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Land Size</span>
                      <span className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        <AnimatedCounter value={landValue} decimals={landValue % 1 !== 0 ? 1 : 0} /> <span className="text-xs font-sans font-semibold">Ac</span>
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>

                <StaggerTile>
                  <Tilt3DCard maxTilt={9} onClick={() => { navigate('/crops'); }} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#236B38]/12 dark:bg-[#236B38] text-[#005223] dark:text-[#9FE9A9] flex items-center justify-center shrink-0">
                      <Sprout size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Active Crops</span>
                      <span className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        <AnimatedCounter value={crops.length} /> <span className="text-xs font-sans font-semibold">{crops.length === 1 ? 'Plot' : 'Plots'}</span>
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>

                <StaggerTile>
                  <Tilt3DCard maxTilt={9} onClick={() => { navigate('/dairy'); }} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
                      <Milk size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Herd / Dairy</span>
                      <span className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] truncate block">
                        <AnimatedCounter value={cattle.length} /> <span className="text-xs font-sans font-semibold">Cattle</span>
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>
              </>
            )}

            {!isConsumer && (
            <StaggerTile>
              <Tilt3DCard maxTilt={9} className="ks-depth-card rounded-2xl p-3.5 h-full flex items-center gap-3">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isOnline
                    ? 'bg-[#236B38]/12 dark:bg-[#236B38] text-[#005223] dark:text-[#9FE9A9]'
                    : 'bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D]'
                }`}>
                  {isOnline ? <Cloud size={19} /> : <CloudOff size={19} />}
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] block">Cloud Sync</span>
                  <span className={`font-display text-base flex items-center gap-1.5 ${
                    isOnline ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#835400] dark:text-[#FEB64D]'
                  }`}>
                    <PulseRadarDot color={isOnline ? 'emerald' : 'gold'} />
                    <span>{isOnline ? 'Online' : 'Offline'}</span>
                  </span>
                </div>
              </Tilt3DCard>
            </StaggerTile>
            )}
          </StaggerReveal>
        </div>

        <div className="px-4 space-y-5">
          {/* Status Notice Banner */}
          <AnimatePresence>
            {profileNotice && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8 }}
                role={profileNotice.isError ? 'alert' : 'status'}
                className={`flex items-center gap-2.5 text-xs font-semibold px-4 py-3 rounded-2xl border ${
                  profileNotice.isError
                    ? 'bg-red-50 text-[#BA1A1A] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50'
                    : 'bg-[#236B38]/10 text-[#005223] border-[#236B38]/25 dark:bg-[#8ED799]/10 dark:text-[#8ED799] dark:border-[#8ED799]/30'
                }`}
              >
                {profileNotice.isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                <span className="flex-1">{profileNotice.text}</span>
                <button type="button" aria-label="Dismiss notice" onClick={() => { setProfileNotice(null); }}>
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Inline Animated Edit Account Details Form */}
          <AnimatePresence initial={false}>
            {isEditing && (
              <motion.section
                key="edit-profile-form"
                initial={{ opacity: 0, height: 0, scale: 0.97 }}
                animate={{ opacity: 1, height: 'auto', scale: 1 }}
                exit={{ opacity: 0, height: 0, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                className="overflow-hidden"
              >
                <form
                  onSubmit={handleSaveProfile}
                  className="ks-depth-card rounded-3xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[#BFC9BD]/60 dark:border-[#404940] pb-3">
                    <span className="text-xs font-bold uppercase text-[#005223] dark:text-[#8ED799] tracking-wider flex items-center gap-1.5">
                      <Edit3 size={14} /> Edit Account Details
                    </span>
                    <button
                      type="button"
                      aria-label="Cancel editing"
                      onClick={() => { resetEditsFromUser(); setIsEditing(false); }}
                      className="w-9 h-9 rounded-full bg-[#F1F5ED] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">Full Name</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => { setEditName(e.target.value); }}
                        placeholder="Enter your name"
                        className="w-full min-h-[44px] text-sm bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">Phone Number</label>
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => { setEditPhone(e.target.value); }}
                        placeholder="Enter phone number"
                        className="w-full min-h-[44px] text-sm font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">Village / Town</label>
                      <input
                        type="text"
                        value={editVillage}
                        onChange={(e) => { setEditVillage(e.target.value); }}
                        placeholder="Village or Town"
                        className="w-full min-h-[44px] text-sm bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">City / Tehsil</label>
                      <input
                        type="text"
                        value={editCity}
                        onChange={(e) => { setEditCity(e.target.value); }}
                        placeholder="City or Tehsil"
                        className="w-full min-h-[44px] text-sm bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">District</label>
                      <input
                        type="text"
                        value={editDistrict}
                        onChange={(e) => { setEditDistrict(e.target.value); }}
                        placeholder="District"
                        className="w-full min-h-[44px] text-sm bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">State</label>
                      <input
                        type="text"
                        value={editState}
                        onChange={(e) => { setEditState(e.target.value); }}
                        placeholder="State"
                        className="w-full min-h-[44px] text-sm bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">{t('pin_code')}</label>
                      <input
                        type="text"
                        value={editPincode}
                        onChange={(e) => { setEditPincode(e.target.value); }}
                        placeholder="6 digit pincode"
                        className="w-full min-h-[44px] text-sm font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                      />
                    </div>
                    {!isConsumer && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider mb-1">Total Land Size (Acres)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={editLandSize}
                          onChange={(e) => { setEditLandSize(e.target.value); }}
                          placeholder="Enter acreage"
                          className="w-full min-h-[44px] text-sm font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => { resetEditsFromUser(); setIsEditing(false); }}
                      className="flex-1 min-h-[46px] bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] text-sm font-semibold rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-h-[46px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] disabled:opacity-50 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-sm ks-shimmer"
                    >
                      {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                      <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                </form>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Consumer Quick Shortcuts Strip (Stitch V2) */}
          {isConsumer && (
            <section aria-label="Quick shortcuts" className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] px-1">
                Quick Shortcuts
              </h3>
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  { label: 'Orders', icon: Truck, onClick: () => { navigate('/?tab=orders'); }, gold: false },
                  { label: 'Market', icon: Store, onClick: () => { navigate('/'); }, gold: true },
                  { label: 'Farmers', icon: Users, onClick: () => { navigate('/directory'); }, gold: false },
                  { label: 'Subs', icon: Calendar, onClick: () => { navigate('/subscriptions'); }, gold: false },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.label}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={item.onClick}
                      className="rounded-xl bg-[#FFFFFF] dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] p-2.5 min-h-[76px] flex flex-col items-center justify-center gap-1.5 text-center shadow-xs"
                    >
                      <span className={`w-9 h-9 rounded-full inline-flex items-center justify-center ${
                        item.gold
                          ? 'bg-[#FEB64D]/25 dark:bg-[#835400]/45 text-[#835400] dark:text-[#FEB64D]'
                          : 'bg-[#E4F0E2] dark:bg-[#236B38]/55 text-[#005223] dark:text-[#9FE9A9]'
                      }`}>
                        <Icon size={17} />
                      </span>
                      <span className="text-[11px] font-semibold text-[#181D18] dark:text-[#E0E4DC] leading-tight">
                        {item.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Plan Card — Consumer Fresh Plan vs Farmer Pro */}
          {isConsumer ? (
            <Tilt3DCard maxTilt={6} className="ks-depth-card rounded-2xl p-4 space-y-3.5 border-[#BFC9BD]/80 dark:border-[#404940]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-xl bg-[#FEB64D] text-[#181D18] flex items-center justify-center shrink-0 shadow-xs">
                    <Crown size={20} />
                  </span>
                  <div>
                    <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] leading-tight">
                      KisanSaathi Fresh Plan
                    </h3>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                      {hasYearlySub || hasMonthlySub
                        ? `${consumerPlanLabel} active`
                        : !isExpired
                          ? `${daysLeft} days left in free trial`
                          : 'Standard free tier'}
                    </p>
                  </div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                  hasYearlySub || hasMonthlySub || !isExpired
                    ? 'bg-[#E4F0E2] text-[#005223] dark:bg-[#236B38]/60 dark:text-[#9FE9A9]'
                    : 'bg-[#ECEFE7] text-[#404940] dark:bg-[#272B26] dark:text-[#BFC9BD]'
                }`}>
                  {consumerPlanLabel}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#404940] dark:text-[#BFC9BD]">
                    {hasYearlySub ? 'Yearly Order Quota' : 'Monthly Order Quota'}
                  </span>
                  <span className="font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">
                    {usedKg.toFixed(1)} / {quotaKg} kg
                  </span>
                </div>
                <DepthProgressBar percent={quotaPercent} variant="emerald" heightClass="h-2" />
              </div>

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD]">
                  5 qtl free • 15 qtl/mo • 30 qtl/yr
                </span>
                <button
                  type="button"
                  onClick={() => { navigate('/subscriptions'); }}
                  className="min-h-[38px] px-4 rounded-lg bg-[#FFFFFF] dark:bg-[#232B23] border border-[#BFC9BD] dark:border-[#404940] text-[#005223] dark:text-[#8ED799] text-xs font-bold shrink-0 active:scale-95 transition-transform"
                >
                  Manage Plan
                </button>
              </div>
            </Tilt3DCard>
          ) : (
          <Tilt3DCard maxTilt={6} className="ks-depth-card rounded-3xl p-4 space-y-3.5 border-[#C4841D]/30">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#C4841D] to-[#FEB64D] text-[#181D18] flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(196,132,29,0.5)]">
                  <Crown size={21} />
                </span>
                <div>
                  <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] leading-tight">
                    KisanSaathi Pro
                  </h3>
                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                    {isExpired ? 'Your free trial has ended' : `${daysLeft} days left in free trial`}
                  </p>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                isExpired
                  ? 'bg-red-100 text-[#BA1A1A] dark:bg-red-950/60 dark:text-red-300'
                  : 'bg-[#FEB64D]/25 text-[#835400] dark:bg-[#FEB64D]/15 dark:text-[#FEB64D]'
              }`}>
                {isExpired ? 'Expired' : 'Active Trial'}
              </span>
            </div>

            <DepthProgressBar percent={trialPercent} variant={isExpired ? 'gold' : 'emerald'} heightClass="h-2" />

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD]">
                AI scans, PDF reports &amp; voice GPT
              </span>
              <button
                type="button"
                onClick={() => { setShowPremium(true); }}
                className="min-h-[38px] px-4 rounded-full bg-gradient-to-r from-[#005223] to-[#236B38] dark:from-[#8ED799] dark:to-[#56B868] text-white dark:text-[#003916] text-xs font-bold shrink-0 ks-shimmer active:scale-95 transition-transform"
              >
                {isExpired ? 'Renew Pro' : 'Upgrade'}
              </button>
            </div>
          </Tilt3DCard>
          )}

          {/* Live Connection & Sync Status Card (Farmer only — Consumer has Sync KPI tile) */}
          {!isConsumer && (
          <section className="ks-depth-card rounded-2xl p-4 flex items-center gap-3.5">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isOnline
                ? 'bg-[#236B38]/12 dark:bg-[#236B38]/50 text-[#005223] dark:text-[#9FE9A9]'
                : 'bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D]'
            }`}>
              {isOnline ? <Cloud size={21} /> : <CloudOff size={21} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#181D18] dark:text-[#E0E4DC]">
                  {isOnline ? 'Connected to cloud' : 'Working offline'}
                </h3>
                <PulseRadarDot color={isOnline ? 'emerald' : 'gold'} />
              </div>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5 leading-snug">
                {isOnline
                  ? `All farm records synced${!isConsumer && pendingTasksCount > 0 ? ` • ${pendingTasksCount} pending tasks` : ''}.`
                  : 'Cached data stays viewable until you reconnect.'}
              </p>
            </div>
          </section>
          )}

          {/* Grouped Action Menu */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] px-1">
              Account &amp; Tools
            </h3>
            <div className="ks-depth-card rounded-2xl overflow-hidden divide-y divide-[#BFC9BD]/45 dark:divide-[#404940]">
              {!isConsumer && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => { navigate('/reports'); }}
                  className="w-full min-h-[62px] flex items-center justify-between px-4 text-left hover:bg-[#F1F5ED] dark:hover:bg-[#272B26] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#236B38]/12 dark:bg-[#236B38]/50 text-[#005223] dark:text-[#9FE9A9] flex items-center justify-center shrink-0">
                      <FileText size={19} />
                    </span>
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] block truncate">{t('farm_reports')}</span>
                      <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD] block truncate">Export yield &amp; KCC PDF logs</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]">PDF</span>
                    <ChevronRight size={17} className="text-[#404940] dark:text-[#BFC9BD]" />
                  </div>
                </motion.button>
              )}

              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => { navigate('/install-app'); }}
                className="w-full min-h-[62px] flex items-center justify-between px-4 text-left hover:bg-[#F1F5ED] dark:hover:bg-[#272B26] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#FEB64D]/25 dark:bg-[#835400]/50 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
                    <Smartphone size={19} />
                  </span>
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] block truncate">Save App to Phone</span>
                    <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD] block truncate">Fast home-screen offline access</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] tracking-wider ks-shimmer">
                    INSTALLABLE
                  </span>
                  <ChevronRight size={17} className="text-[#404940] dark:text-[#BFC9BD]" />
                </div>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => { navigate('/settings'); }}
                className="w-full min-h-[62px] flex items-center justify-between px-4 text-left hover:bg-[#F1F5ED] dark:hover:bg-[#272B26] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center shrink-0">
                    {isConsumer ? <Languages size={19} /> : <Settings size={19} />}
                  </span>
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] block truncate">
                      {isConsumer ? 'App Language & Settings' : t('settings')}
                    </span>
                    <span className="text-[11px] text-[#404940] dark:text-[#BFC9BD] block truncate">
                      {isConsumer ? 'English • हिन्दी • ਪੰਜਾਬੀ' : 'Language, theme & alerts'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={17} className="text-[#404940] dark:text-[#BFC9BD] shrink-0" />
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={logout}
                className="w-full min-h-[60px] flex items-center justify-between px-4 text-left hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#BA1A1A] dark:text-red-400 flex items-center justify-center shrink-0">
                    <LogOut size={19} />
                  </span>
                  <span className="text-sm font-bold text-[#BA1A1A] dark:text-red-400">{t('logout')}</span>
                </div>
                <ChevronRight size={17} className="text-[#BA1A1A] dark:text-red-400 shrink-0" />
              </motion.button>
            </div>
          </section>
        </div>
      </main>

      <PremiumModal isOpen={showPremium} onClose={() => { setShowPremium(false); }} />
    </div>
  );
}
