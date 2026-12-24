import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TestTube2, Sparkles, Loader2, Search, AlertCircle, Trash2 } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { createSecureId } from '../lib/id';
import { fetchChatResponse } from '../lib/api';
import { useAuth } from '../lib/AuthContext';
import { getLocalISODate } from '../lib/date';
import { motion } from 'motion/react';
import { DepthProgressBar } from '../components/Motion3D';

export interface SoilReport {
  id: string;
  date: string;
  ph: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  organicCarbon?: number;
  aiRecommendation?: string;
}

const initialFormState = (): Partial<SoilReport> => ({
  date: getLocalISODate(),
  ph: 7.0,
  nitrogen: 0,
  phosphorus: 0,
  potassium: 0,
  organicCarbon: 0,
});

export function SoilHealthScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [reports, setReports] = useSyncState<SoilReport[]>('ks_soilHealth', []);
  const [isAdding, setIsAdding] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<SoilReport>>(initialFormState);

  const parseNumberField = (val: string) => {
    if (val === '') return undefined;
    const n = parseFloat(val);
    return Number.isFinite(n) ? n : undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const ph = Number(formData.ph);
    const nitrogen = Number(formData.nitrogen ?? 0);
    const phosphorus = Number(formData.phosphorus ?? 0);
    const potassium = Number(formData.potassium ?? 0);
    const organicCarbon = Number(formData.organicCarbon ?? 0);

    if (!Number.isFinite(ph) || ph < 0 || ph > 14) {
      setError('Please enter a valid pH between 0 and 14.');
      return;
    }
    if (nitrogen < 0 || phosphorus < 0 || potassium < 0 || organicCarbon < 0) {
      setError('Nutrient values cannot be negative.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const prompt = `I have a soil health report. The pH is ${ph}, Nitrogen (N) is ${nitrogen} kg/ha, Phosphorus (P) is ${phosphorus} kg/ha, Potassium (K) is ${potassium} kg/ha, and Organic Carbon is ${organicCarbon}%. Give me a short, practical fertilizer recommendation for upcoming wheat or paddy cultivation in under 100 words.`;
      const rec = await fetchChatResponse(prompt, i18n.language, user?.role);

      const newReport: SoilReport = {
        id: createSecureId('soil'),
        date: formData.date || getLocalISODate(),
        ph,
        nitrogen,
        phosphorus,
        potassium,
        organicCarbon,
        aiRecommendation: rec || undefined,
      };
      setReports([newReport, ...reports]);
      setIsAdding(false);
      setFormData(initialFormState());
    } catch {
      setError('Could not fetch AI recommendation right now. Your form is still open—please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDelete = (id: string) => {
    setReports(reports.filter((r) => r.id !== id));
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title={t('soil_health')}
        subtitle="NPK metrics & AI fertilizer advice"
        onBack={() => { navigate(-1); }}
      />

      <div className="p-4 space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-[#BA1A1A] dark:text-red-300 text-xs font-semibold px-4 py-3 rounded-2xl"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!isAdding && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setIsAdding(true);
            }}
            className="w-full bg-gradient-to-r from-[#835400] to-[#C4841D] text-white p-4 rounded-2xl shadow-sm flex items-center justify-between hover:brightness-105 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 bg-white/15 rounded-xl flex items-center justify-center">
                <TestTube2 size={22} aria-hidden="true" />
              </div>
              <div className="text-left">
                <span className="font-display text-base block leading-tight">Log New Soil Test</span>
                <span className="text-xs text-white/85">Get instant AI fertilizer dosing</span>
              </div>
            </div>
            <Search size={20} aria-hidden="true" />
          </button>
        )}

        {isAdding && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            onSubmit={handleSubmit}
            className="overflow-hidden bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] space-y-4"
          >
            <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">Soil Health Card Data</h2>

            <div>
              <label htmlFor="soil-date" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                Test Date
              </label>
              <input
                id="soil-date"
                required
                type="date"
                value={formData.date || ''}
                onChange={(e) => { setFormData({ ...formData, date: e.target.value }); }}
                className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 [&::-webkit-calendar-picker-indicator]:dark:invert"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="soil-ph" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                  pH Level (0–14)
                </label>
                <input
                  id="soil-ph"
                  required
                  type="number"
                  min="0"
                  max="14"
                  step="0.1"
                  value={formData.ph ?? ''}
                  onChange={(e) => { setFormData({ ...formData, ph: parseNumberField(e.target.value) }); }}
                  className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3"
                  placeholder="7.0"
                />
              </div>
              <div>
                <label htmlFor="soil-oc" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                  Org. Carbon (%)
                </label>
                <input
                  id="soil-oc"
                  type="number"
                  min="0"
                  step="0.1"
                  value={formData.organicCarbon ?? ''}
                  onChange={(e) => { setFormData({ ...formData, organicCarbon: parseNumberField(e.target.value) }); }}
                  className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3"
                  placeholder="0.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="soil-n" className="block text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                  N (kg/ha)
                </label>
                <input
                  id="soil-n"
                  required
                  type="number"
                  min="0"
                  step="0.1"
                  value={formData.nitrogen ?? ''}
                  onChange={(e) => { setFormData({ ...formData, nitrogen: parseNumberField(e.target.value) }); }}
                  className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="soil-p" className="block text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                  P (kg/ha)
                </label>
                <input
                  id="soil-p"
                  required
                  type="number"
                  min="0"
                  step="0.1"
                  value={formData.phosphorus ?? ''}
                  onChange={(e) => { setFormData({ ...formData, phosphorus: parseNumberField(e.target.value) }); }}
                  className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="soil-k" className="block text-[10px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                  K (kg/ha)
                </label>
                <input
                  id="soil-k"
                  required
                  type="number"
                  min="0"
                  step="0.1"
                  value={formData.potassium ?? ''}
                  onChange={(e) => { setFormData({ ...formData, potassium: parseNumberField(e.target.value) }); }}
                  className="w-full min-h-[44px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setError(null);
                }}
                disabled={isAnalyzing}
                className="flex-1 min-h-[46px] bg-[#ECEFE7] dark:bg-[#272B26] text-[#181D18] dark:text-[#E0E4DC] font-semibold text-sm rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isAnalyzing}
                className="flex-1 min-h-[46px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <span>Log &amp; Analyze</span>
                )}
              </button>
            </div>
          </motion.form>
        )}

        <div className="space-y-4">
          {reports.map((report) => {
            const nPct = Math.min(100, (report.nitrogen / 400) * 100);
            const pPct = Math.min(100, (report.phosphorus / 60) * 100);
            const kPct = Math.min(100, (report.potassium / 300) * 100);
            return (
              <motion.div
                key={report.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl overflow-hidden border border-[#BFC9BD]/80 dark:border-[#404940]"
              >
                <div className="p-3.5 border-b border-[#BFC9BD]/50 dark:border-[#404940] flex justify-between items-center bg-[#F1F5ED] dark:bg-[#181D18] gap-2">
                  <div className="font-semibold text-[#404940] dark:text-[#BFC9BD] text-xs font-tabular">
                    Report • <span className="text-[#181D18] dark:text-[#E0E4DC]">{report.date}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-bold font-tabular bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D] px-2.5 py-0.5 rounded-full">
                      pH {report.ph}
                    </span>
                    {report.organicCarbon !== undefined && (
                      <span className="text-[11px] font-bold font-tabular bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] px-2.5 py-0.5 rounded-full">
                        OC {report.organicCarbon}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => { handleDelete(report.id); }}
                      aria-label="Delete soil report"
                      className="w-8 h-8 flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] rounded-full transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <div className="p-4 space-y-3.5">
                  <div className="space-y-3">
                    {([
                      { label: 'Nitrogen (N)', value: report.nitrogen, pct: nPct, variant: 'emerald' as const },
                      { label: 'Phosphorus (P)', value: report.phosphorus, pct: pPct, variant: 'gold' as const },
                      { label: 'Potassium (K)', value: report.potassium, pct: kPct, variant: 'blue' as const },
                    ]).map((m) => (
                      <div key={m.label}>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="font-semibold text-[#404940] dark:text-[#BFC9BD]">{m.label}</span>
                          <span className="font-bold font-tabular text-[#181D18] dark:text-[#E0E4DC]">{m.value} kg/ha</span>
                        </div>
                        <DepthProgressBar percent={Math.max(4, m.pct)} variant={m.variant} heightClass="h-2.5" />
                      </div>
                    ))}
                  </div>

                  {report.aiRecommendation && (
                    <div className="bg-[#236B38]/8 dark:bg-[#8ED799]/10 border border-[#005223]/20 dark:border-[#8ED799]/25 rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-[#005223] dark:text-[#8ED799] mb-1">
                        <Sparkles size={14} aria-hidden="true" />
                        <h3 className="font-bold text-[11px] uppercase tracking-wider">AI Fertilizer Plan</h3>
                      </div>
                      <p className="text-xs text-[#181D18] dark:text-[#E0E4DC] leading-relaxed">{report.aiRecommendation}</p>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}

          {reports.length === 0 && !isAdding && (
            <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#FEB64D]/20 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center">
                <TestTube2 size={24} aria-hidden="true" />
              </div>
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No soil tests yet</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">
                Log your Soil Health Card values to get custom NPK advice.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
