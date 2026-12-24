import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchMarketPrices } from '../lib/api';
import { useSyncState } from '../lib/store';
import { useAuth } from '../lib/AuthContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { TrendingUp, TrendingDown, Minus, MapPin, RefreshCw, Search, Calendar } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Tilt3DCard, AnimatedCounter, PulseRadarDot } from '../components/Motion3D';

interface MarketItem {
  crop: string;
  today: number;
  minPrice?: number;
  maxPrice?: number;
  yesterday?: number | null;
  change?: number | null;
  mandi: string;
  district?: string;
  state?: string;
  variety?: string;
  grade?: string;
  arrivalDate?: string;
  isSample?: boolean;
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

export function MarketScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const defaultState = STATES.includes(user?.state || '') ? (user?.state as string) : 'Punjab';

  const [selectedState, setSelectedState] = useState(defaultState);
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
        item.variety?.toLowerCase().includes(q)
    );
  }, [prices, searchQuery]);

  const expenseData = useMemo(() => {
    const grouped: Record<string, number> = {};
    (finances || []).forEach((entry) => {
      if (entry?.type !== 'expense') return;
      const amt = Number(entry.amount) || 0;
      if (amt <= 0) return;
      const label = (entry.category || 'Other').trim().slice(0, 14);
      grouped[label] = (grouped[label] || 0) + amt;
    });
    return Object.entries(grouped)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [finances]);

  const latestDate = prices.find((p) => p.arrivalDate)?.arrivalDate;
  const isSampleData = prices.length > 0 && prices.every((p) => p.isSample);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="sticky top-0 z-30 bg-[#F7FAF3]/92 dark:bg-[#101410]/92 backdrop-blur-xl border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('live_mandi', 'Live Mandi Rates')}
          subtitle={`${selectedState}${latestDate ? ` • ${latestDate}` : ''}`}
          onBack={() => navigate(-1)}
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
        <div className="px-4 pb-3 flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search crop or mandi..."
              aria-label="Search crop or mandi"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-xs font-medium text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 focus:outline-none focus:border-[#005223]"
            />
          </div>
          <select
            aria-label="Select state"
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-xs font-bold text-[#005223] dark:text-[#8ED799] focus:outline-none focus:border-[#005223] max-w-[130px]"
          >
            {STATES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {isSampleData && (
          <div className="bg-[#FEB64D]/20 dark:bg-[#FEB64D]/10 border border-[#C4841D]/35 text-[#835400] dark:text-[#FEB64D] text-xs font-semibold px-4 py-2.5 rounded-2xl">
            Showing sample rates — configure `DATAGOVIN_API_KEY` on the server for live Agmarknet prices.
          </div>
        )}

        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase flex items-center gap-1.5">
              <PulseRadarDot color={isSampleData ? 'gold' : 'emerald'} />
              <span>{isSampleData ? 'Sample' : 'Live'} Mandi Prices ({filteredPrices.length})</span>
            </h2>
            <span className="text-[10px] font-bold text-[#404940] dark:text-[#BFC9BD] uppercase">₹ / Quintal</span>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div
                role="status"
                aria-live="polite"
                className="text-sm text-[#404940] dark:text-[#BFC9BD] py-10 ks-depth-card rounded-2xl text-center"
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
                  onClick={() => loadPrices(selectedState, true)}
                  className="min-h-[40px] px-5 rounded-full bg-[#BA1A1A] text-white text-xs font-bold"
                >
                  Retry
                </button>
              </div>
            ) : filteredPrices.length > 0 ? (
              filteredPrices.map((item, idx) => {
                const hasDelta = typeof item.change === 'number' && Number.isFinite(item.change);
                const safeChange = hasDelta ? (item.change as number) : 0;
                const isUp = hasDelta && safeChange > 0;
                const isDown = hasDelta && safeChange < 0;
                const priceVal = Number(item.today ?? 0);
                const hasRange =
                  typeof item.minPrice === 'number' &&
                  typeof item.maxPrice === 'number' &&
                  item.maxPrice > item.minPrice;
                const metaLabel = [item.variety, item.grade].filter(Boolean).join(' • ');

                return (
                  <Tilt3DCard
                    key={`${item.crop}-${item.mandi}-${item.variety || ''}-${item.grade || ''}-${idx}`}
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
                        <span className="truncate">
                          {item.mandi}{item.district ? `, ${item.district}` : ''}
                        </span>
                      </div>
                      {hasRange && (
                        <p className="text-[10px] font-tabular text-[#404940] dark:text-[#BFC9BD] mt-1">
                          Range: ₹{item.minPrice?.toLocaleString('en-IN')} – ₹{item.maxPrice?.toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC]">
                        <AnimatedCounter value={Number.isFinite(priceVal) ? priceVal : 0} prefix="₹" />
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
              })
            ) : (
              <div className="text-sm text-[#404940] dark:text-[#BFC9BD] py-10 ks-depth-card rounded-2xl text-center">
                No Mandi prices found for this filter.
              </div>
            )}
          </div>
        </section>

        <section className="ks-depth-card p-4 rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase">
              Recorded Expenses
            </h2>
            <button
              type="button"
              onClick={() => navigate('/finance')}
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
