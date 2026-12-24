import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '../components/ScreenHeader';
import { Truck, MapPin, Calendar, Scale, ChevronRight, Star, ShieldCheck, Phone, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { getLocalISODate } from '../lib/date';

interface Vehicle {
  id: string;
  type: string;
  capacity: string;
  driver: string;
  rating: number;
  trips: number;
  eta: string;
  priceEst: string;
  verified: boolean;
}

const MOCK_VEHICLES: Vehicle[] = [
  { id: '1', type: 'Mini Truck (Tata Ace)', capacity: 'Up to 1.5 Tons', driver: 'Ramesh K.', rating: 4.8, trips: 342, eta: '45 mins', priceEst: '₹800 - ₹1,200', verified: true },
  { id: '2', type: 'Pickup Truck (Bolero)', capacity: 'Up to 2.5 Tons', driver: 'Suresh S.', rating: 4.6, trips: 156, eta: '1 hr 15 mins', priceEst: '₹1,500 - ₹2,000', verified: true },
  { id: '3', type: 'Heavy Truck (Eicher)', capacity: 'Up to 5 Tons', driver: 'Baljit Singh', rating: 4.9, trips: 890, eta: '2 hrs', priceEst: '₹3,500 - ₹4,500', verified: true },
];

export function LogisticsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState<'form' | 'results'>('form');

  // Form state
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [date, setDate] = useState('');
  const [weight, setWeight] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (pickup && dropoff && weight) {
      setStep('results');
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <ScreenHeader
        title={t('logistics_title')}
        subtitle="Farm-to-mandi transport"
        onBack={() => step === 'results' ? setStep('form') : navigate(-1)}
      />

      <div className="flex-1 p-4">
        <AnimatePresence mode="wait">
          {step === 'form' ? (
            <motion.div
              key="form"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <div className="bg-[#FFFFFF] dark:bg-[#1C211C] p-5 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940]">
                <h2 className="font-display text-xl text-[#181D18] dark:text-[#E0E4DC] mb-4 flex items-center gap-2">
                  <Truck className="text-[#005223] dark:text-[#8ED799]" size={22} />
                  <span>Book a Vehicle</span>
                </h2>

                <form onSubmit={handleSearch} className="space-y-4">
                  <div>
                    <label htmlFor="log-pickup" className="block text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] mb-1.5">Pickup Location</label>
                    <div className="relative">
                      <MapPin size={18} className="absolute left-3.5 top-3.5 text-[#005223] dark:text-[#8ED799] pointer-events-none" aria-hidden="true" />
                      <input
                        id="log-pickup"
                        required
                        type="text"
                        value={pickup}
                        onChange={e => setPickup(e.target.value)}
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
                        onChange={e => setDropoff(e.target.value)}
                        placeholder="Mandi / Warehouse"
                        className="block w-full min-h-[46px] pl-10 pr-4 bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/60 border border-[#BFC9BD] dark:border-[#404940] rounded-xl focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] text-sm"
                      />
                    </div>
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
                          onChange={e => setDate(e.target.value)}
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
                          onChange={e => setWeight(e.target.value)}
                          className="block w-full min-h-[46px] pl-10 pr-14 font-tabular bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] border border-[#BFC9BD] dark:border-[#404940] rounded-xl text-sm"
                        />
                        <span className="absolute right-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD] text-xs font-bold">Tons</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] mt-2 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white font-bold rounded-xl active:scale-[0.98] transition-all shadow-sm flex items-center justify-center gap-2 text-sm"
                  >
                    <span>Find Available Trucks</span>
                    <ChevronRight size={18} />
                  </button>
                </form>
              </div>

              <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 border border-[#C4841D]/30 p-4 rounded-2xl flex items-start gap-3 text-[#835400] dark:text-[#FEB64D]">
                <ShieldCheck size={22} className="shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-xs uppercase tracking-wider mb-0.5">Secure Transport Guarantee</h4>
                  <p className="text-xs opacity-90">All verified drivers carry basic goods insurance up to ₹50,000 against transit damage.</p>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <div className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] p-4 rounded-2xl flex items-center justify-between text-sm">
                <div className="flex flex-col min-w-0">
                  <span className="text-[10px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD]">Pickup</span>
                  <span className="font-bold text-[#181D18] dark:text-[#E0E4DC] truncate max-w-[130px]">{pickup}</span>
                </div>
                <span className="px-2 text-[#005223] dark:text-[#8ED799] font-bold">→</span>
                <div className="flex flex-col text-right min-w-0">
                  <span className="text-[10px] font-bold uppercase text-[#404940] dark:text-[#BFC9BD]">Drop</span>
                  <span className="font-bold text-[#181D18] dark:text-[#E0E4DC] truncate max-w-[130px]">{dropoff}</span>
                </div>
              </div>

              <div className="bg-[#FEB64D]/20 dark:bg-[#FEB64D]/10 border border-[#C4841D]/35 text-[#835400] dark:text-[#FEB64D] text-xs font-semibold px-4 py-3 rounded-xl">
                Sample estimates shown below. Live driver dispatch is coming soon.
              </div>

              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD] px-1">
                Estimated Vehicle Options ({MOCK_VEHICLES.length})
              </h3>

              {MOCK_VEHICLES.map((v, idx) => (
                <motion.div
                  key={v.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.08 }}
                  className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] rounded-2xl p-4"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h4 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] leading-tight">{v.type}</h4>
                      <p className="text-xs text-[#005223] dark:text-[#8ED799] font-semibold mt-0.5">{v.capacity}</p>
                    </div>
                    <div className="w-10 h-10 bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] rounded-xl flex items-center justify-center">
                      <Truck size={20} />
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 mb-3.5 text-sm">
                    <div className="w-8 h-8 bg-[#ECEFE7] dark:bg-[#272B26] rounded-full flex items-center justify-center font-bold text-xs text-[#181D18] dark:text-[#E0E4DC] uppercase">
                      {v.driver.charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold text-xs text-[#181D18] dark:text-[#E0E4DC] flex items-center gap-1">
                        {v.driver}
                        {v.verified && <ShieldCheck size={13} className="text-[#005223] dark:text-[#8ED799]" />}
                      </p>
                      <div className="flex items-center gap-1 mt-0.5 text-[11px] font-tabular text-[#404940] dark:text-[#BFC9BD]">
                        <Star size={11} className="text-[#C4841D] fill-current" />
                        <span className="font-bold text-[#181D18] dark:text-[#E0E4DC]">{v.rating}</span>
                        <span>({v.trips} trips)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between items-center p-3 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl mb-3.5 gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-[#404940] dark:text-[#BFC9BD]">
                      <Clock size={14} aria-hidden="true" />
                      <span>ETA: <strong className="text-[#181D18] dark:text-[#E0E4DC] font-tabular">{v.eta}</strong></span>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold text-[#404940] dark:text-[#BFC9BD]">Est. Fare</p>
                      <p className="font-display text-base font-tabular text-[#181D18] dark:text-[#E0E4DC]">{v.priceEst}</p>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <button type="button" disabled aria-label="Call driver (coming soon)" className="min-h-[44px] w-12 flex items-center justify-center bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] rounded-xl cursor-not-allowed">
                      <Phone size={18} />
                    </button>
                    <button type="button" disabled className="flex-1 py-3 bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 font-bold rounded-xl cursor-not-allowed">
                      Booking Coming Soon
                    </button>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
