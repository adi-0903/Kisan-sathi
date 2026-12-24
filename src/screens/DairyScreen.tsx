import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Check, Droplet, Milk, Plus, Tag, Trash2, X } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import { useSyncState } from '../lib/store';
import { createSecureId } from '../lib/id';
import type { CattleRecord, MilkLog } from '../lib/models';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { AnimatedCounter } from '../components/Motion3D';

export function DairyScreen() {
  const { t } = useTranslation();

  const [cattle, setCattle] = useSyncState<CattleRecord[]>('ks_cattle', []);
  const [milkLogs, setMilkLogs] = useSyncState<MilkLog[]>('ks_milk_logs', []);

  const [showAdd, setShowAdd] = useState(false);
  const [editCattle, setEditCattle] = useState<CattleRecord | null>(null);
  const [tagId, setTagId] = useState('');
  const [breed, setBreed] = useState('');
  const [status, setStatus] = useState('Milking');

  const [isSponsored, setIsSponsored] = useState(false);
  const [sponsorshipPrice, setSponsorshipPrice] = useState('');

  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const today = getLocalISODate();
  const [logDateInput, setLogDateInput] = useState(today);
  const [logAmountInput, setLogAmountInput] = useState('');

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const openEditCattle = (c: CattleRecord) => {
    setEditCattle(c);
    setLogDateInput(today);
    const existing = milkLogs.find((l) => l.cattleId === c.id && l.date === today);
    setLogAmountInput(existing ? String(existing.amount) : '');
    setShowSavedFeedback(false);
    setFormError(null);
  };

  const handleAddCattle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTag = tagId.trim();
    if (!cleanedTag) return;
    if (cattle.some((c) => String(c.id).toLowerCase() === cleanedTag.toLowerCase())) {
      setFormError(`Tag #${cleanedTag} already exists in your herd.`);
      return;
    }
    setFormError(null);

    const newCow = {
      id: cleanedTag,
      breed: breed.trim() || 'Mixed',
      status,
      yield: status === 'Milking' ? '0.0L/day' : '-',
      isSponsored,
      sponsorshipPrice: isSponsored ? sponsorshipPrice || '10000' : null,
    };

    setCattle([newCow, ...cattle]);
    setShowAdd(false);
    setTagId('');
    setBreed('');
    setStatus('Milking');
    setIsSponsored(false);
    setSponsorshipPrice('');
  };

  const handleUpdateCattle = () => {
    if (!editCattle) return;

    const isMilking = editCattle.status === 'Milking';
    let targetYield = editCattle.yield;
    if (!isMilking) {
      targetYield = '-';
    } else if (editCattle.yield === '-') {
      const cowLogs = milkLogs.filter((l) => l.cattleId === editCattle.id);
      const avgYield = cowLogs.length
        ? (cowLogs.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) / cowLogs.length).toFixed(1)
        : '0.0';
      targetYield = `${avgYield}L/day`;
    }

    const updatedCattle = { ...editCattle, yield: targetYield };
    setCattle(cattle.map((c) => (c.id === editCattle.id ? updatedCattle : c)));
    setEditCattle(updatedCattle);

    setShowSavedFeedback(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => { setShowSavedFeedback(false); }, 1500);
  };

  const handleDeleteCattle = () => {
    if (!editCattle) return;
    if (
      window.confirm(
        'Are you sure you want to remove this cattle from your herd? This will also delete all of their milk logs.'
      )
    ) {
      setCattle(cattle.filter((c) => c.id !== editCattle.id));
      setMilkLogs(milkLogs.filter((l) => l.cattleId !== editCattle.id));
      setEditCattle(null);
    }
  };

  const addLogToCattle = () => {
    if (!editCattle || !logAmountInput) return;
    const amt = parseFloat(logAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Milk amount must be greater than 0.');
      return;
    }
    setFormError(null);

    const newLogs = [...milkLogs];
    const existingIndex = newLogs.findIndex(
      (l) => l.cattleId === editCattle.id && l.date === logDateInput
    );

    if (existingIndex >= 0) {
      newLogs[existingIndex] = { ...newLogs[existingIndex], amount: amt };
    } else {
      newLogs.push({
        id: createSecureId('milk'),
        cattleId: editCattle.id,
        date: logDateInput,
        amount: amt,
      });
    }

    setMilkLogs(newLogs);

    const cowLogs = newLogs.filter((l) => l.cattleId === editCattle.id);
    const avgYield = cowLogs.length
      ? (cowLogs.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) / cowLogs.length).toFixed(1)
      : '0.0';

    const updatedCattle = {
      ...editCattle,
      yield: editCattle.status === 'Milking' ? `${avgYield}L/day` : '-',
    };
    setEditCattle(updatedCattle);
    setCattle(cattle.map((c) => (c.id === editCattle.id ? updatedCattle : c)));
    setLogAmountInput('');
  };

  const deleteLog = (logId: string | number) => {
    if (!editCattle) return;
    const filteredLogs = milkLogs.filter((l) => l.id !== logId);
    setMilkLogs(filteredLogs);

    const cowLogs = filteredLogs.filter((l) => l.cattleId === editCattle.id);
    const avgYield = cowLogs.length
      ? (cowLogs.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0) / cowLogs.length).toFixed(1)
      : '0.0';

    const updatedCattle = {
      ...editCattle,
      yield: editCattle.status === 'Milking' ? `${avgYield}L/day` : '-',
    };
    setEditCattle(updatedCattle);
    setCattle(cattle.map((c) => (c.id === editCattle.id ? updatedCattle : c)));
  };

  const aggregateMilkData = useMemo(() => {
    const days = 7;
    const data = [];
    const existingCattleIds = new Set(cattle.map((c) => c.id));
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalISODate(d);
      const dayLogs = milkLogs.filter(
        (l) => l.date === dateStr && existingCattleIds.has(l.cattleId)
      );
      const total = dayLogs.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      data.push({
        fullDate: dateStr,
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        value: Number(total.toFixed(1)),
      });
    }
    return data;
  }, [milkLogs, cattle]);

  const todaysTotal = aggregateMilkData[aggregateMilkData.length - 1]?.value || 0;
  const milkingCount = cattle.filter((c) => c.status === 'Milking').length;
  const dryCount = cattle.filter((c) => c.status === 'Dry').length;
  const pregnantCount = cattle.filter((c) => c.status === 'Pregnant').length;
  const pendingTodayCount = cattle.filter(
    (c) =>
      c.status === 'Milking' &&
      !milkLogs.find((l) => l.cattleId === c.id && l.date === today && Number(l.amount) > 0)
  ).length;
  const hasAnyMilkLogs = aggregateMilkData.some((d) => d.value > 0);
  const weekTotal = aggregateMilkData.reduce((s, d) => s + d.value, 0);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-6">
      {/* Top Header — Stitch Obsidian / Sunlit */}
      <header className="px-4 pt-5 pb-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h1 className="font-display text-[28px] leading-tight text-[#181D18] dark:text-[#E0E4DC]">
            {t('dairy', 'Dairy')}
          </h1>
          <p className="text-xs font-medium text-[#404940] dark:text-[#BFC9BD] font-tabular truncate">
            {cattle.length} Cattle • {todaysTotal.toFixed(1)}L Today
          </p>
        </div>

        <button
          type="button"
          aria-label="Add cattle"
          onClick={() => {
            setFormError(null);
            setShowAdd(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#005223] hover:bg-[#003916] text-white dark:bg-[#8ED799] dark:text-[#003916] text-xs font-semibold transition-transform active:scale-95 shrink-0"
        >
          <Plus size={16} strokeWidth={2.3} />
          <span>Add</span>
        </button>
      </header>

      <main className="px-4 flex flex-col gap-5">
        {/* Herd Overview Hero Card (radial emerald canopy glow in dark mode, forest #005223 in light mode) */}
        <section aria-label="Herd Overview">
          <article className="ks-stitch-weather-card rounded-2xl p-4 bg-[#005223] text-white shadow-[0_14px_30px_-10px_rgba(0,82,35,0.4)] dark:text-[#E0E4DC] dark:border dark:border-[#8ED799]/25 dark:shadow-[0_16px_36px_-14px_rgba(0,0,0,0.65)] flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl p-3.5 bg-white/12 dark:bg-[#141814]/80 border border-white/15 dark:border-[#404940] flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[#D6F2DA] dark:text-[#BFC9BD]">
                  Total Herd
                </span>
                <span className="font-tabular text-2xl font-semibold text-white dark:text-[#E0E4DC]">
                  <AnimatedCounter value={cattle.length} />
                </span>
                <span className="text-[11px] font-tabular text-[#D6F2DA] dark:text-[#8ED799]">
                  {milkingCount} Milking • {dryCount} Dry
                </span>
              </div>

              <div className="rounded-xl p-3.5 bg-white/12 dark:bg-[#141814]/80 border border-white/15 dark:border-[#404940] flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[#D6F2DA] dark:text-[#BFC9BD]">
                  Today&apos;s Milk
                </span>
                <span className="font-tabular text-2xl font-semibold text-[#FEB64D] dark:text-[#8ED799]">
                  <AnimatedCounter value={todaysTotal} decimals={1} suffix="L" />
                </span>
                <span className="text-[11px] font-tabular text-[#FFE2B0] dark:text-[#FEB64D]">
                  {pregnantCount} Pregnant
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-white/18 dark:border-[#404940]/80 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#D6F2DA] dark:text-[#BFC9BD]">
                  7-Day Milk Yield
                </span>
                <span className="font-tabular font-semibold text-[#FEB64D] dark:text-[#8ED799]">
                  {weekTotal.toFixed(1)}L total
                </span>
              </div>

              {hasAnyMilkLogs ? (
                <div className="h-24 w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                    <AreaChart data={aggregateMilkData} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                      <defs>
                        <linearGradient id="milkSparkGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8ED799" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#8ED799" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="day"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#BFC9BD' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #404940',
                          backgroundColor: '#191D18',
                          color: '#E0E4DC',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#8ED799"
                        strokeWidth={2.4}
                        fillOpacity={1}
                        fill="url(#milkSparkGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-xs text-[#D6F2DA]/85 dark:text-[#BFC9BD] py-3 text-center">
                  Log daily milk production to see your live 7-day trend.
                </p>
              )}
            </div>
          </article>
        </section>

        {/* My Herd Cattle Cards */}
        <section aria-label="My Herd" className="flex flex-col gap-2.5 pb-4">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-display text-[17px] text-[#181D18] dark:text-[#E0E4DC]">My Herd</h2>
            {pendingTodayCount > 0 && (
              <span className="text-xs font-tabular text-[#835400] dark:text-[#FEB64D] font-medium">
                {pendingTodayCount} Pending Log
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {cattle.map((c) => {
              const loggedToday = Boolean(
                milkLogs.find((l) => l.cattleId === c.id && l.date === today && Number(l.amount) > 0)
              );
              const isMilking = c.status === 'Milking';
              const isPregnant = c.status === 'Pregnant';

              return (
                <article
                  key={c.id}
                  onClick={() => { openEditCattle(c); }}
                  className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_6px_18px_-10px_rgba(0,82,35,0.1)] dark:shadow-none flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-tabular text-[15px] font-semibold text-[#181D18] dark:text-[#E0E4DC]">
                        Tag #{c.id}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          isMilking
                            ? 'bg-[#DCEEDC]/80 text-[#005223] border-[#005223]/20 dark:bg-[#8ED799]/15 dark:text-[#8ED799] dark:border-[#8ED799]/35'
                            : isPregnant
                              ? 'bg-[#F8EAD2] text-[#835400] border-[#C4841D]/30 dark:bg-[#3A280A] dark:text-[#FEB64D] dark:border-[#FEB64D]/35'
                              : 'bg-[#ECEFE7] text-[#404940] border-[#BFC9BD]/70 dark:bg-[#232823] dark:text-[#BFC9BD] dark:border-[#404940]'
                        }`}
                      >
                        {c.status}
                      </span>
                      {c.isSponsored && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8EAD2] text-[#835400] border border-[#C4841D]/30 dark:bg-[#3A280A] dark:text-[#FEB64D] dark:border-[#FEB64D]/35">
                          Sponsored
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#404940] dark:text-[#BFC9BD]">
                      <span className="truncate">{c.breed}</span>
                      <span aria-hidden="true">•</span>
                      <span className="font-tabular font-semibold text-[#005223] dark:text-[#8ED799] whitespace-nowrap">
                        {c.yield}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={loggedToday ? `Milk logged today for Tag #${c.id}` : `Log milk for Tag #${c.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditCattle(c);
                    }}
                    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border transition-transform active:scale-95 ${
                      loggedToday
                        ? 'bg-[#DCEEDC] text-[#005223] border-[#005223]/25 dark:bg-[#16341E] dark:text-[#8ED799] dark:border-[#8ED799]/40'
                        : 'bg-[#F1F5ED] text-[#005223] border-[#BFC9BD] dark:bg-[#232823] dark:text-[#8ED799] dark:border-[#404940]'
                    }`}
                  >
                    {loggedToday ? (
                      <Check size={20} strokeWidth={2.2} />
                    ) : (
                      <Droplet size={19} strokeWidth={1.9} />
                    )}
                  </button>
                </article>
              );
            })}

            {cattle.length === 0 && (
              <div className="text-center py-10 px-6 bg-white dark:bg-[#191D18] rounded-xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
                <Milk className="mx-auto mb-2 text-[#005223] dark:text-[#8ED799]" size={26} />
                <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">
                  No cattle added yet
                </p>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">
                  Add your herd to track daily milk logs and yields.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Edit Cattle & Milk Log Bottom Sheet — Stitch Obsidian / Sunlit */}
      <AnimatePresence>
        {editCattle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setEditCattle(null); }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-[#191D18] border-t sm:border border-[#BFC9BD] dark:border-[#404940] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC] flex items-center gap-2">
                  <Milk className="text-[#005223] dark:text-[#8ED799]" size={20} />
                  <span>Cattle Details</span>
                </h2>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => { setEditCattle(null); }}
                  className="w-10 h-10 bg-[#F1F5ED] dark:bg-[#232823] rounded-full text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-5">
                {formError && (
                  <div role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </div>
                )}

                <div className="flex items-center gap-3 bg-[#F8EAD2]/55 dark:bg-[#3A280A]/50 border border-[#C4841D]/30 p-3.5 rounded-xl">
                  <span className="bg-[#FEB64D] text-[#3B2500] text-[11px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1 shrink-0">
                    <Tag size={12} /> TAG
                  </span>
                  <div className="min-w-0">
                    <div className="font-tabular text-lg font-semibold text-[#181D18] dark:text-[#E0E4DC]">
                      #{editCattle.id}
                    </div>
                    <div className="text-[11px] text-[#835400] dark:text-[#FEB64D]">
                      Registered Cattle Identifier
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                      Breed
                    </label>
                    <input
                      required
                      value={editCattle.breed}
                      onChange={(e) => { setEditCattle({ ...editCattle, breed: e.target.value }); }}
                      type="text"
                      placeholder="e.g. Murrah, HF, Sahiwal"
                      className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">
                      Status
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['Milking', 'Dry', 'Pregnant'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => { setEditCattle({ ...editCattle, status: st }); }}
                          className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                            editCattle.status === st
                              ? 'bg-[#005223] border-[#005223] text-white dark:bg-[#8ED799] dark:border-[#8ED799] dark:text-[#003916]'
                              : 'bg-[#F7FAF3] dark:bg-[#101410] border-[#BFC9BD] dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#FEB64D]/12 dark:bg-[#3A280A]/45 p-4 rounded-xl border border-[#C4841D]/30 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-[#835400] dark:text-[#FEB64D]">
                          Sponsor-a-Cow
                        </h4>
                        <p className="text-xs text-[#835400]/80 dark:text-[#FEB64D]/80">
                          Allow consumers to sponsor this cattle
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={editCattle.isSponsored || false}
                          onChange={(e) =>
                            { setEditCattle({ ...editCattle, isSponsored: e.target.checked }); }
                          }
                        />
                        <div className="w-11 h-6 bg-[#BFC9BD] dark:bg-[#404940] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C4841D]" />
                      </label>
                    </div>
                    {editCattle.isSponsored && (
                      <input
                        value={editCattle.sponsorshipPrice || ''}
                        onChange={(e) =>
                          { setEditCattle({ ...editCattle, sponsorshipPrice: e.target.value }); }
                        }
                        type="number"
                        placeholder="₹ per year (e.g. 10000)"
                        className="w-full min-h-[44px] font-tabular bg-white dark:bg-[#101410] border border-[#C4841D]/40 rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleUpdateCattle}
                  className={`w-full min-h-[48px] font-semibold rounded-full flex items-center justify-center gap-2 transition-colors ${
                    showSavedFeedback
                      ? 'bg-[#236B38] text-white'
                      : 'bg-[#005223] hover:bg-[#003916] text-white dark:bg-[#8ED799] dark:text-[#003916]'
                  }`}
                >
                  <Check size={18} />
                  <span>{showSavedFeedback ? 'Saved!' : 'Save Profile Changes'}</span>
                </button>

                {/* Daily Milk Log */}
                <div className="space-y-3 border-t border-[#BFC9BD]/70 dark:border-[#404940] pt-5">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#005223] dark:text-[#8ED799] flex items-center gap-1.5">
                      <Droplet size={13} /> Daily Milk Log
                    </h3>
                    <span className="text-[11px] font-tabular font-semibold px-2 py-0.5 rounded-full bg-[#F1F5ED] dark:bg-[#232823] text-[#181D18] dark:text-[#E0E4DC]">
                      Avg: {editCattle.yield}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={logDateInput}
                      onChange={(e) => {
                        setLogDateInput(e.target.value);
                        const existing = milkLogs.find(
                          (l) => l.cattleId === editCattle.id && l.date === e.target.value
                        );
                        setLogAmountInput(existing ? String(existing.amount) : '');
                      }}
                      className="flex-[1.2] min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-xs text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={logAmountInput}
                      onChange={(e) => { setLogAmountInput(e.target.value); }}
                      placeholder="Liters"
                      className="flex-1 min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-xs text-[#181D18] dark:text-[#E0E4DC]"
                    />
                    <button
                      type="button"
                      aria-label="Add milk log"
                      onClick={addLogToCattle}
                      className="min-h-[44px] px-4 rounded-xl bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] font-semibold flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Plus size={18} />
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                    {milkLogs
                      .filter((l) => l.cattleId === editCattle.id)
                      .sort(
                        (a, b) =>
                          parseLocalISODate(b.date).getTime() - parseLocalISODate(a.date).getTime()
                      )
                      .map((log) => (
                        <div
                          key={log.id}
                          className="flex justify-between items-center p-3 border border-[#BFC9BD]/70 dark:border-[#404940] bg-[#F7FAF3] dark:bg-[#101410] rounded-xl text-xs"
                        >
                          <span className="flex items-center gap-2 text-[#404940] dark:text-[#BFC9BD] font-medium">
                            <Calendar size={13} />
                            {parseLocalISODate(log.date).toLocaleDateString('en-IN', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="font-tabular font-semibold text-[#005223] dark:text-[#8ED799]">
                              {Number(log.amount).toFixed(1)} L
                            </span>
                            <button
                              type="button"
                              aria-label="Delete log"
                              onClick={() => { deleteLog(log.id); }}
                              className="p-1 text-[#404940] dark:text-[#BFC9BD] hover:text-red-500 rounded-lg"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDeleteCattle}
                  className="w-full flex items-center justify-center gap-2 text-red-600 dark:text-red-400 text-xs font-semibold py-3 border border-dashed border-red-300 dark:border-red-900/60 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 size={14} />
                  <span>Remove Cattle from Herd</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Add New Cattle Bottom Sheet — Stitch Obsidian / Sunlit */}
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setShowAdd(false); }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-[#191D18] border-t sm:border border-[#BFC9BD] dark:border-[#404940] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[88vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                  Add New Cattle
                </h2>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => { setShowAdd(false); }}
                  className="w-10 h-10 bg-[#F1F5ED] dark:bg-[#232823] rounded-full text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddCattle} className="space-y-4">
                {formError && (
                  <div role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Tag ID *
                  </label>
                  <input
                    required
                    value={tagId}
                    onChange={(e) => { setTagId(e.target.value); }}
                    type="text"
                    placeholder="e.g. 104"
                    className="w-full min-h-[46px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Breed
                  </label>
                  <input
                    value={breed}
                    onChange={(e) => { setBreed(e.target.value); }}
                    type="text"
                    placeholder="e.g. Murrah Buffalo, Sahiwal, HF"
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:border-[#005223] dark:focus:border-[#8ED799]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">
                    Status
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Milking', 'Dry', 'Pregnant'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => { setStatus(st); }}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                          status === st
                            ? 'bg-[#005223] border-[#005223] text-white dark:bg-[#8ED799] dark:border-[#8ED799] dark:text-[#003916]'
                            : 'bg-[#F7FAF3] dark:bg-[#101410] border-[#BFC9BD] dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-[#FEB64D]/12 dark:bg-[#3A280A]/45 p-4 rounded-xl border border-[#C4841D]/30 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-[#835400] dark:text-[#FEB64D]">
                        Sponsor-a-Cow
                      </h4>
                      <p className="text-xs text-[#835400]/80 dark:text-[#FEB64D]/80">
                        Allow consumers to sponsor this cattle
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={isSponsored}
                        onChange={(e) => { setIsSponsored(e.target.checked); }}
                      />
                      <div className="w-11 h-6 bg-[#BFC9BD] dark:bg-[#404940] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C4841D]" />
                    </label>
                  </div>

                  {isSponsored && (
                    <input
                      value={sponsorshipPrice}
                      onChange={(e) => { setSponsorshipPrice(e.target.value); }}
                      type="number"
                      placeholder="₹ per year (e.g. 10000)"
                      className="w-full min-h-[44px] font-tabular bg-white dark:bg-[#101410] border border-[#C4841D]/40 rounded-xl px-4 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none"
                    />
                  )}
                </div>

                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowAdd(false); }}
                    className="w-1/2 min-h-[48px] bg-[#F1F5ED] dark:bg-[#232823] text-[#181D18] dark:text-[#E0E4DC] font-semibold rounded-full"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 min-h-[48px] bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] font-semibold rounded-full active:scale-95 transition-transform"
                  >
                    Save Cattle
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
