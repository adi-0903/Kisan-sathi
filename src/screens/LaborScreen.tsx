import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '../components/ScreenHeader';
import { Users, UserPlus, CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useSyncState } from '../lib/store';
import { createSecureId } from '../lib/id';
import { getLocalISODate } from '../lib/date';

type Worker = {
  id: string;
  name: string;
  role: string;
  dailyWage: number;
  phone: string;
};

type Attendance = {
  id: string;
  workerId: string;
  date: string;
  status: 'Present' | 'Half-day' | 'Absent';
  paid: boolean;
};

export function LaborScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [workers, setWorkers] = useSyncState<Worker[]>('ks_labor_workers', []);
  const [attendance, setAttendance] = useSyncState<Attendance[]>('ks_labor_attendance', []);

  const [activeTab, setActiveTab] = useState<'workers' | 'attendance' | 'payouts'>('attendance');
  const [showAddWorker, setShowAddWorker] = useState(false);
  const [payoutNotice, setPayoutNotice] = useState<string | null>(null);

  // Add Worker Form State
  const [newWorker, setNewWorker] = useState({ name: '', role: '', dailyWage: '', phone: '' });

  const handleAddWorker = (e: React.FormEvent) => {
    e.preventDefault();
    const wage = parseFloat(newWorker.dailyWage);
    if (!newWorker.name.trim() || !Number.isFinite(wage) || wage <= 0) return;

    setWorkers([...workers, {
      id: createSecureId('wrk'),
      name: newWorker.name.trim(),
      role: newWorker.role.trim(),
      dailyWage: wage,
      phone: newWorker.phone.trim()
    }]);
    setNewWorker({ name: '', role: '', dailyWage: '', phone: '' });
    setShowAddWorker(false);
  };

  const today = getLocalISODate();

  const markAttendance = (workerId: string, status: 'Present' | 'Half-day' | 'Absent') => {
    const existingIndex = attendance.findIndex(a => a.workerId === workerId && a.date === today);
    if (existingIndex >= 0) {
      const updated = attendance.map((a, idx) =>
        idx === existingIndex ? { ...a, status } : a
      );
      setAttendance(updated);
    } else {
      setAttendance([...attendance, {
        id: createSecureId('att'),
        workerId,
        date: today,
        status,
        paid: false
      }]);
    }
  };

  const getAttendanceStatus = (workerId: string) => {
    return attendance.find(a => a.workerId === workerId && a.date === today)?.status;
  };

  const calculateUnpaid = (workerId: string) => {
    const records = attendance.filter(a => a.workerId === workerId && !a.paid && a.status !== 'Absent');
    const worker = workers.find(w => w.id === workerId);
    if (!worker) return 0;

    let total = 0;
    records.forEach(r => {
      if (r.status === 'Present') total += worker.dailyWage;
      if (r.status === 'Half-day') total += worker.dailyWage / 2;
    });
    return total;
  };

  const processPayout = (workerId: string) => {
    const worker = workers.find(w => w.id === workerId);
    setAttendance(attendance.map(a =>
      a.workerId === workerId ? { ...a, paid: true } : a
    ));
    setPayoutNotice(`Marked ${worker?.name || 'worker'}'s wages as paid.`);
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md sticky top-0 z-30 border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('labor_title')}
          subtitle="Attendance, roster & payouts"
          onBack={() => { navigate(-1); }}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
        />
        <div className="px-4 pb-3">
          <div role="tablist" aria-label="Labor management sections" className="grid grid-cols-3 gap-1 bg-[#ECEFE7] dark:bg-[#272B26] p-1 rounded-2xl">
            {(['attendance', 'workers', 'payouts'] as const).map(tab => (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                key={tab}
                onClick={() => { setActiveTab(tab); setPayoutNotice(null); }}
                className={`min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                    : 'text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="p-4 space-y-4">
        <AnimatePresence mode="wait">

          {/* TODAY'S ATTENDANCE TAB */}
          {activeTab === 'attendance' && (
            <motion.div
              key="attendance"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center bg-gradient-to-r from-[#005223] to-[#236B38] text-white p-4 rounded-2xl">
                <div>
                  <h3 className="font-display text-lg leading-tight">Today's Attendance</h3>
                  <p className="text-xs text-[#9FE9A9] font-tabular mt-0.5">{new Date().toLocaleDateString('en-IN')}</p>
                </div>
                <div className="bg-white/15 px-3 py-1.5 rounded-xl font-bold font-tabular text-xs">
                  {attendance.filter(a => a.date === today && a.status === 'Present').length} / {workers.length} Present
                </div>
              </div>

              {workers.length === 0 ? (
                <div className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940] p-10 text-center">
                  <Users size={36} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2.5" aria-hidden="true" />
                  <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No workers added yet</p>
                  <button type="button" onClick={() => { setActiveTab('workers'); }} className="mt-3 min-h-[40px] px-4 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold">
                    Add Workers
                  </button>
                </div>
              ) : workers.map(worker => {
                const status = getAttendanceStatus(worker.id);
                return (
                  <div key={worker.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
                    <div className="flex justify-between items-start mb-3.5">
                      <div>
                        <h4 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">{worker.name}</h4>
                        <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">{worker.role}</p>
                      </div>
                      <div className="text-right text-xs font-tabular">
                        <span className="font-bold text-sm text-[#181D18] dark:text-[#E0E4DC]">₹{worker.dailyWage}</span>
                        <span className="text-[#404940] dark:text-[#BFC9BD]">/day</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 rounded-xl overflow-hidden border border-[#BFC9BD]/80 dark:border-[#404940]">
                      <button
                        type="button"
                        onClick={() => { markAttendance(worker.id, 'Present'); }}
                        className={`min-h-[40px] text-xs font-bold transition-colors ${status === 'Present' ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]' : 'bg-[#F7FAF3] dark:bg-[#181D18] text-[#404940] dark:text-[#BFC9BD]'}`}
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => { markAttendance(worker.id, 'Half-day'); }}
                        className={`min-h-[40px] text-xs font-bold transition-colors border-x border-[#BFC9BD]/80 dark:border-[#404940] ${status === 'Half-day' ? 'bg-[#C4841D] text-white' : 'bg-[#F7FAF3] dark:bg-[#181D18] text-[#404940] dark:text-[#BFC9BD]'}`}
                      >
                        Half-day
                      </button>
                      <button
                        type="button"
                        onClick={() => { markAttendance(worker.id, 'Absent'); }}
                        className={`min-h-[40px] text-xs font-bold transition-colors ${status === 'Absent' ? 'bg-[#BA1A1A] text-white' : 'bg-[#F7FAF3] dark:bg-[#181D18] text-[#404940] dark:text-[#BFC9BD]'}`}
                      >
                        Absent
                      </button>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}

          {/* WORKERS DIRECTORY TAB */}
          {activeTab === 'workers' && (
            <motion.div
              key="workers"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-3"
            >
              <button
                type="button"
                onClick={() => { setShowAddWorker(true); }}
                className="w-full min-h-[48px] bg-[#236B38]/10 hover:bg-[#236B38]/15 dark:bg-[#8ED799]/10 text-[#005223] dark:text-[#8ED799] border border-[#005223]/30 dark:border-[#8ED799]/35 border-dashed rounded-2xl flex items-center justify-center gap-2 text-sm font-bold transition-colors"
              >
                <UserPlus size={18} />
                <span>Add New Worker</span>
              </button>

              {workers.map(worker => (
                <div key={worker.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] flex items-center gap-3.5">
                  <div className="w-11 h-11 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl flex items-center justify-center text-[#005223] dark:text-[#8ED799] shrink-0">
                    <Users size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] truncate">{worker.name}</h4>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] truncate">{worker.role}</p>
                    {worker.phone && <p className="text-xs font-tabular text-[#404940]/80 dark:text-[#BFC9BD]/80 mt-0.5">{worker.phone}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-base font-tabular text-[#181D18] dark:text-[#E0E4DC]">₹{worker.dailyWage}</div>
                    <div className="text-[10px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD]">per day</div>
                  </div>
                </div>
              ))}
            </motion.div>
          )}

          {/* PAYOUTS TAB */}
          {activeTab === 'payouts' && (
            <motion.div
              key="payouts"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-4"
            >
              <div className="bg-gradient-to-br from-[#835400] to-[#C4841D] text-white p-6 rounded-3xl text-center">
                <h3 className="text-[11px] font-bold text-[#FEB64D] uppercase tracking-wider mb-1">Total Outstanding</h3>
                <div className="font-display text-4xl font-tabular">
                  ₹{workers.reduce((acc, w) => acc + calculateUnpaid(w.id), 0).toLocaleString('en-IN')}
                </div>
              </div>

              {payoutNotice && (
                <div role="status" className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold px-3.5 py-2.5 rounded-xl">
                  {payoutNotice}
                </div>
              )}

              {workers.map(worker => {
                const unpaid = calculateUnpaid(worker.id);
                if (unpaid <= 0) return null;
                return (
                  <div key={worker.id} className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-xs border border-gray-100 dark:border-gray-700 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold text-gray-900 dark:text-gray-100 truncate">{worker.name}</h4>
                      <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{worker.role}</p>
                    </div>
                    <div className="flex items-center space-x-3 shrink-0">
                      <div className="text-right">
                        <div className="font-bold text-red-600 dark:text-red-400">₹{unpaid.toLocaleString('en-IN')}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">pending</div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Mark ${worker.name} as paid`}
                        onClick={() => { processPayout(worker.id); }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white w-10 h-10 rounded-full flex items-center justify-center shadow-md transition-colors"
                      >
                        <CheckCircle2 size={20} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {workers.length === 0 ? (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  <p className="text-sm font-medium">Add workers to track wage payouts.</p>
                </div>
              ) : workers.every(w => calculateUnpaid(w.id) <= 0) && (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400 flex flex-col items-center">
                  <CheckCircle2 size={48} className="text-emerald-500 opacity-50 mb-4" aria-hidden="true" />
                  <p>All workers have been paid.</p>
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Add Worker Modal */}
      <AnimatePresence>
        {showAddWorker && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => { setShowAddWorker(false); }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-worker-title"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-gray-800 w-full max-w-sm rounded-3xl shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-gray-700">
                <h3 id="add-worker-title" className="font-bold text-lg text-gray-900 dark:text-gray-100">Add Worker</h3>
                <button type="button" aria-label="Close modal" onClick={() => { setShowAddWorker(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600">
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleAddWorker} className="p-4 space-y-4">
                <div>
                  <label htmlFor="worker-name" className="text-xs font-bold text-gray-500 dark:text-gray-400 ml-1">Full Name</label>
                  <input id="worker-name" required value={newWorker.name} onChange={e => { setNewWorker({...newWorker, name: e.target.value}); }} type="text" className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 mt-1 focus:outline-none focus:ring-2 focus:ring-secondary/50 text-gray-900 dark:text-white" placeholder="e.g. Ramesh Singh" />
                </div>
                <div>
                  <label htmlFor="worker-role" className="text-xs font-bold text-gray-500 dark:text-gray-400 ml-1">Role/Job</label>
                  <input id="worker-role" required value={newWorker.role} onChange={e => { setNewWorker({...newWorker, role: e.target.value}); }} type="text" className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 mt-1 focus:outline-none focus:ring-2 focus:ring-secondary/50 text-gray-900 dark:text-white" placeholder="e.g. Tractor Driver, Harvester" />
                </div>
                <div>
                  <label htmlFor="worker-wage" className="text-xs font-bold text-gray-500 dark:text-gray-400 ml-1">Daily Wage (₹)</label>
                  <input id="worker-wage" required min="1" step="1" value={newWorker.dailyWage} onChange={e => { setNewWorker({...newWorker, dailyWage: e.target.value}); }} type="number" className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 mt-1 focus:outline-none focus:ring-2 focus:ring-secondary/50 text-gray-900 dark:text-white" placeholder="e.g. 500" />
                </div>
                <div>
                  <label htmlFor="worker-phone" className="text-xs font-bold text-gray-500 dark:text-gray-400 ml-1">Phone (Optional)</label>
                  <input id="worker-phone" value={newWorker.phone} onChange={e => { setNewWorker({...newWorker, phone: e.target.value}); }} type="tel" className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-4 py-3 mt-1 focus:outline-none focus:ring-2 focus:ring-secondary/50 text-gray-900 dark:text-white" placeholder="10-digit number" />
                </div>
                <button type="submit" className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-3 mt-4 rounded-xl active:scale-95 transition-transform">
                  Save Worker
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
