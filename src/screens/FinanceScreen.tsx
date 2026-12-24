import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { jsPDF } from 'jspdf';
import { ScreenHeader } from '../components/ScreenHeader';
import { IndianRupee, ArrowUpRight, ArrowDownRight, Plus, X, Download, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import type { FinanceEntry } from '../lib/models';
import { createSecureId } from '../lib/id';
import { getLocalISODate, parseLocalISODate } from '../lib/date';
import { motion, AnimatePresence } from 'motion/react';
import { useSubscription } from '../lib/subscription';
import { PremiumModal } from '../components/PremiumModal';
import { getLogoPngBase64 } from '../lib/pdfLogo';
import { Tilt3DCard, AnimatedCounter, AmbientParticles } from '../components/Motion3D';

export function FinanceScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isExpired } = useSubscription();
  const [showPremiumOptions, setShowPremiumOptions] = useState(false);
  const [finances, setFinances] = useSyncState<FinanceEntry[]>('ks_finances', []);

  // Finance modal state
  const [showAddFinance, setShowAddFinance] = useState(false);
  const [financeType, setFinanceType] = useState<'income' | 'expense'>('expense');
  const [financeAmount, setFinanceAmount] = useState('');
  const [financeCategory, setFinanceCategory] = useState('');
  const [financeDate, setFinanceDate] = useState(() => getLocalISODate());
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleAddFinance = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(financeAmount);
    const category = financeCategory.trim();
    if (!Number.isFinite(amount) || amount <= 0 || !category) return;
    const newEntry = {
      id: createSecureId('fin'),
      type: financeType,
      amount,
      category,
      date: financeDate || getLocalISODate()
    };
    setFinances([newEntry, ...finances].sort((a, b) => parseLocalISODate(b.date).getTime() - parseLocalISODate(a.date).getTime()));
    setShowAddFinance(false);
    setFinanceAmount('');
    setFinanceCategory('');
  };

  const handleDeleteFinance = (id: string | number) => {
    setFinances(finances.filter(f => f.id !== id));
  };

  const financeSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    finances.forEach(f => {
      const amt = Number(f.amount) || 0;
      if (f.type === 'income') income += amt;
      else expense += amt;
    });
    return { income, expense, balance: income - expense };
  }, [finances]);

  const handleDownloadPDF = async () => {
    if (isExpired) {
      setShowPremiumOptions(true);
      return;
    }
    setPdfError(null);
    try {
      const doc = new jsPDF();
      const logoUrl = await getLogoPngBase64().catch(() => null);
    
    // Header section
    doc.setFillColor(22, 163, 74); // primary green color
    doc.rect(0, 0, 210, 40, 'F');
    
    if (logoUrl) {
      doc.addImage(logoUrl, 'PNG', 14, 10, 20, 20);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(28);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi', 40, 22);
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text('Farm Financial Report', 40, 31);
    } else {
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(28);
      doc.setFont('helvetica', 'bold');
      doc.text('KisanSaathi', 14, 25);
      
      doc.setFontSize(12);
      doc.setFont('helvetica', 'normal');
      doc.text('Farm Financial Report', 14, 34);
    }
    
    const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    doc.text(`Generated: ${currentDate}`, 130, 31);

    // Summary Section
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Financial Summary', 14, 55);
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(75, 85, 99); // gray-600
    
    doc.text('Total Income:', 14, 65);
    doc.setTextColor(22, 163, 74); // green
    doc.setFont('helvetica', 'bold');
    doc.text(`+ Rs. ${financeSummary.income.toLocaleString()}`, 50, 65);
    
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.text('Total Expense:', 14, 73);
    doc.setTextColor(220, 38, 38); // red
    doc.setFont('helvetica', 'bold');
    doc.text(`- Rs. ${financeSummary.expense.toLocaleString()}`, 50, 73);
    
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.text('Net Balance:', 14, 81);
    doc.setTextColor(financeSummary.balance >= 0 ? 22 : 220, financeSummary.balance >= 0 ? 163 : 38, financeSummary.balance >= 0 ? 74 : 38);
    doc.setFont('helvetica', 'bold');
    doc.text(`Rs. ${financeSummary.balance.toLocaleString()}`,  50, 81);

    let currentY = 100;
    
    // Transactions Table
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Transactions Log', 14, currentY);
    currentY += 8;
    
    // Table Header
    doc.setFillColor(243, 244, 246); // gray-100
    doc.rect(14, currentY, 182, 10, 'F');
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Date', 18, currentY + 7);
    doc.text('Category', 70, currentY + 7);
    doc.text('Amount', 150, currentY + 7);
    currentY += 10;
    
    // Table Body
    doc.setFont('helvetica', 'normal');
    finances.forEach((f, idx) => {
      // Alternate row background
      if (idx % 2 === 0) {
        doc.setFillColor(249, 250, 251); // gray-50
        doc.rect(14, currentY, 182, 10, 'F');
      }
      
      const amtStr = `${f.type === 'income' ? '+' : '-'}Rs. ${f.amount.toLocaleString()}`;
      
      doc.setTextColor(75, 85, 99);
      doc.text(new Date(f.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), 18, currentY + 7);
      
      doc.setTextColor(17, 24, 39);
      doc.setFont('helvetica', 'bold');
      doc.text(f.category, 70, currentY + 7);
      
      doc.setFont('helvetica', 'bold');
      if (f.type === 'income') {
          doc.setTextColor(22, 163, 74);
      } else {
          doc.setTextColor(220, 38, 38);
      }
      doc.text(amtStr, 150, currentY + 7);
      
      currentY += 10;
      
      // Page break if too long
      if (currentY > 270) {
        doc.addPage();
        currentY = 20;
      }
    });

      doc.save('KisanSaathi_Finance_Report.pdf');
    } catch {
      setPdfError('Failed to generate PDF report. Please try again.');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410]">
      <ScreenHeader
        title={t('finance', 'Financials')}
        subtitle="Income, expenses & PDF ledger"
        onBack={() => { navigate(-1); }}
        rightSlot={
          <button
            type="button"
            aria-label="Download financial PDF report"
            onClick={() => { void handleDownloadPDF(); }}
            className="w-10 h-10 rounded-full bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Download size={18} />
          </button>
        }
      />

      <div className="p-4 space-y-5 flex-1 pb-24">
        {pdfError && (
          <div role="alert" className="text-xs font-semibold text-[#BA1A1A] dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-2xl px-4 py-3">
            {pdfError}
          </div>
        )}

        {/* 3D Aurora Hero Net Balance Card */}
        <Tilt3DCard maxTilt={6} className="rounded-3xl ks-aurora-hero text-white p-5 border border-[#FEB64D]/25 shadow-[0_18px_36px_-12px_rgba(0,57,22,0.5)]">
          <AmbientParticles count={8} />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9FE9A9]">Net Balance</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShowAddFinance(true); }}
                className="min-h-[36px] px-3.5 rounded-full bg-gradient-to-r from-[#C4841D] to-[#FEB64D] text-[#181D18] text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition-transform ks-shimmer"
              >
                <Plus size={14} strokeWidth={2.5} />
                <span>Add Entry</span>
              </button>
            </div>
            <div className="font-display text-4xl mt-1.5 leading-tight drop-shadow-xs">
              <AnimatedCounter
                value={Math.abs(financeSummary.balance)}
                prefix={financeSummary.balance >= 0 ? '+₹' : '-₹'}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="ks-glass rounded-2xl p-3">
                <div className="flex items-center gap-1 text-[#9FE9A9] text-[10px] font-bold uppercase tracking-wider">
                  <ArrowUpRight size={13} /> Income
                </div>
                <div className="font-bold text-base mt-0.5 truncate">
                  <AnimatedCounter value={financeSummary.income} prefix="₹" />
                </div>
              </div>
              <div className="ks-glass rounded-2xl p-3">
                <div className="flex items-center gap-1 text-[#FEB64D] text-[10px] font-bold uppercase tracking-wider">
                  <ArrowDownRight size={13} /> Expense
                </div>
                <div className="font-bold text-base mt-0.5 truncate">
                  <AnimatedCounter value={financeSummary.expense} prefix="₹" />
                </div>
              </div>
            </div>
          </div>
        </Tilt3DCard>

        <div className="flex justify-between items-center px-1">
          <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] uppercase tracking-wider">
            Transaction Ledger ({finances.length})
          </h2>
        </div>

        <div className="space-y-2.5 pb-6">
          {finances.map(f => (
            <div key={f.id} className="flex items-center justify-between gap-2 bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  f.type === 'income'
                    ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                    : 'bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D]'
                }`}>
                  {f.type === 'income' ? <ArrowUpRight size={18} aria-hidden="true" /> : <ArrowDownRight size={18} aria-hidden="true" />}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#181D18] dark:text-[#E0E4DC] truncate">{f.category}</div>
                  <div className="text-xs font-tabular text-[#404940] dark:text-[#BFC9BD]">
                    {parseLocalISODate(f.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className={`font-bold font-tabular text-sm ${
                  f.type === 'income' ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#BA1A1A] dark:text-red-400'
                }`}>
                  {f.type === 'income' ? '+' : '-'}₹{Number(f.amount || 0).toLocaleString('en-IN')}
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${f.category}`}
                  onClick={() => { handleDeleteFinance(f.id); }}
                  className="w-8 h-8 flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] rounded-full transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
          {finances.length === 0 && (
            <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <div className="bg-[#236B38]/10 dark:bg-[#8ED799]/15 w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3 text-[#005223] dark:text-[#8ED799]">
                <IndianRupee size={24} aria-hidden="true" />
              </div>
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No transactions yet</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Record crop sales, diesel, seeds, and wages to track profit.</p>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showAddFinance && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setShowAddFinance(false); }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="record-tx-title"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] border-t sm:border border-[#BFC9BD]/80 dark:border-[#404940] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 safe-area-bottom shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h3 id="record-tx-title" className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">Record Transaction</h3>
                <button type="button" aria-label="Close modal" onClick={() => { setShowAddFinance(false); }} className="w-10 h-10 rounded-full bg-[#F1F5ED] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddFinance} className="space-y-4">
                <div className="grid grid-cols-2 p-1 bg-[#ECEFE7] dark:bg-[#272B26] rounded-xl gap-1">
                  <button type="button" onClick={() => { setFinanceType('income'); }} className={`min-h-[42px] text-sm font-bold rounded-lg transition-all ${financeType === 'income' ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs' : 'text-[#404940] dark:text-[#BFC9BD]'}`}>Income</button>
                  <button type="button" onClick={() => { setFinanceType('expense'); }} className={`min-h-[42px] text-sm font-bold rounded-lg transition-all ${financeType === 'expense' ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#BA1A1A] dark:text-red-400 shadow-xs' : 'text-[#404940] dark:text-[#BFC9BD]'}`}>Expense</button>
                </div>
                <div>
                  <label htmlFor="fin-amount" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Amount (₹)</label>
                  <input id="fin-amount" type="number" required min="0.01" step="0.01" value={financeAmount} onChange={e => { setFinanceAmount(e.target.value); }} className="w-full min-h-[48px] px-4 font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] outline-none text-[#181D18] dark:text-[#E0E4DC] text-lg font-bold" placeholder="0" />
                </div>
                <div>
                  <label htmlFor="fin-category" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Category</label>
                  <input id="fin-category" type="text" required value={financeCategory} onChange={e => { setFinanceCategory(e.target.value); }} className="w-full min-h-[48px] px-4 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] outline-none text-[#181D18] dark:text-[#E0E4DC] text-sm" placeholder={financeType === 'income' ? "e.g., Sold Wheat" : "e.g., Seeds & Fertilizer"} />
                </div>
                <div>
                  <label htmlFor="fin-date" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Date</label>
                  <input id="fin-date" type="date" required value={financeDate} onChange={e => { setFinanceDate(e.target.value); }} className="w-full min-h-[48px] px-4 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] outline-none text-[#181D18] dark:text-[#E0E4DC] text-sm [&::-webkit-calendar-picker-indicator]:dark:invert" />
                </div>
                <button type="submit" className="w-full min-h-[48px] mt-2 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-xl font-bold shadow-sm active:scale-[0.98] transition-all">
                  Save Transaction
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <PremiumModal isOpen={showPremiumOptions} onClose={() => { setShowPremiumOptions(false); }} message="Your 30-day free trial has expired. Upgrade to download detailed reports." />
    </div>
  );
}
