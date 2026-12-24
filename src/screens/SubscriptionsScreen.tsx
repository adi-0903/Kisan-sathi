import { useState, useEffect, useRef } from 'react';
import { Package, Calendar, CheckCircle, Leaf, ShieldCheck, Truck, Milk, Heart, Sprout, AlertCircle, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { dbClient } from '../lib/dbClient';
import { useAuth } from '../lib/AuthContext';
import { useGlobalSyncState } from '../lib/store';
import { AmbientParticles } from '../components/Motion3D';

interface SubscriptionItem {
  id: string;
  planId?: string;
  title: string;
  price?: number;
  interval?: string;
  status?: string;
  type?: 'Plan' | 'Sponsorship';
  assetType?: 'Crop' | 'Cow';
  assetId?: string;
  nextDelivery?: string;
}

interface PlanOption {
  id: string;
  title: string;
  desc: string;
  price: number;
  interval: string;
  icon: typeof Package;
  accentCorner: string;
  iconWrap: string;
}

const PLANS: PlanOption[] = [
  {
    id: 'p1',
    title: 'Monthly Subscription',
    desc: 'Order up to 15 quintal of fresh farm produce directly from farmers.',
    price: 1999,
    interval: 'month',
    icon: Package,
    accentCorner: 'bg-emerald-500/10',
    iconWrap: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800',
  },
  {
    id: 'p2',
    title: 'Yearly Subscription',
    desc: 'Order up to 30 quintal of fresh farm produce throughout the entire year.',
    price: 19999,
    interval: 'year',
    icon: Calendar,
    accentCorner: 'bg-blue-500/10',
    iconWrap: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-800',
  },
];

import type { CropRecord, CattleRecord } from '../lib/models';

export function SubscriptionsScreen() {
  const [activeTab, setActiveTab] = useState<'plans' | 'active' | 'sponsorships'>('plans');
  const [mySubs, setMySubs] = useState<SubscriptionItem[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { user } = useAuth();

  const [allCrops] = useGlobalSyncState<CropRecord[]>('_ks_crops', []);
  const [allCattle] = useGlobalSyncState<CattleRecord[]>('_ks_cattle', []);

  const availableCrops = allCrops.filter((c) => c.isSponsored);
  const availableCattle = allCattle.filter((c) => c.isSponsored);

  const showNotice = (text: string, isError = false) => {
    setNotice({ text, isError });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => { setNotice(null); }, 3500);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setLoadingSubs(false);
      return;
    }
    const unsub = dbClient.subscribe('subscriptions', [{ field: 'consumerId', op: '==', value: user.uid }], (items) => {
      setMySubs(Array.isArray(items) ? items : []);
      setLoadingSubs(false);
    });
    return () => { unsub(); };
  }, [user]);

  const handleSubscribe = async (plan: PlanOption) => {
    if (!user || submittingId) return;
    if (mySubs.some((s) => s.planId === plan.id && s.status === 'Active')) {
      showNotice('You already have this plan active.', true);
      return;
    }
    setSubmittingId(plan.id);
    try {
      await dbClient.add('subscriptions', {
        consumerId: user.uid,
        planId: plan.id,
        title: plan.title,
        price: plan.price,
        interval: plan.interval,
        status: 'Active',
        type: 'Plan',
        nextDelivery: new Date(Date.now() + 86400000 * 2).toISOString(),
        createdAt: new Date().toISOString(),
      });
      showNotice('Subscribed successfully!');
      setActiveTab('active');
    } catch {
      showNotice('Failed to subscribe. Please try again.', true);
    } finally {
      setSubmittingId(null);
    }
  };

  const handleSponsor = async (asset: CropRecord | CattleRecord, type: 'Crop' | 'Cow') => {
    if (!user || submittingId) return;
    if (mySubs.some((s) => s.assetId === asset.id && s.status === 'Active')) {
      showNotice(`You have already adopted this ${type.toLowerCase()}.`, true);
      return;
    }
    setSubmittingId(String(asset.id));
    try {
      await dbClient.add('subscriptions', {
        consumerId: user.uid,
        planId: asset.id,
        title: `Adopted ${type}: ${asset.name || asset.breed || 'Asset'}`,
        price: Number(asset.sponsorshipPrice) || 0,
        interval: type === 'Cow' ? 'year' : 'season',
        status: 'Active',
        type: 'Sponsorship',
        assetType: type,
        assetId: asset.id,
        nextDelivery: new Date(Date.now() + 86400000 * 7).toISOString(),
        createdAt: new Date().toISOString(),
      });
      showNotice(`Adopted ${type} successfully!`);
      setActiveTab('active');
    } catch {
      showNotice('Failed to complete sponsorship. Please try again.', true);
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-28">
      <header className="ks-aurora-hero text-white rounded-b-[30px] overflow-hidden relative px-5 pt-safe pb-6 shadow-md">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-50" />
        <AmbientParticles count={8} />
        <div className="pointer-events-none absolute -top-8 -right-8 w-36 h-36 bg-[#FEB64D]/22 rounded-full blur-2xl ks-float-slow" />
        <div className="relative z-10 pt-3">
          <span className="inline-block text-[10px] uppercase font-bold tracking-wider text-[#FEB64D] bg-[#FEB64D]/15 border border-[#FEB64D]/30 px-2.5 py-1 rounded-full">
            Auto-Deliveries
          </span>
          <h1 className="font-display text-2xl tracking-tight mt-2.5">Farm Subscriptions</h1>
          <p className="text-xs text-emerald-100 mt-1 opacity-90">
            Set it and forget it. Pure farm essentials delivered on schedule.
          </p>

          <div role="tablist" aria-label="Subscription sections" className="flex bg-black/15 backdrop-blur-md rounded-2xl p-1 mt-5 border border-white/10 shadow-inner">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'plans'}
              onClick={() => { setActiveTab('plans'); }}
              className={`flex-1 py-2.5 text-xs font-black rounded-xl transition-all ${
                activeTab === 'plans' ? 'bg-white text-emerald-900 shadow-md' : 'text-emerald-100 hover:text-white'
              }`}
            >
              Plans
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sponsorships'}
              onClick={() => { setActiveTab('sponsorships'); }}
              className={`flex-1 py-2.5 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1 ${
                activeTab === 'sponsorships'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <Heart size={12} aria-hidden="true" /> Adopt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'active'}
              onClick={() => { setActiveTab('active'); }}
              className={`flex-1 py-2.5 text-xs font-black rounded-xl transition-all ${
                activeTab === 'active' ? 'bg-white text-emerald-900 shadow-md' : 'text-emerald-100 hover:text-white'
              }`}
            >
              Active ({mySubs.length})
            </button>
          </div>
        </div>
      </header>

      <main className="p-4 space-y-4">
        {notice && (
          <div
            role={notice.isError ? 'alert' : 'status'}
            className={`flex items-center gap-2 text-xs font-bold px-3.5 py-2.5 rounded-2xl border ${
              notice.isError
                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
            }`}
          >
            {notice.isError ? <AlertCircle size={15} /> : <CheckCircle size={15} />}
            <span>{notice.text}</span>
          </div>
        )}

        {activeTab === 'plans' ? (
          <div className="space-y-4">
            {PLANS.map((plan, idx) => {
              const Icon = plan.icon;
              const isActivePlan = mySubs.some((s) => s.planId === plan.id && s.status === 'Active');
              const isBusy = submittingId === plan.id;
              return (
                <motion.div
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.06 }}
                  key={plan.id}
                  className="bg-white dark:bg-gray-800 rounded-3xl p-5 shadow-xs border border-gray-100 dark:border-gray-700 relative overflow-hidden"
                >
                  <div className={`absolute top-0 right-0 w-24 h-24 rounded-bl-[100px] ${plan.accentCorner}`} />
                  <div className="relative z-10">
                    <div className="flex items-center space-x-3 mb-3">
                      <div className={`p-3 rounded-2xl border ${plan.iconWrap}`}>
                        <Icon size={24} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg leading-tight truncate">{plan.title}</h2>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 font-bold tracking-wide uppercase mt-0.5">
                          <ShieldCheck size={10} className="inline mr-1 text-emerald-500" aria-hidden="true" />
                          Direct From Farmers
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 mb-4 font-medium leading-relaxed">{plan.desc}</p>
                    <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-700">
                      <div className="text-xl font-black text-emerald-700 dark:text-emerald-400">
                        ₹{plan.price.toLocaleString('en-IN')}
                        <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400 ml-0.5">/{plan.interval}</span>
                      </div>
                      <button
                        type="button"
                        disabled={isActivePlan || isBusy}
                        onClick={() => handleSubscribe(plan)}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white disabled:text-gray-500 px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-colors"
                      >
                        {isActivePlan ? 'Active' : isBusy ? 'Saving...' : 'Subscribe'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : activeTab === 'sponsorships' ? (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-gradient-to-tr from-amber-100 to-orange-50 dark:from-amber-950/50 dark:to-orange-950/40 rounded-3xl p-5 border border-amber-200 dark:border-amber-800">
              <h2 className="text-lg font-black text-amber-900 dark:text-amber-200 leading-tight">Direct Farm Sponsorships</h2>
              <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1.5 font-medium leading-relaxed">
                Sponsor a dairy cow or seasonal crop to partner directly with local farmers and receive harvest shares.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-1.5">
                <Milk size={16} className="text-blue-500" aria-hidden="true" /> Sponsor a Cow
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {availableCattle.map((cow, idx) => (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: Math.min(idx * 0.05, 0.25) }}
                    key={cow.id}
                    className="bg-white dark:bg-gray-800 p-3 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700 relative overflow-hidden"
                  >
                    <span className="absolute top-2 right-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded">
                      {cow.status || 'Active'}
                    </span>
                    <div className="w-10 h-10 bg-blue-50 dark:bg-blue-950/60 rounded-full flex items-center justify-center text-blue-600 dark:text-blue-400 mb-2 border border-blue-100 dark:border-blue-800">
                      <Milk size={20} aria-hidden="true" />
                    </div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm truncate">Tag #{cow.id}</h4>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 mb-2 truncate">{cow.breed || 'Dairy Cattle'}</p>
                    <div className="text-sm font-black text-amber-700 dark:text-amber-400 mb-2">
                      ₹{(Number(cow.sponsorshipPrice) || 0).toLocaleString('en-IN')}
                      <span className="text-[9px] font-normal text-gray-500 dark:text-gray-400 ml-0.5">/yr</span>
                    </div>
                    <button
                      type="button"
                      disabled={submittingId === String(cow.id)}
                      onClick={() => { void handleSponsor(cow, 'Cow'); }}
                      className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-[10px] py-2 rounded-lg transition-all active:scale-95 disabled:opacity-50"
                    >
                      Adopt Cow
                    </button>
                  </motion.div>
                ))}
                {availableCattle.length === 0 && (
                  <div className="col-span-2 text-center text-xs text-gray-500 dark:text-gray-400 py-6 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                    No cows currently available for adoption.
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-black text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-1.5">
                <Sprout size={16} className="text-green-500" aria-hidden="true" /> Adopt a Crop / Tree
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {availableCrops.map((crop, idx) => (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: Math.min(idx * 0.05, 0.25) }}
                    key={crop.id}
                    className="bg-white dark:bg-gray-800 p-3 rounded-2xl shadow-xs border border-gray-100 dark:border-gray-700 relative overflow-hidden"
                  >
                    <span className="absolute top-2 right-2 bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded">
                      {crop.health || 'Healthy'}
                    </span>
                    <div className="w-10 h-10 bg-green-50 dark:bg-green-950/60 rounded-full flex items-center justify-center text-green-600 dark:text-green-400 mb-2 border border-green-100 dark:border-green-800">
                      <Leaf size={20} aria-hidden="true" />
                    </div>
                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm truncate">{crop.name || 'Crop'}</h4>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 mb-2 truncate">{crop.variety || 'Seasonal'}</p>
                    <div className="text-sm font-black text-amber-700 dark:text-amber-400 mb-2">
                      ₹{(Number(crop.sponsorshipPrice) || 0).toLocaleString('en-IN')}
                      <span className="text-[9px] font-normal text-gray-500 dark:text-gray-400 ml-0.5">/season</span>
                    </div>
                    <button
                      type="button"
                      disabled={submittingId === String(crop.id)}
                      onClick={() => handleSponsor(crop, 'Crop')}
                      className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-[10px] py-2 rounded-lg transition-all active:scale-95 disabled:opacity-50"
                    >
                      Adopt Crop
                    </button>
                  </motion.div>
                ))}
                {availableCrops.length === 0 && (
                  <div className="col-span-2 text-center text-xs text-gray-500 dark:text-gray-400 py-6 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                    No crops currently available for adoption.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : loadingSubs ? (
          <div className="py-16 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 gap-2">
            <Loader2 size={28} className="animate-spin text-emerald-600" />
            <span className="text-sm">Loading subscriptions...</span>
          </div>
        ) : mySubs.length === 0 ? (
          <div className="text-center py-14 bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 p-6 shadow-xs">
            <Calendar size={44} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" aria-hidden="true" />
            <h2 className="font-bold text-gray-900 dark:text-gray-100">No Active Subscriptions</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-6 leading-relaxed">
              You haven&apos;t subscribed to any regular farm deliveries yet.
            </p>
            <button
              type="button"
              onClick={() => { setActiveTab('plans'); }}
              className="inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-5 py-2.5 rounded-2xl font-black text-xs border border-emerald-200 dark:border-emerald-800"
            >
              Browse Plans
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {mySubs.map((sub) => {
              const nextDate =
                sub.nextDelivery && !Number.isNaN(new Date(sub.nextDelivery).getTime())
                  ? new Date(sub.nextDelivery).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })
                  : 'Scheduled';
              if (sub.type === 'Sponsorship') {
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={sub.id}
                    className="bg-white dark:bg-gray-800 rounded-3xl shadow-xs border-2 border-amber-300 dark:border-amber-700 relative overflow-hidden"
                  >
                    <div className="bg-gradient-to-r from-amber-500 to-orange-500 p-3 flex justify-between items-center text-white gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Heart size={16} fill="white" className="shrink-0" aria-hidden="true" />
                        <span className="font-black text-sm truncate">{sub.title}</span>
                      </div>
                      <span className="bg-white/20 text-white text-[9px] font-black uppercase px-2 py-1 rounded-full shrink-0 flex items-center gap-1">
                        <CheckCircle size={10} /> {sub.status || 'Active'}
                      </span>
                    </div>

                    <div className="p-5">
                      <div className="flex items-center justify-between mb-4">
                        <div className="text-xl font-black text-amber-900 dark:text-amber-300">
                          ₹{(Number(sub.price) || 0).toLocaleString('en-IN')}
                          <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400 ml-0.5">/{sub.interval}</span>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-gray-500 dark:text-gray-400 font-bold uppercase">Asset ID</div>
                          <div className="text-xs font-black text-gray-900 dark:text-gray-100">#{sub.assetId || 'N/A'}</div>
                        </div>
                      </div>

                      <div className="bg-orange-50 dark:bg-orange-950/30 rounded-2xl p-3 border border-orange-100 dark:border-orange-900 flex items-center gap-3">
                        <div className="w-10 h-10 bg-white dark:bg-gray-800 rounded-full flex items-center justify-center shadow-xs text-orange-600 dark:text-orange-400 border border-orange-100 dark:border-orange-800 shrink-0">
                          <Truck size={18} aria-hidden="true" />
                        </div>
                        <div>
                          <div className="text-[10px] text-orange-800 dark:text-orange-300 font-bold uppercase tracking-wider">
                            Next Harvest Share
                          </div>
                          <div className="text-xs font-black text-gray-900 dark:text-gray-100 mt-0.5">{nextDate}</div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              }

              return (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={sub.id}
                  className="bg-white dark:bg-gray-800 rounded-3xl p-5 shadow-xs border border-emerald-200 dark:border-emerald-800 relative overflow-hidden"
                >
                  <span className="absolute top-4 right-4 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[9px] font-black uppercase px-2 py-1 rounded-full flex items-center gap-1">
                    <CheckCircle size={10} /> {sub.status || 'Active'}
                  </span>
                  <h3 className="font-bold text-gray-900 dark:text-gray-100 text-lg pr-20 truncate">{sub.title}</h3>
                  <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 mb-4">
                    ₹{(Number(sub.price) || 0).toLocaleString('en-IN')}
                    <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400 ml-0.5">/{sub.interval}</span>
                  </div>

                  <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl p-3 border border-emerald-100 dark:border-emerald-900 flex items-center gap-3">
                    <div className="w-10 h-10 bg-white dark:bg-gray-800 rounded-full flex items-center justify-center shadow-xs text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Truck size={18} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Next Delivery</div>
                      <div className="text-xs font-black text-gray-900 dark:text-gray-100 mt-0.5">{nextDate}</div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
