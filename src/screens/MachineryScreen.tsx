import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '../components/ScreenHeader';
import { Tractor, MapPin, Search, Star, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

type Equipment = {
  id: string;
  name: string;
  type: string;
  owner: string;
  pricePerHour: number;
  location: string;
  distance: string;
  rating: number;
  image: string;
  available: boolean;
};

const EQUIPMENT_LIST: Equipment[] = [];

export function MachineryScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  const filtered = EQUIPMENT_LIST.filter(
    (eq) =>
      (filter === 'All' || eq.type === filter) &&
      eq.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <div className="bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md sticky top-0 z-30 border-b border-[#BFC9BD]/70 dark:border-[#404940]">
        <ScreenHeader
          title={t('machinery_title')}
          subtitle="Peer-to-peer farm equipment"
          onBack={() => { navigate(-1); }}
          sticky={false}
          className="border-b-0 bg-transparent dark:bg-transparent backdrop-blur-none"
        />

        <div className="px-4 pb-3.5 space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-3.5 text-[#404940] dark:text-[#BFC9BD]" size={18} aria-hidden="true" />
            <input
              type="text"
              aria-label="Search tractors, harvesters, or drones"
              value={search}
              onChange={(e) => { setSearch(e.target.value); }}
              placeholder="Search tractors, harvesters, drones..."
              className="w-full min-h-[46px] bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] rounded-xl pl-10 pr-4 text-sm focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] focus:outline-none text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {['All', 'Tractor', 'Harvester', 'Drone', 'Implement'].map((cat) => (
              <button
                type="button"
                key={cat}
                aria-pressed={filter === cat}
                onClick={() => { setFilter(cat); }}
                className={`whitespace-nowrap min-h-[36px] px-4 rounded-full text-xs font-bold transition-all ${
                  filter === cat
                    ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]'
                    : 'bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="p-4 space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-dashed border-[#BFC9BD] dark:border-[#404940] rounded-3xl py-14 px-6 text-center">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#FEB64D]/20 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center">
              <Tractor size={28} aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC]">No machinery listed yet</h2>
            <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1 max-w-xs mx-auto">
              Nearby tractors, harvesters, and drones available for rent will appear here once listed by local owners.
            </p>
          </div>
        ) : (
          filtered.map((eq) => (
            <motion.div
              key={eq.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden flex flex-col"
            >
              <div className="h-40 relative bg-[#ECEFE7] dark:bg-[#272B26]">
                <img src={eq.image} alt={eq.name} className="w-full h-full object-cover" />
                <div className="absolute top-3 left-3 bg-[#101410]/70 backdrop-blur-sm text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
                  {eq.type}
                </div>
                <div
                  className={`absolute top-3 right-3 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                    eq.available ? 'bg-[#005223] text-white' : 'bg-[#BA1A1A] text-white'
                  }`}
                >
                  {eq.available ? 'Available' : 'Rented'}
                </div>
              </div>

              <div className="p-4">
                <div className="flex justify-between items-start gap-2 mb-2">
                  <h3 className="font-display text-lg text-[#181D18] dark:text-[#E0E4DC] leading-tight">{eq.name}</h3>
                  <div className="flex items-center text-xs font-bold font-tabular text-[#835400] dark:text-[#FEB64D] bg-[#FEB64D]/20 px-2 py-0.5 rounded-full shrink-0">
                    <Star size={12} className="mr-1 fill-current" aria-hidden="true" />
                    {eq.rating}
                  </div>
                </div>

                <div className="space-y-1 mb-4 text-xs text-[#404940] dark:text-[#BFC9BD]">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={13} className="text-[#005223] dark:text-[#8ED799]" aria-hidden="true" />
                    <span>{eq.location} ({eq.distance})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <User size={13} aria-hidden="true" />
                    <span>Owner: {eq.owner}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3.5 border-t border-[#BFC9BD]/50 dark:border-[#404940]">
                  <div>
                    <span className="font-display text-xl font-tabular text-[#181D18] dark:text-[#E0E4DC]">₹{eq.pricePerHour.toLocaleString('en-IN')}</span>
                    <span className="text-[#835400] dark:text-[#FEB64D] font-semibold text-xs"> / hr</span>
                  </div>
                  <button
                    type="button"
                    disabled
                    className="min-h-[40px] px-5 rounded-xl font-bold text-xs bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD] cursor-not-allowed"
                  >
                    Booking Soon
                  </button>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </main>
    </div>
  );
}
