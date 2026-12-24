import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Leaf, Plus, ShieldCheck, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useSyncState } from '../lib/store';
import { parseLocalISODate } from '../lib/date';
import { DepthProgressBar } from '../components/Motion3D';

import type { CropRecord } from '../lib/models';

type CropFilter = 'all' | 'healthy' | 'care' | 'sponsored';

export function CropsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [crops, setCrops] = useSyncState<CropRecord[]>('ks_crops', []);
  const [filter, setFilter] = useState<CropFilter>('all');

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [variety, setVariety] = useState('');
  const [area, setArea] = useState('');
  const [sown, setSown] = useState('');
  const [isSponsored, setIsSponsored] = useState(false);
  const [sponsorshipPrice, setSponsorshipPrice] = useState('');

  const handleAddCrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sown.trim()) return;

    let displaySown = sown;
    const d = parseLocalISODate(sown);
    if (!Number.isNaN(d.getTime())) {
      displaySown = d.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }

    const newCrop = {
      id: Date.now(),
      name: name.trim(),
      variety: variety.trim() || 'Standard',
      sown: displaySown,
      area: area ? `${area} Acres` : '1 Acre',
      health: 'Healthy',
      progress: 0,
      color: 'bg-green-500',
      isSponsored,
      sponsorshipPrice: isSponsored ? sponsorshipPrice || '5000' : null,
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

  const { totalAcres, healthyCount, careCount } = useMemo(() => {
    let acres = 0;
    let healthy = 0;
    let care = 0;
    for (const c of crops || []) {
      const parsed = parseFloat(String(c.area || '0'));
      if (Number.isFinite(parsed)) acres += parsed;
      if (String(c.health || 'Healthy').toLowerCase() === 'healthy') healthy += 1;
      else care += 1;
    }
    return { totalAcres: acres, healthyCount: healthy, careCount: care };
  }, [crops]);

  const filteredCrops = useMemo(() => {
    return (crops || []).filter((c) => {
      const isHealthy = String(c.health || 'Healthy').toLowerCase() === 'healthy';
      if (filter === 'healthy') return isHealthy;
      if (filter === 'care') return !isHealthy;
      if (filter === 'sponsored') return Boolean(c.isSponsored);
      return true;
    });
  }, [crops, filter]);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-6">
      {/* Top Header — Stitch Obsidian / Sunlit */}
      <header className="px-4 pt-5 pb-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h1 className="font-display text-[28px] leading-tight text-[#181D18] dark:text-[#E0E4DC]">
            {t('crops', 'Crops')}
          </h1>
          <p className="text-xs font-medium text-[#404940] dark:text-[#BFC9BD] font-tabular truncate">
            {crops.length} Active {crops.length === 1 ? 'Plot' : 'Plots'} • {totalAcres.toFixed(1)} Acres
          </p>
        </div>

        <button
          type="button"
          aria-label="Add new crop"
          onClick={() => { setShowAdd(true); }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#005223] hover:bg-[#003916] text-white dark:bg-[#8ED799] dark:text-[#003916] text-xs font-semibold transition-transform active:scale-95 shrink-0"
        >
          <Plus size={16} strokeWidth={2.3} />
          <span>Add</span>
        </button>
      </header>

      <main className="px-4 flex flex-col gap-4">
        {/* Top KPI Strip (2 elevated cards) */}
        <section aria-label="Crops Summary" className="grid grid-cols-2 gap-3 items-stretch">
          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_8px_22px_-10px_rgba(0,82,35,0.1)] dark:shadow-none flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Total Area
            </span>
            <span className="font-tabular text-xl font-semibold text-[#181D18] dark:text-[#E0E4DC]">
              {totalAcres.toFixed(1)} Acres
            </span>
          </article>

          <article className="rounded-xl p-3.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_8px_22px_-10px_rgba(0,82,35,0.1)] dark:shadow-none flex flex-col justify-between gap-1">
            <span className="text-[12px] font-medium text-[#404940] dark:text-[#BFC9BD]">
              Healthy Plots
            </span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-tabular text-xl font-semibold text-[#005223] dark:text-[#8ED799]">
                {healthyCount} / {crops.length}
              </span>
              {careCount > 0 && (
                <span className="text-xs font-medium text-[#835400] dark:text-[#FEB64D]">
                  {careCount} Care
                </span>
              )}
            </div>
          </article>
        </section>

        {/* Status Filter Chips */}
        <section
          aria-label="Filter Crop Plots"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'all' as CropFilter, label: 'All' },
            { id: 'healthy' as CropFilter, label: 'Healthy' },
            { id: 'care' as CropFilter, label: 'Needs Care' },
            { id: 'sponsored' as CropFilter, label: 'Sponsored' },
          ].map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => { setFilter(chip.id); }}
                className={`shrink-0 min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#005223] text-white dark:bg-[#8ED799] dark:text-[#003916]'
                    : 'bg-white dark:bg-[#191D18] text-[#404940] dark:text-[#BFC9BD] border border-[#BFC9BD]/80 dark:border-[#404940]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </section>

        {/* Sculptural Crop Plot Cards */}
        <section aria-label="Crop Plots" className="flex flex-col gap-3">
          {filteredCrops.map((crop) => {
            const isHealthy = String(crop.health || 'Healthy').toLowerCase() === 'healthy';
            const progressVal = Number(crop.progress) || 0;

            return (
              <button
                key={crop.id}
                type="button"
                onClick={() => { navigate(`/crops/${crop.id}`); }}
                className="w-full text-left rounded-xl p-4 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_8px_22px_-10px_rgba(0,82,35,0.1)] dark:shadow-none flex flex-col gap-3.5 transition-transform active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border ${
                        isHealthy
                          ? 'bg-[#DCEEDC] text-[#005223] border-[#005223]/20 dark:bg-[#16341E] dark:text-[#8ED799] dark:border-[#8ED799]/30'
                          : 'bg-[#F8EAD2] text-[#835400] border-[#C4841D]/25 dark:bg-[#3A280A] dark:text-[#FEB64D] dark:border-[#FEB64D]/30'
                      }`}
                    >
                      <Leaf size={21} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] leading-snug truncate">
                        {crop.name}
                      </h2>
                      <p className="text-xs text-[#404940] dark:text-[#BFC9BD] truncate">
                        {crop.variety || 'Standard'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                      isHealthy
                        ? 'bg-[#DCEEDC]/70 text-[#005223] border-[#005223]/20 dark:bg-[#8ED799]/15 dark:text-[#8ED799] dark:border-[#8ED799]/35'
                        : 'bg-[#F8EAD2] text-[#835400] border-[#C4841D]/30 dark:bg-[#3A280A] dark:text-[#FEB64D] dark:border-[#FEB64D]/35'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isHealthy ? 'bg-[#005223] dark:bg-[#8ED799]' : 'bg-[#C4841D] dark:bg-[#FEB64D]'
                      }`}
                      aria-hidden="true"
                    />
                    {crop.health || 'Healthy'}
                  </span>
                </div>

                {crop.isSponsored && (
                  <div className="rounded-lg px-3 py-1.5 bg-[#FEB64D]/15 dark:bg-[#3A280A]/65 border border-[#C4841D]/30 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#835400] dark:text-[#FEB64D]">
                      <ShieldCheck size={14} aria-hidden="true" />
                      Adopt-a-Crop • ₹{Number(crop.sponsorshipPrice || 5000).toLocaleString('en-IN')}/season
                    </span>
                    <span className="text-[11px] font-medium text-[#714800] dark:text-[#FFD99A]">
                      Active
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-xs font-tabular text-[#404940] dark:text-[#BFC9BD]">
                  <span>Sown {crop.sown}</span>
                  <span className="font-semibold text-[#181D18] dark:text-[#E0E4DC]">{crop.area}</span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#404940] dark:text-[#BFC9BD]">Growth Stage</span>
                    <span
                      className={`font-tabular font-semibold ${
                        isHealthy
                          ? 'text-[#005223] dark:text-[#8ED799]'
                          : 'text-[#835400] dark:text-[#FEB64D]'
                      }`}
                    >
                      {progressVal}%
                    </span>
                  </div>
                  <DepthProgressBar
                    percent={progressVal}
                    variant={isHealthy ? 'emerald' : 'gold'}
                  />
                </div>
              </button>
            );
          })}

          {filteredCrops.length === 0 && (
            <div className="text-center py-10 px-6 bg-white dark:bg-[#191D18] rounded-xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <Leaf className="mx-auto mb-2 text-[#005223] dark:text-[#8ED799]" size={26} />
              <h2 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">
                {crops.length === 0 ? 'No crops planted yet' : 'No plots match this filter'}
              </h2>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 max-w-[240px] mx-auto">
                {crops.length === 0
                  ? 'Add your active Rabi or Kharif plots to track growth stages, logs, and expenses.'
                  : 'Try switching the status filter above.'}
              </p>
            </div>
          )}

          {/* Dashed Add New Crop Plot Card */}
          <button
            type="button"
            onClick={() => { setShowAdd(true); }}
            className="w-full min-h-[54px] rounded-xl px-4 py-3 bg-[#F1F5ED]/75 dark:bg-[#141814]/70 border border-dashed border-[#7F8B7E] dark:border-[#4B554A] flex items-center justify-center gap-2 text-[14px] font-medium text-[#181D18] dark:text-[#E0E4DC] hover:border-[#005223] dark:hover:border-[#8ED799] transition-colors active:scale-[0.99]"
          >
            <Plus size={18} className="text-[#005223] dark:text-[#8ED799]" />
            <span>Add a new crop plot</span>
          </button>
        </section>
      </main>

      {/* Add Crop Bottom Sheet — Stitch Obsidian / Sunlit */}
      <AnimatePresence>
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
              aria-labelledby="add-crop-title"
              onClick={(e) => { e.stopPropagation(); }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-[#191D18] border-t sm:border border-[#BFC9BD] dark:border-[#404940] w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 safe-area-bottom shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 id="add-crop-title" className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                  Add New Crop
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

              <form onSubmit={handleAddCrop} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Crop Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => { setName(e.target.value); }}
                    type="text"
                    placeholder="e.g. Wheat"
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] dark:focus:border-[#8ED799] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                    Variety
                  </label>
                  <input
                    value={variety}
                    onChange={(e) => { setVariety(e.target.value); }}
                    type="text"
                    placeholder="e.g. PBW 826"
                    className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] dark:focus:border-[#8ED799] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                      Sown Date *
                    </label>
                    <input
                      required
                      value={sown}
                      onChange={(e) => { setSown(e.target.value); }}
                      type="date"
                      className="w-full min-h-[46px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] dark:focus:border-[#8ED799] focus:outline-none text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1">
                      Area (Acres)
                    </label>
                    <input
                      min="0"
                      value={area}
                      onChange={(e) => { setArea(e.target.value); }}
                      type="number"
                      step="0.1"
                      placeholder="e.g. 5"
                      className="w-full min-h-[46px] font-tabular bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] dark:focus:border-[#8ED799] focus:outline-none text-[#181D18] dark:text-[#E0E4DC]"
                    />
                  </div>
                </div>

                <div className="bg-[#FEB64D]/12 dark:bg-[#3A280A]/50 p-4 rounded-xl border border-[#C4841D]/30 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-[#835400] dark:text-[#FEB64D]">
                        Adopt-a-Crop
                      </h4>
                      <p className="text-xs text-[#835400]/80 dark:text-[#FEB64D]/80 mt-0.5">
                        Let consumers sponsor this plot directly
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
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                      <label className="block text-xs font-semibold text-[#835400] dark:text-[#FEB64D] mb-1">
                        Sponsorship Price (₹ per season)
                      </label>
                      <input
                        min="0"
                        value={sponsorshipPrice}
                        onChange={(e) => { setSponsorshipPrice(e.target.value); }}
                        type="number"
                        placeholder="e.g. 5000"
                        className="w-full min-h-[44px] font-tabular bg-white dark:bg-[#101410] border border-[#C4841D]/40 rounded-xl px-4 text-sm focus:ring-2 focus:ring-[#C4841D]/30 focus:outline-none text-[#181D18] dark:text-[#E0E4DC]"
                      />
                    </motion.div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-semibold rounded-full shadow-sm active:scale-[0.98] transition-all"
                >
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
