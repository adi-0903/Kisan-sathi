import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Leaf, Plus, Calendar, Ruler, X, ChevronRight, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { parseLocalISODate } from '../lib/date';
import { motion, AnimatePresence } from 'motion/react';
import { Tilt3DCard, DepthProgressBar } from '../components/Motion3D';

export function CropsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [crops, setCrops] = useSyncState<any[]>('ks_crops', []);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [variety, setVariety] = useState('');
  const [area, setArea] = useState('');
  const [sown, setSown] = useState('');
  
  // Sponsorship fields
  const [isSponsored, setIsSponsored] = useState(false);
  const [sponsorshipPrice, setSponsorshipPrice] = useState('');

  const handleAddCrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sown.trim()) return;
    
    // Parse the date to a nice string if possible
    let displaySown = sown;
    const d = parseLocalISODate(sown);
    if (!Number.isNaN(d.getTime())) {
      displaySown = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    const newCrop = {
      id: Date.now(),
      name,
      variety: variety || 'Standard',
      sown: displaySown,
      area: area ? `${area} Acres` : '1 Acre',
      health: 'Healthy',
      progress: 0,
      color: 'bg-green-500',
      isSponsored,
      sponsorshipPrice: isSponsored ? (sponsorshipPrice || '5000') : null
    };
    
    setCrops([newCrop, ...crops]);
    setShowAdd(false);
    setName('');
    setVariety('');
    setArea('');
    setSown('');
    setIsSponsored(false);
    setSponsorshipPrice('');
  };

  const totalAcres = crops.reduce((sum, c) => {
    const parsed = parseFloat(String(c.area || '0'));
    return sum + (Number.isFinite(parsed) ? parsed : 0);
  }, 0);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <header className="sticky top-0 z-30 bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md border-b border-[#BFC9BD]/70 dark:border-[#404940] px-4 py-3.5 pt-safe flex justify-between items-center gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#005223] dark:text-[#8ED799]">
            {crops.length} Active {crops.length === 1 ? 'Plot' : 'Plots'} • <span className="font-tabular">{totalAcres.toFixed(1)}</span> Acres
          </span>
          <h1 className="font-display text-2xl leading-tight text-[#181D18] dark:text-[#E0E4DC]">{t('crops')}</h1>
        </div>
        <button
          type="button"
          aria-label="Add new crop"
          onClick={() => setShowAdd(true)}
          className="min-h-[44px] px-4 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] transition-all text-white rounded-full shadow-xs active:scale-95 inline-flex items-center gap-1.5 text-xs font-bold"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>Add</span>
        </button>
      </header>

      <div className="p-4 space-y-4">
        {crops.map(crop => (
          <Tilt3DCard
            key={crop.id}
            maxTilt={6}
            onClick={() => navigate(`/crops/${crop.id}`)}
            className="w-full text-left ks-depth-card rounded-3xl p-4 hover:border-[#005223]/40 dark:hover:border-[#8ED799]/40 transition-colors"
          >
            <div className="flex justify-between items-start gap-3 mb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 bg-gradient-to-br from-[#005223] to-[#236B38] text-white rounded-2xl flex items-center justify-center shrink-0 shadow-[0_8px_16px_-6px_rgba(0,82,35,0.45)]">
                  <Leaf size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] truncate leading-snug">{crop.name}</h3>
                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] truncate">{crop.variety}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full ${
                  crop.health === 'Healthy'
                    ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
                    : 'bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D]'
                }`}>
                  {crop.health}
                </span>
                <ChevronRight size={16} className="text-[#404940] dark:text-[#BFC9BD]" />
              </div>
            </div>

            {crop.isSponsored && (
              <div className="mb-3.5 bg-[#FEB64D]/20 dark:bg-[#FEB64D]/10 px-3 py-2 rounded-xl border border-[#C4841D]/30 flex items-center justify-between gap-2 ks-shimmer">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#835400] dark:text-[#FEB64D] flex items-center gap-1.5">
                  <Sparkles size={12} /> Available for Adoption
                </span>
                <span className="text-xs font-bold font-tabular text-[#835400] dark:text-[#FEB64D]">
                  ₹{crop.sponsorshipPrice}/season
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 mb-3.5 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl p-3">
              <div className="flex items-center gap-2 text-xs text-[#404940] dark:text-[#BFC9BD] min-w-0">
                <Calendar size={14} className="text-[#005223] dark:text-[#8ED799] shrink-0" />
                <span className="truncate font-tabular">{crop.sown}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#404940] dark:text-[#BFC9BD] min-w-0">
                <Ruler size={14} className="text-[#835400] dark:text-[#FEB64D] shrink-0" />
                <span className="truncate font-tabular font-semibold text-[#181D18] dark:text-[#E0E4DC]">{crop.area}</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5 font-semibold text-[#404940] dark:text-[#BFC9BD]">
                <span>Growth Stage</span>
                <span className="font-tabular text-[#005223] dark:text-[#8ED799]">{crop.progress}%</span>
              </div>
              <DepthProgressBar percent={Number(crop.progress) || 0} variant="emerald" />
            </div>
          </Tilt3DCard>
        ))}

        {crops.length === 0 && (
          <div className="text-center py-12 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
              <Leaf size={28} aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">No crops planted yet</h2>
            <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 max-w-[240px] mx-auto">
              Add your active Rabi or Kharif plots to track growth stages, logs, and expenses.
            </p>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="mt-4 min-h-[44px] px-5 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={16} />
              <span>Add your first crop</span>
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowAdd(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-crop-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] border-t sm:border border-[#BFC9BD]/80 dark:border-[#404940] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 safe-area-bottom shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 id="add-crop-title" className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">Add New Crop</h2>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setShowAdd(false)}
                  className="w-10 h-10 bg-[#F1F5ED] dark:bg-[#272B26] rounded-full text-[#404940] dark:text-[#BFC9BD] flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddCrop} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Crop Name *</label>
                  <input required value={name} onChange={e => setName(e.target.value)} type="text" placeholder="e.g. Wheat" className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Variety</label>
                  <input value={variety} onChange={e => setVariety(e.target.value)} type="text" placeholder="e.g. PBW 826" className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Sown Date *</label>
                    <input required value={sown} onChange={e => setSown(e.target.value)} type="date" className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">Area (Acres)</label>
                    <input min="0" value={area} onChange={e => setArea(e.target.value)} type="number" step="0.1" placeholder="e.g. 5" className="w-full min-h-[46px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]" />
                  </div>
                </div>

                <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 p-4 rounded-2xl border border-[#C4841D]/30 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#835400] dark:text-[#FEB64D]">Adopt-a-Crop</h4>
                      <p className="text-xs text-[#835400]/80 dark:text-[#FEB64D]/80 mt-0.5">Let consumers sponsor this plot directly</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input type="checkbox" className="sr-only peer" checked={isSponsored} onChange={e => setIsSponsored(e.target.checked)} />
                      <div className="w-11 h-6 bg-[#BFC9BD] dark:bg-[#404940] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C4841D]"></div>
                    </label>
                  </div>

                  {isSponsored && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                      <label className="block text-xs font-bold text-[#835400] dark:text-[#FEB64D] mb-1">Sponsorship Price (₹ per season)</label>
                      <input min="0" value={sponsorshipPrice} onChange={e => setSponsorshipPrice(e.target.value)} type="number" placeholder="e.g. 5000" className="w-full min-h-[44px] font-tabular bg-white dark:bg-[#101410] border border-[#C4841D]/40 rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#C4841D]/30 focus:outline-none text-[#181D18] dark:text-[#E0E4DC]" />
                    </motion.div>
                  )}
                </div>

                <button type="submit" className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-bold rounded-xl shadow-sm active:scale-[0.98] transition-all">
                  Save Crop
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
