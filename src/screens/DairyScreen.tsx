import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus, CheckCircle2, X, Droplet, Trash2, Calendar,
  Tag, Check, Milk
} from 'lucide-react';
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useSyncState } from '../lib/store';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { motion, AnimatePresence } from 'motion/react';
import { Tilt3DCard, AnimatedCounter, PulseRadarDot } from '../components/Motion3D';

export function DairyScreen() {
  const { t } = useTranslation();
  
  const [cattle, setCattle] = useSyncState<any[]>('ks_cattle', []);
  const [milkLogs, setMilkLogs] = useSyncState<any[]>('ks_milk_logs', []);

  const [showAdd, setShowAdd] = useState(false);
  const [editCattle, setEditCattle] = useState<any | null>(null);
  const [tagId, setTagId] = useState('');
  const [breed, setBreed] = useState('');
  const [status, setStatus] = useState('Milking');
  
  // Sponsorship fields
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

  const openEditCattle = (c: any) => {
    setEditCattle(c);
    setLogDateInput(today);
    const existing = milkLogs.find(l => l.cattleId === c.id && l.date === today);
    setLogAmountInput(existing ? String(existing.amount) : '');
    setShowSavedFeedback(false);
    setFormError(null);
  };

  const handleAddCattle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTag = tagId.trim();
    if (!cleanedTag) return;
    if (cattle.some(c => String(c.id).toLowerCase() === cleanedTag.toLowerCase())) {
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
      sponsorshipPrice: isSponsored ? (sponsorshipPrice || '10000') : null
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
    
    // Auto-update yield calculation if status changes
    const isMilking = editCattle.status === 'Milking';
    let targetYield = editCattle.yield;
    
    if (!isMilking) {
      targetYield = '-';
    } else if (editCattle.yield === '-') {
      // Recalculate average from logs
      const cowLogs = milkLogs.filter(l => l.cattleId === editCattle.id);
      const avgYield = cowLogs.length ? (cowLogs.reduce((acc, curr) => acc + curr.amount, 0) / cowLogs.length).toFixed(1) : '0.0';
      targetYield = `${avgYield}L/day`;
    }

    const updatedCattle = {
      ...editCattle,
      yield: targetYield
    };

    setCattle(cattle.map(c => c.id === editCattle.id ? updatedCattle : c));
    setEditCattle(updatedCattle);
    
    // Show visual confirmation
    setShowSavedFeedback(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => {
      setShowSavedFeedback(false);
    }, 1500);
  };

  const handleDeleteCattle = () => {
    if (!editCattle) return;
    if (window.confirm('Are you sure you want to remove this cattle from your herd? This will also delete all of their milk logs.')) {
      setCattle(cattle.filter(c => c.id !== editCattle.id));
      setMilkLogs(milkLogs.filter(l => l.cattleId !== editCattle.id));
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
    const existingIndex = newLogs.findIndex(l => l.cattleId === editCattle.id && l.date === logDateInput);

    if (existingIndex >= 0) {
      newLogs[existingIndex] = { ...newLogs[existingIndex], amount: amt };
    } else {
      newLogs.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        cattleId: editCattle.id,
        date: logDateInput,
        amount: amt
      });
    }
    
    setMilkLogs(newLogs);
    
    const cowLogs = newLogs.filter(l => l.cattleId === editCattle.id);
    const avgYield = cowLogs.length ? (cowLogs.reduce((acc, curr) => acc + curr.amount, 0) / cowLogs.length).toFixed(1) : '0.0';
    
    const updatedCattle = { ...editCattle, yield: editCattle.status === 'Milking' ? `${avgYield}L/day` : '-' };
    setEditCattle(updatedCattle);
    setCattle(cattle.map(c => c.id === editCattle.id ? updatedCattle : c));
    
    setLogAmountInput('');
  };

  const deleteLog = (logId: number) => {
    if (!editCattle) return;
    const filteredLogs = milkLogs.filter(l => l.id !== logId);
    setMilkLogs(filteredLogs);

    const cowLogs = filteredLogs.filter(l => l.cattleId === editCattle.id);
    const avgYield = cowLogs.length ? (cowLogs.reduce((acc, curr) => acc + curr.amount, 0) / cowLogs.length).toFixed(1) : '0.0';
    
    const updatedCattle = { ...editCattle, yield: editCattle.status === 'Milking' ? `${avgYield}L/day` : '-' };
    setEditCattle(updatedCattle);
    setCattle(cattle.map(c => c.id === editCattle.id ? updatedCattle : c));
  };

  const aggregateMilkData = useMemo(() => {
    const days = 7;
    const data = [];
    const existingCattleIds = new Set(cattle.map(c => c.id));
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalISODate(d);
      const dayLogs = milkLogs.filter(l => l.date === dateStr && existingCattleIds.has(l.cattleId));
      const total = dayLogs.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
      data.push({
        fullDate: dateStr,
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        value: total
      });
    }
    return data;
  }, [milkLogs, cattle]);

  const todaysTotal = aggregateMilkData[aggregateMilkData.length - 1]?.value || 0;
  const hasAnyMilkLogs = aggregateMilkData.some(d => d.value > 0);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <header className="sticky top-0 z-30 bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md border-b border-[#BFC9BD]/70 dark:border-[#404940] px-4 py-3.5 pt-safe flex justify-between items-center gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#005223] dark:text-[#8ED799]">
            {cattle.length} Cattle • <span className="font-tabular">{todaysTotal.toFixed(1)}L</span> Today
          </span>
          <h1 className="font-display text-2xl leading-tight text-[#181D18] dark:text-[#E0E4DC]">{t('dairy')}</h1>
        </div>
        <button
          type="button"
          aria-label="Add cattle"
          onClick={() => setShowAdd(true)}
          className="min-h-[44px] px-4 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-full shadow-xs inline-flex items-center gap-1.5 text-xs font-bold active:scale-95 transition-all"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>Add</span>
        </button>
      </header>

      <div className="p-4 space-y-5">
      {/* 3D Tilt Milk Log Summary Card */}
      <Tilt3DCard maxTilt={5} className="ks-depth-card rounded-3xl p-5">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] uppercase tracking-wider">Herd Overview</h2>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]">
            <PulseRadarDot color="emerald" /> Live 7-Day Yield
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-[#F1F5ED] dark:bg-[#272B26] rounded-2xl p-3.5 shadow-inner">
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#404940] dark:text-[#BFC9BD]">Total Herd</div>
            <div className="font-display text-3xl text-[#181D18] dark:text-[#E0E4DC] mt-0.5">
              <AnimatedCounter value={cattle.length} />
            </div>
            <div className="text-[11px] text-[#404940] dark:text-[#BFC9BD] mt-1">
              {cattle.filter(c => c.status === 'Milking').length} Milking • {cattle.filter(c => c.status === 'Dry').length} Dry
            </div>
          </div>
          <div className="ks-aurora-hero text-white rounded-2xl p-3.5 shadow-md">
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#9FE9A9]">Today's Milk</div>
            <div className="font-display text-3xl mt-0.5">
              <AnimatedCounter value={todaysTotal} decimals={1} suffix="L" />
            </div>
            <div className="text-[11px] text-[#E0E4DC]/85 mt-1">
              {cattle.filter(c => c.status === 'Pregnant').length} Pregnant
            </div>
          </div>
        </div>

        {hasAnyMilkLogs && (
          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
              <AreaChart data={aggregateMilkData} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorMilk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#005223" stopOpacity={0.28}/>
                    <stop offset="95%" stopColor="#005223" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#6B7280' }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #BFC9BD', backgroundColor: 'var(--color-surface-card)', color: 'var(--color-text)', fontSize: '12px' }}/>
                <Area type="monotone" dataKey="value" stroke="#005223" strokeWidth={2.5} fillOpacity={1} fill="url(#colorMilk)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Tilt3DCard>

      {/* Cattle List */}
      <section>
        <h3 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase mb-3 px-1">My Herd</h3>
        <div className="space-y-2.5">
          {cattle.map(c => {
            const loggedToday = Boolean(milkLogs.find(l => l.cattleId === c.id && l.date === today && l.amount > 0));
            return (
              <div
                key={c.id}
                onClick={() => openEditCattle(c)}
                className="bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] flex justify-between items-center gap-3 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <div className="min-w-0">
                  <div className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] font-tabular leading-snug">Tag #{c.id}</div>
                  <div className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">{c.breed}</div>
                  {c.isSponsored && (
                    <div className="mt-1.5 inline-flex items-center gap-1 bg-[#FEB64D]/20 text-[#835400] dark:text-[#FEB64D] text-[10px] font-bold px-2 py-0.5 rounded-full">
                      Sponsored
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className={`text-[10px] font-bold px-2.5 py-0.5 inline-block rounded-full mb-1 ${
                      c.status === 'Milking'
                        ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                        : 'bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]'
                    }`}>
                      {c.status}
                    </div>
                    <div className="text-xs font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">{c.yield}</div>
                  </div>
                  {c.status === 'Milking' && (
                    <button
                      type="button"
                      aria-label={loggedToday ? 'Milk logged today' : 'Log milk'}
                      onClick={(e) => { e.stopPropagation(); openEditCattle(c); }}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                        loggedToday
                          ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                          : 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-sky-300'
                      }`}
                    >
                      {loggedToday ? <CheckCircle2 size={18} /> : <Droplet size={18} />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {cattle.length === 0 && (
            <div className="text-center py-10 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <Milk className="mx-auto mb-2 text-[#404940] dark:text-[#BFC9BD]" size={28} />
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No cattle added yet</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Add your herd to track daily milk logs and yields.</p>
            </div>
          )}
        </div>
      </section>
      </div>

      <AnimatePresence>
        {editCattle && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-fade-in"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl h-[90vh] sm:h-auto overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center space-x-2">
                  <Milk className="text-primary" size={22} />
                  <span>Cattle Details</span>
                </h2>
                <button onClick={() => setEditCattle(null)} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300 hover:bg-gray-200 transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              <div className="space-y-6">
                {/* Profile Section */}
                <div className="space-y-4">
                  <h3 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">Profile Details</h3>
                  
                  {/* Thematic Ear Tag Display */}
                  <div className="flex items-center space-x-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 p-4 rounded-xl">
                    <div className="bg-amber-400 text-amber-950 text-xs font-bold px-2.5 py-1 rounded-lg flex items-center shadow-xs select-none">
                      <Tag size={13} className="mr-1" /> EAR TAG
                    </div>
                    <div>
                      <div className="text-lg font-black text-gray-800 dark:text-gray-100">#{editCattle.id}</div>
                      <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium tracking-wide">Registered Cattle Identifier</div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Breed (नस्ल)</label>
                      <input required value={editCattle.breed} onChange={e => setEditCattle({ ...editCattle, breed: e.target.value })} type="text" className="w-full bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white text-sm" placeholder="e.g. HF, Murrah, Jersey" />
                    </div>
                    
                    {/* Segmented Button Selection for Status */}
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-2">Status (स्थिति)</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['Milking', 'Dry', 'Pregnant'].map(st => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setEditCattle({ ...editCattle, status: st })}
                            className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                              editCattle.status === st
                                ? 'bg-primary border-primary text-white shadow-xs'
                                : 'bg-gray-50 dark:bg-gray-700/40 border-gray-100 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                    
                    <div className="bg-amber-50 dark:bg-amber-900/10 p-4 rounded-xl border border-amber-200/50 dark:border-amber-700/30 space-y-3 mt-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-black text-amber-900 dark:text-amber-400">Sponsor-a-Cow</h4>
                          <p className="text-[10px] text-amber-700 dark:text-amber-500 mt-0.5">Allow consumers to sponsor this cattle</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input type="checkbox" className="sr-only peer" checked={editCattle.isSponsored || false} onChange={e => setEditCattle({ ...editCattle, isSponsored: e.target.checked })} />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-amber-300 dark:peer-focus:ring-amber-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-amber-500"></div>
                        </label>
                      </div>
                      
                      {editCattle.isSponsored && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                          <label className="block text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">Sponsorship Price (₹ per year)</label>
                          <input value={editCattle.sponsorshipPrice || ''} onChange={e => setEditCattle({ ...editCattle, sponsorshipPrice: e.target.value })} type="number" placeholder="e.g. 10000" className="w-full bg-white dark:bg-gray-700 border border-amber-200 dark:border-amber-600/50 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-amber-500/50 focus:outline-none dark:text-white text-sm" />
                        </motion.div>
                      )}
                    </div>
                  </div>

                  <button 
                    onClick={handleUpdateCattle} 
                    className={`w-full font-bold py-3.5 rounded-xl transition-all duration-200 active:scale-95 flex items-center justify-center space-x-2 ${
                      showSavedFeedback 
                        ? 'bg-green-600 text-white' 
                        : 'bg-primary text-white hover:bg-primary-dark shadow-xs'
                    }`}
                  >
                    {showSavedFeedback ? (
                      <>
                        <Check size={18} />
                        <span>Saved Successfully!</span>
                      </>
                    ) : (
                      <>
                        <Check size={18} />
                        <span>Save Profile Changes</span>
                      </>
                    )}
                  </button>
                </div>
                
                {/* Daily Milk Logs Section */}
                <div className="space-y-4 border-t border-gray-100 dark:border-gray-700/80 pt-5">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center">
                      <Droplet size={13} className="mr-1" /> Daily Milk Log (दूध का रिकॉर्ड)
                    </h3>
                    <div className="text-[10px] text-gray-500 dark:text-gray-300 font-bold bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">Avg: {editCattle.yield}</div>
                  </div>
                  
                  <div className="flex space-x-2">
                    <input type="date" value={logDateInput} onChange={e => {
                        setLogDateInput(e.target.value);
                        const existing = milkLogs.find(l => l.cattleId === editCattle.id && l.date === e.target.value);
                        setLogAmountInput(existing ? existing.amount.toString() : '');
                    }} className="flex-[1.2] bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2.5 text-xs focus:ring-2 focus:ring-blue-500/50 focus:outline-none dark:text-white [&::-webkit-calendar-picker-indicator]:dark:invert" />
                    <input type="number" step="0.1" value={logAmountInput} onChange={e => setLogAmountInput(e.target.value)} placeholder="0.0 Liters" className="flex-1 bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2.5 text-xs focus:ring-2 focus:ring-blue-500/50 focus:outline-none dark:text-white" />
                    <button onClick={addLogToCattle} className="bg-blue-600 hover:bg-blue-700 px-4 py-2.5 rounded-xl text-white font-bold transition-all shadow-xs active:scale-95 flex items-center justify-center">
                      <Plus size={18} />
                    </button>
                  </div>
                  
                  {/* Highly polished List of logs with Delete Option */}
                <div className="mt-3 space-y-2 max-h-[220px] overflow-y-auto pr-2">
                     {milkLogs.filter(l => l.cattleId === editCattle.id).sort((a,b)=> parseLocalISODate(b.date).getTime() - parseLocalISODate(a.date).getTime()).map(log => (
                       <div key={log.id} className="flex justify-between items-center p-3 border border-gray-100 dark:border-gray-700/50 bg-gray-50 dark:bg-gray-800/40 rounded-xl text-xs hover:border-gray-200 dark:hover:border-gray-600 transition-colors">
                         <div className="flex items-center space-x-2">
                           <Calendar size={13} className="text-gray-400" />
                           <span className="font-semibold text-gray-700 dark:text-gray-300">{parseLocalISODate(log.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                         </div>
                         <div className="flex items-center space-x-3">
                           <span className="font-bold text-blue-600 dark:text-blue-400">{log.amount.toFixed(1)} L</span>
                           <button 
                             onClick={() => deleteLog(log.id)} 
                             className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all"
                             title="Delete Log Entry"
                           >
                             <Trash2 size={13} />
                           </button>
                         </div>
                       </div>
                     ))}
                     {milkLogs.filter(l => l.cattleId === editCattle.id).length === 0 && (
                       <div className="text-center py-6 bg-gray-50/50 dark:bg-gray-800/20 border border-dashed border-gray-100 dark:border-gray-700/50 rounded-xl">
                         <Droplet className="mx-auto text-gray-300 dark:text-gray-600 mb-1" size={24} />
                         <div className="text-xs font-semibold text-gray-400">No milk logs recorded.</div>
                         <p className="text-[10px] text-gray-400 mt-0.5">Use the inputs above to log milk production.</p>
                       </div>
                     )}
                  </div>
                </div>

                {/* Danger Section */}
                <div className="border-t border-gray-100 dark:border-gray-700/50 pt-5 mt-4">
                  <button onClick={handleDeleteCattle} className="w-full flex items-center justify-center space-x-2 text-red-500 dark:text-red-400 text-sm font-bold p-3 hover:bg-red-50/80 dark:hover:bg-red-950/10 border border-dashed border-red-100 dark:border-red-950/30 rounded-xl transition-all">
                    <Trash2 size={14} />
                    <span>Remove Cattle from Herd</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {showAdd && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          >
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-gray-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl h-[85vh] sm:h-auto overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center space-x-2">
                  <Plus className="text-primary" size={22} />
                  <span>Add New Cattle</span>
                </h2>
                <button onClick={() => setShowAdd(false)} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300 hover:bg-gray-200 transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              <form onSubmit={handleAddCattle} className="space-y-5">
                {formError && (
                  <div role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl px-3 py-2">
                    {formError}
                  </div>
                )}
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Tag ID * (टैग आईडी)</label>
                  <input required value={tagId} onChange={e => setTagId(e.target.value)} type="text" placeholder="e.g. 103" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Breed (नस्ल)</label>
                  <input value={breed} onChange={e => setBreed(e.target.value)} type="text" placeholder="e.g. HF, Murrah, Jersey" className="w-full bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/50 focus:outline-none dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Status (स्थिति)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Milking', 'Dry', 'Pregnant'].map(st => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`py-3 px-2 rounded-xl text-xs font-bold border transition-all ${
                          status === st
                            ? 'bg-primary border-primary text-white shadow-xs'
                            : 'bg-gray-50 dark:bg-gray-700/40 border-gray-100 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="bg-amber-50 dark:bg-amber-900/10 p-4 rounded-xl border border-amber-200/50 dark:border-amber-700/30 space-y-3 mt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-black text-amber-900 dark:text-amber-400">Sponsor-a-Cow</h4>
                      <p className="text-[10px] text-amber-700 dark:text-amber-500 mt-0.5">Allow consumers to sponsor this cattle</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" checked={isSponsored} onChange={e => setIsSponsored(e.target.checked)} />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-amber-300 dark:peer-focus:ring-amber-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-amber-500"></div>
                    </label>
                  </div>
                  
                  {isSponsored && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                      <label className="block text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">Sponsorship Price (₹ per year)</label>
                      <input value={sponsorshipPrice} onChange={e => setSponsorshipPrice(e.target.value)} type="number" placeholder="e.g. 10000" className="w-full bg-white dark:bg-gray-700 border border-amber-200 dark:border-amber-600/50 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-amber-500/50 focus:outline-none dark:text-white text-sm" />
                    </motion.div>
                  )}
                </div>

                <div className="pt-4 flex space-x-3">
                  <button type="button" onClick={() => setShowAdd(false)} className="w-1/2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold py-4 rounded-xl transition hover:bg-gray-200">
                    Cancel
                  </button>
                  <button type="submit" className="w-1/2 bg-primary text-white font-bold py-4 rounded-xl shadow-md active:scale-95 transition-transform">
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
