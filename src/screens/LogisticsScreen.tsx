import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '../components/ScreenHeader';
import { Truck, MapPin, Calendar, Scale, ShieldCheck, CheckCircle2, Trash2, AlertCircle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { getLocalISODate } from '../lib/date';
import { useAuth } from '../lib/AuthContext';
import { dbClient } from '../lib/dbClient';
import { PulseRadarDot } from '../components/Motion3D';

interface TransportRequest {
  id: string;
  farmerId?: string;
  farmerName?: string;
  farmerPhone?: string;
  pickup: string;
  dropoff: string;
  date: string;
  weightTons: number;
  vehiclePreference: string;
  status: 'Open' | 'Cancelled' | 'Matched';
  createdAt: string;
}

export function LogisticsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [requests, setRequests] = useState<TransportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const [pickup, setPickup] = useState(user?.village || '');
  const [dropoff, setDropoff] = useState('');
  const [date, setDate] = useState(getLocalISODate());
  const [weight, setWeight] = useState('');
  const [vehiclePreference, setVehiclePreference] = useState('Mini Truck (1–1.5 Tons)');

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    const unsub = dbClient.subscribe(
      'transport_requests',
      [{ field: 'farmerId', op: '==', value: user.uid }],
      (items) => {
        const sorted = [...(Array.isArray(items) ? items : [])].sort((a, b) =>
          String((b as { createdAt?: unknown }).createdAt || '').localeCompare(
            String((a as { createdAt?: unknown }).createdAt || '')
          )
        );
        setRequests(sorted as TransportRequest[]);
        setLoading(false);
      }
    );
    return () => { unsub(); };
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    const weightNum = parseFloat(weight);
    if (!pickup.trim() || !dropoff.trim() || !Number.isFinite(weightNum) || weightNum <= 0) {
      setNotice({ text: 'Please enter pickup, drop-off, and a valid load weight.', isError: true });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      await dbClient.add('transport_requests', {
        farmerId: user.uid,
        farmerName: user.name || 'Farmer',
        farmerPhone: user.phone || '',
        pickup: pickup.trim(),
        dropoff: dropoff.trim(),
        date: date || getLocalISODate(),
        weightTons: weightNum,
        vehiclePreference,
        status: 'Open',
        createdAt: new Date().toISOString(),
      });
      setDropoff('');
      setWeight('');
      setNotice({ text: 'Transport request saved to your account.' });
    } catch {
      setNotice({ text: 'Could not save transport request. Please try again.', isError: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await dbClient.delete('transport_requests', id);
    } catch {
      setNotice({ text: 'Could not remove request.', isError: true });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title={t('logistics_title')}
        subtitle="Real farm-to-mandi requests"
        onBack={() => { navigate(-1); }}
      />

      <div className="flex-1 p-4 space-y-5">
        {notice && (
          <div
            role={notice.isError ? 'alert' : 'status'}
            className={`flex items-center gap-2 text-xs font-semibold px-4 py-3 rounded-2xl border ${
              notice.isError
                ? 'bg-red-50 text-[#BA1A1A] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50'
                : 'bg-[#236B38]/10 text-[#005223] border-[#236B38]/25 dark:bg-[#8ED799]/10 dark:text-[#8ED799] dark:border-[#8ED799]/30'
            }`}
          >
            {notice.isError ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="ks-depth-card p-5 rounded-3xl">
          <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC] mb-4 flex items-center gap-2">
            <Truck className="text-[#005223] dark:text-[#8ED799]" size={22} />
            <span>Post Transport Request</span>
          </h2>

          <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-4">
            <div>
              <label htmlFor="log-pickup" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Pickup Location</label>
              <div className="relative">
                <MapPin size={18} className="absolute left-3.5 top-3.5 text-[#005223] dark:text-[#8ED799] pointer-events-none" aria-hidden="true" />
                <input
                  id="log-pickup"
                  required
                  type="text"
                  value={pickup}
                  onChange={e => { setPickup(e.target.value); }}
                  placeholder="Farm address / Village"
                  className="block w-full min-h-[46px] pl-10 pr-4 bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/60 border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="log-dropoff" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Drop-off Location</label>
              <div className="relative">
                <MapPin size={18} className="absolute left-3.5 top-3.5 text-[#BA1A1A] dark:text-red-400 pointer-events-none" aria-hidden="true" />
                <input
                  id="log-dropoff"
                  required
                  type="text"
                  value={dropoff}
                  onChange={e => { setDropoff(e.target.value); }}
                  placeholder="Mandi / Warehouse"
                  className="block w-full min-h-[46px] pl-10 pr-4 bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/60 border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="log-vehicle" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Vehicle Type</label>
              <select
                id="log-vehicle"
                value={vehiclePreference}
                onChange={e => { setVehiclePreference(e.target.value); }}
                className="w-full min-h-[46px] px-3.5 bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm"
              >
                <option>Mini Truck (1–1.5 Tons)</option>
                <option>Tractor Trolley (2–3 Tons)</option>
                <option>Pickup Truck (2.5 Tons)</option>
                <option>Heavy Truck (5+ Tons)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="log-date" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Date</label>
                <div className="relative">
                  <Calendar size={18} className="absolute left-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" aria-hidden="true" />
                  <input
                    id="log-date"
                    required
                    min={getLocalISODate()}
                    type="date"
                    value={date}
                    onChange={e => { setDate(e.target.value); }}
                    className="block w-full min-h-[46px] pl-10 pr-3 bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm text-[#181D18] dark:text-[#E0E4DC] [&::-webkit-calendar-picker-indicator]:dark:invert"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="log-weight" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Est. Weight</label>
                <div className="relative">
                  <Scale size={18} className="absolute left-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] pointer-events-none" aria-hidden="true" />
                  <input
                    id="log-weight"
                    required
                    type="number"
                    min="0.1"
                    step="0.1"
                    placeholder="1.5"
                    value={weight}
                    onChange={e => { setWeight(e.target.value); }}
                    className="block w-full min-h-[46px] pl-10 pr-14 font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm"
                  />
                  <span className="absolute right-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] text-xs font-bold">Tons</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] mt-1 bg-gradient-to-r from-[#005223] to-[#236B38] dark:from-[#8ED799] dark:to-[#56B868] text-white dark:text-[#003916] font-bold rounded-xl active:scale-[0.98] transition-all shadow-sm flex items-center justify-center gap-2 text-sm disabled:opacity-60 ks-shimmer"
            >
              {submitting ? <Loader2 size={18} className="animate-spin" /> : <Truck size={18} />}
              <span>{submitting ? 'Saving Request...' : 'Post Live Request'}</span>
            </button>
          </form>
        </div>

        <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 border border-[#C4841D]/30 p-4 rounded-2xl flex items-start gap-3 text-[#835400] dark:text-[#FEB64D]">
          <ShieldCheck size={20} className="shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">
            Your requests are stored live in your account. Sample/fake driver estimates have been removed — only verified partner fleets will appear here once connected.
          </p>
        </div>

        {/* Live Saved Requests */}
        <section className="space-y-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] px-1">
            My Active Requests ({requests.length})
          </h3>

          {loading ? (
            <div className="ks-depth-card rounded-2xl p-8 text-center text-sm text-[#404940] dark:text-[#BFC9BD] flex flex-col items-center gap-2">
              <Loader2 size={22} className="animate-spin text-[#005223] dark:text-[#8ED799]" />
              <span>Loading requests...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-dashed border-[#BFC9BD] dark:border-[#404940] rounded-3xl p-8 text-center">
              <Truck size={32} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2" />
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No transport requests yet</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">Post your pickup &amp; mandi details above to save a real request.</p>
            </div>
          ) : (
            requests.map((req) => (
              <motion.div
                key={req.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="ks-depth-card rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] truncate">
                      {req.pickup} → {req.dropoff}
                    </div>
                    <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                      {req.vehiclePreference} • <span className="font-tabular font-semibold">{req.weightTons} Tons</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete request"
                    onClick={() => { void handleDelete(req.id); }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] shrink-0"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#BFC9BD]/40 dark:border-[#404940] text-xs">
                  <span className="font-tabular text-[#404940] dark:text-[#BFC9BD] inline-flex items-center gap-1">
                    <Calendar size={12} /> {req.date}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] font-bold text-[10px] uppercase">
                    <PulseRadarDot color="emerald" /> {req.status || 'Open'}
                  </span>
                </div>
              </motion.div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
