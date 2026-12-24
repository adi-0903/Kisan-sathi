import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchMarketPrices } from '../lib/api';
import { classifyCommodity, type MarketCategory, type MarketUnit } from '../lib/marketCategory';
import { useSyncState } from '../lib/store';
import { useAuth } from '../lib/AuthContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { TrendingUp, TrendingDown, Minus, MapPin, RefreshCw, Search, Calendar, Wheat, Carrot, Apple, Globe } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Tilt3DCard, AnimatedCounter, PulseRadarDot } from '../components/Motion3D';

type FilterTab = 'all' | MarketCategory;

interface MarketItem {
  crop: string;
  category?: MarketCategory;
  unit?: MarketUnit;
  today: number;
  minPrice?: number;
  maxPrice?: number;
  pricePerUnit?: number;
  minPricePerUnit?: number;
  maxPricePerUnit?: number;
  yesterday?: number | null;
  change?: number | null;
  mandi: string;
  district?: string;
  state?: string;
  variety?: string;
  grade?: string;
  arrivalDate?: string;
}

interface FinanceEntry {
  id: number | string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string;
}

const STATES = [
  'Punjab',
  'All India',
  'Haryana',
  'Uttar Pradesh',
  'Madhya Pradesh',
  'Maharashtra',
  'Rajasthan',
  'Gujarat',
  'Bihar',
  'Karnataka',
  'Tamil Nadu',
  'Andhra Pradesh',
  'Telangana',
  'West Bengal',
];

const SECTION_META: Record<
  MarketCategory,
  { label: string; unitLabel: string; shortUnit: string; icon: typeof Wheat; emptyText: string }
> = {
  crops: {
    label: 'Crops & Grains',
    unitLabel: '₹ / Quintal',
    shortUnit: '/qtl',
    icon: Wheat,
    emptyText: 'No grain or cash crop lots were reported in this state today.',
  },
  vegetables: {
    label: 'Vegetables',
    unitLabel: '₹ / kg',
    shortUnit: '/kg',
    icon: Carrot,
    emptyText: 'No vegetable rates reported for this filter.',
  },
  fruits: {
    label: 'Fruits',
    unitLabel: '₹ / kg',
    shortUnit: '/kg',
    icon: Apple,
    emptyText: 'No fruit rates reported for this filter.',
  },
};

function formatPriceNumber(val: number, unit: 'qtl' | 'kg') {
  if (unit === 'kg') {
    const isInt = Math.abs(val - Math.round(val)) < 0.005;
    return val.toLocaleString('en-IN', {
      minimumFractionDigits: isInt ? 0 : 2,
      maximumFractionDigits: isInt ? 0 : 2,
    });
  }
  return Math.round(val).toLocaleString('en-IN');
}

function getCategory(item: MarketItem): MarketCategory {
  if (item.category === 'crops' || item.category === 'vegetables' || item.category === 'fruits') {
    return item.category;
  }
  return classifyCommodity(item.crop).category;
}

function getUnit(item: MarketItem): MarketUnit {
  if (item.unit === 'kg' || item.unit === 'qtl') return item.unit;
  return classifyCommodity(item.crop).unit;
}

export function MarketScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const defaultState = STATES.includes(user?.state || '') ? (user?.state as string) : 'Punjab';

  const [selectedState, setSelectedState] = useState(defaultState);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [prices, setPrices] = useState<MarketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finances] = useSyncState<FinanceEntry[]>('ks_finances', []);

  const loadPrices = useCallback((stateName: string, forceRefresh = false) => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchMarketPrices(stateName, forceRefresh)
      .then((data) => {
        if (!active) return;
        setPrices(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load Mandi prices right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return loadPrices(selectedState, false);
  }, [selectedState, loadPrices]);

  const filteredPrices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return prices;
    return prices.filter(
      (item) =>
        item.crop?.toLowerCase().includes(q) ||
        item.mandi?.toLowerCase().includes(q) ||
        item.district?.toLowerCase().includes(q) ||
        item.state?.toLowerCase().includes(q) ||
        item.variety?.toLowerCase().includes(q)
    );
  }, [prices, searchQuery]);

  const grouped = useMemo(() => {
    const crops: MarketItem[] = [];
    const vegetables: MarketItem[] = [];
    const fruits: MarketItem[] = [];
    for (const item of filteredPrices) {
      const cat = getCategory(item);
      if (cat === 'crops') crops.push(item);
      else if (cat === 'vegetables') vegetables.push(item);
      else fruits.push(item);
    }
    return { crops, vegetables, fruits };
  }, [filteredPrices]);

  const expenseData = useMemo(() => {
    const g = new Map<string, number>();
    finances.forEach((entry) => {
      if (entry.type !== 'expense') return;
      const amt = Number(entry.amount) || 0;
      if (amt <= 0) return;
      const label = (entry.category || 'Other').trim().slice(0, 14);
      g.set(label, (g.get(label) || 0) + amt);
    });
    return Array.from(g.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [finances]);

  const latestDate = prices.find((p) => p.arrivalDate)?.arrivalDate;
  const isAllIndia = selectedState === 'All India';

  const sectionsToRender: MarketCategory[] =
    activeTab === 'all' ? ['crops', 'vegetables', 'fruits'] : [activeTab];

  const renderCard = (item: MarketItem, idx: number) => {
    const unit = getUnit(item);
    const rawQtl = Number(item.today ?? 0);
    const priceVal =
      typeof item.pricePerUnit === 'number'
        ? item.pricePerUnit
        : unit === 'kg'
          ? Number((rawQtl / 100).toFixed(2))
          : rawQtl;
    const minVal =
      typeof item.minPricePerUnit === 'number'
        ? item.minPricePerUnit
        : typeof item.minPrice === 'number'
          ? unit === 'kg'
            ? Number((item.minPrice / 100).toFixed(2))
            : item.minPrice
          : priceVal;
    const maxVal =
      typeof item.maxPricePerUnit === 'number'
        ? item.maxPricePerUnit
        : typeof item.maxPrice === 'number'
          ? unit === 'kg'
            ? Number((item.maxPrice / 100).toFixed(2))
            : item.maxPrice
          : priceVal;

    const decimals = unit === 'kg' && Math.abs(priceVal - Math.round(priceVal)) >= 0.005 ? 2 : 0;
    const hasDelta = typeof item.change === 'number' && Number.isFinite(item.change);
    const safeChange = hasDelta ? (item.change as number) : 0;
    const isUp = hasDelta && safeChange > 0;
    const isDown = hasDelta && safeChange < 0;
    const hasRange = maxVal > minVal;
    const metaLabel = [item.variety, item.grade].filter(Boolean).join(' • ');
    const locationLabel = isAllIndia
      ? [item.mandi, item.state].filter(Boolean).join(', ')
      : [item.mandi, item.district].filter(Boolean).join(', ');

    return (
      <Tilt3DCard
        key={`${item.state || ''}-${item.crop}-${item.mandi}-${item.variety || ''}-${item.grade || ''}-${idx}`}
        maxTilt={5}
        className="ks-depth-card p-4 rounded-2xl flex justify-between items-center gap-3"
      >
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] truncate leading-snug">
            {item.crop}
          </h3>
          {metaLabel && (
            <p className="text-[11px] font-medium text-[#005223] dark:text-[#8ED799] truncate mt-0.5">
              {metaLabel}
            </p>
          )}
          <div className="flex items-center gap-1 text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">
            <MapPin size={12} className="text-[#005223] dark:text-[#8ED799] shrink-0" aria-hidden="true" />
            <span className="truncate">{locationLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-[10px] font-tabular text-[#404940] dark:text-[#BFC9BD]">
            {hasRange && (
              <span>
                Range: ₹{formatPriceNumber(minVal, unit)} – ₹{formatPriceNumber(maxVal, unit)}
                {unit === 'kg' ? '/kg' : '/qtl'}
              </span>
            )}
            {unit === 'kg' && rawQtl > 0 && (
              <span className="opacity-80">
                Mandi: ₹{Math.round(rawQtl).toLocaleString('en-IN')}/qtl
              </span>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC] flex items-baseline justify-end gap-0.5">
            <AnimatedCounter
              value={Number.isFinite(priceVal) ? priceVal : 0}
              decimals={decimals}
              prefix="₹"
            />
            <span className="text-[11px] font-sans font-bold text-[#404940] dark:text-[#BFC9BD]">
              {unit === 'kg' ? '/kg' : '/qtl'}
            </span>
          </div>
          {isUp ? (
            <div className="inline-flex items-center gap-1 text-[11px] font-bold font-tabular px-2 py-0.5 rounded-full mt-1 bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]">
              <TrendingUp size={12} aria-hidden="true" />
              <span>+{safeChange}%</span>
            </div>
          ) : isDown ? (
            <div className="inline-flex items-center gap-1 text-[11px] font-bold font-tabular px-2 py-0.5 rounded-full mt-1 bg-red-50 dark:bg-red-950/40 text-[#BA1A1A] dark:text-red-400">
              <TrendingDown size={12} aria-hidden="true" />
              <span>{safeChange}%</span>
            </div>
          ) : hasDelta ? (
            <div className="inline-flex items-center gap-1 text-[11px] font-bold font-tabular px-2 py-0.5 rounded-full mt-1 bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]">
              <Minus size={12} aria-hidden="true" />
              <span>Flat</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full mt-1 bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]">
              <Calendar size={10} aria-hidden="true" />
              <span>{item.arrivalDate || 'Today'}</span>
            </div>
          )}
        </div>
      </Tilt3DCard>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="sticky top-0 z-30 bg-[#F7FAF3]/92 dark:bg-[#101410]/92 backdrop-blur-xl border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('live_mandi', 'Live Mandi Rates')}
          subtitle={`${selectedState}${latestDate ? ` • ${latestDate}` : ''}`}
          onBack={() => { navigate(-1); }}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
          rightSlot={
            <button
              type="button"
              onClick={() => loadPrices(selectedState, true)}
              disabled={loading}
              aria-label="Refresh Mandi prices"
              className="w-10 h-10 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          }
        />

        {/* State selector + Search */}
        <div className="px-4 pb-2.5 flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); }}
              placeholder="Search wheat, tomato, mandi..."
              aria-label="Search crop or mandi"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-xs font-medium text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 focus:outline-none focus:border-[#005223]"
            />
          </div>
          <select
            aria-label="Select state"
            value={selectedState}
            onChange={(e) => { setSelectedState(e.target.value); }}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-xs font-bold text-[#005223] dark:text-[#8ED799] focus:outline-none focus:border-[#005223] max-w-[130px]"
          >
            {STATES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>

        {/* Category Section Tabs */}
        <div className="px-4 pb-3 flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all' as FilterTab, label: `All (${filteredPrices.length})` },
            { id: 'crops' as FilterTab, label: `Crops ₹/qtl (${grouped.crops.length})` },
            { id: 'vegetables' as FilterTab, label: `Veg ₹/kg (${grouped.vegetables.length})` },
            { id: 'fruits' as FilterTab, label: `Fruits ₹/kg (${grouped.fruits.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              onClick={() => { setActiveTab(tab.id); }}
              className={`min-h-[34px] px-3.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] shadow-sm'
                  : 'bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-6">
        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="text-sm text-[#404940] dark:text-[#BFC9BD] py-12 ks-depth-card rounded-2xl text-center"
          >
            Loading live {selectedState} Mandi prices...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="text-sm text-[#BA1A1A] dark:text-red-300 py-5 px-4 bg-red-50 dark:bg-red-950/40 rounded-2xl border border-red-200 dark:border-red-900/50 text-center space-y-3"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() => { void loadPrices(selectedState, true); }}
              className="min-h-[40px] px-5 rounded-full bg-[#BA1A1A] text-white text-xs font-bold"
            >
              Retry
            </button>
          </div>
        ) : (
          sectionsToRender.map((cat) => {
            const meta =
              cat === 'crops'
                ? SECTION_META.crops
                : cat === 'vegetables'
                  ? SECTION_META.vegetables
                  : SECTION_META.fruits;
            const Icon = meta.icon;
            const items =
              cat === 'crops'
                ? grouped.crops
                : cat === 'vegetables'
                  ? grouped.vegetables
                  : grouped.fruits;
            const showAllIndiaHint = cat === 'crops' && !isAllIndia && items.length <= 5 && !searchQuery.trim();

            return (
              <section key={cat} className="space-y-3">
                <div className="flex items-center justify-between px-1 gap-2">
                  <h2 className="text-xs font-bold text-[#181D18] dark:text-[#E0E4DC] tracking-wider uppercase flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center shrink-0">
                      <Icon size={15} />
                    </span>
                    <span className="flex items-center gap-1.5">
                      <PulseRadarDot color={cat === 'crops' ? 'gold' : 'emerald'} />
                      {meta.label} ({items.length})
                    </span>
                  </h2>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#ECEFE7] dark:bg-[#1C211C] border border-[#BFC9BD]/70 dark:border-[#404940] text-[#005223] dark:text-[#8ED799] uppercase shrink-0">
                    {meta.unitLabel}
                  </span>
                </div>

                {showAllIndiaHint && (
                  <div className="rounded-2xl p-3.5 bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 border border-[#C4841D]/30 flex items-center justify-between gap-3">
                    <p className="text-[11px] font-medium text-[#714800] dark:text-[#FEB64D] leading-snug">
                      {items.length === 0
                        ? `No grain or crop lots reported in ${selectedState} today.`
                        : `Only ${items.length} crop lot${items.length === 1 ? '' : 's'} reported in ${selectedState} today (${latestDate || 'today'}).`}{' '}
                      See live national rates for Wheat, Paddy, Maize & Mustard.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedState('All India');
                        setActiveTab('crops');
                      }}
                      className="shrink-0 min-h-[34px] px-3 rounded-full bg-[#C4841D] hover:bg-[#A46809] text-white text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                    >
                      <Globe size={12} />
                      <span>All India</span>
                    </button>
                  </div>
                )}

                {items.length > 0 ? (
                  <div className="space-y-3">
                    {items.map((item, idx) => renderCard(item, idx))}
                  </div>
                ) : (
                  <div className="text-xs text-[#404940] dark:text-[#BFC9BD] py-7 px-4 ks-depth-card rounded-2xl text-center">
                    {meta.emptyText}
                  </div>
                )}
              </section>
            );
          })
        )}

        <section className="ks-depth-card p-4 rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase">
              Recorded Expenses
            </h2>
            <button
              type="button"
              onClick={() => { navigate('/finance'); }}
              className="text-xs font-bold text-[#005223] dark:text-[#8ED799] hover:underline"
            >
              Open Finance
            </button>
          </div>
          {expenseData.length > 0 ? (
            <div className="h-48 w-full" aria-label="Recorded expenses bar chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                <BarChart data={expenseData} margin={{ top: 0, right: 0, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#BFC9BD" opacity={0.4} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,82,35,0.06)' }}
                    contentStyle={{
                      backgroundColor: 'var(--color-surface-card)',
                      color: 'var(--color-text)',
                      borderRadius: '12px',
                      border: '1px solid #BFC9BD',
                    }}
                  />
                  <Bar dataKey="value" fill="#C4841D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-[#404940] dark:text-[#BFC9BD] py-6 text-center">
              No expenses recorded yet. Add entries in Finance to see your breakdown.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
