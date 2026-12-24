import { useState, useEffect } from 'react';
import { dbClient } from '../lib/dbClient';
import { MapPin, ShieldCheck, Leaf, Search, Star, Phone, Loader2, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { AmbientParticles, Tilt3DCard } from '../components/Motion3D';

interface Farmer {
  id?: string;
  uid?: string;
  name?: string;
  village?: string;
  district?: string;
  state?: string;
  phone?: string;
  landSize?: string | number;
  certified?: boolean;
  rating?: number | string;
}

export function FarmerDirectoryScreen() {
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsub = dbClient.subscribe('users', [{ field: 'role', op: '!=', value: 'consumer' }], (items) => {
      setFarmers(Array.isArray(items) ? items : []);
      setLoading(false);
    });
    return () => { unsub(); };
  }, []);

  const q = searchQuery.trim().toLowerCase();
  const filteredFarmers = farmers.filter((f) => {
    if (!q) return true;
    return (
      f.name?.toLowerCase().includes(q) ||
      f.village?.toLowerCase().includes(q) ||
      f.district?.toLowerCase().includes(q) ||
      f.state?.toLowerCase().includes(q)
    );
  });

  const handleContact = (farmer: Farmer) => {
    const cleaned = (farmer.phone || '').replace(/\D/g, '');
    if (/^\d{10,15}$/.test(cleaned)) {
      const normalized = cleaned.length === 10 ? `91${cleaned}` : cleaned;
      const anchor = document.createElement('a');
      anchor.href = `tel:+${normalized}`;
      anchor.click();
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24">
      <header className="relative overflow-hidden ks-aurora-hero text-white rounded-b-[30px] px-5 pt-safe pb-6 shadow-md">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-50" />
        <AmbientParticles count={8} />
        <div className="pointer-events-none absolute -top-8 -right-8 w-36 h-36 bg-[#FEB64D]/22 rounded-full blur-2xl ks-float-slow" />
        <div className="relative z-10 pt-3">
          <span className="inline-block text-[10px] uppercase font-bold tracking-wider text-[#FEB64D] bg-[#FEB64D]/15 border border-[#FEB64D]/30 px-2.5 py-1 rounded-full">
            Verified Community
          </span>
          <h1 className="font-display text-2xl tracking-tight mt-2.5">Local Producers</h1>
          <p className="text-xs text-[#E0E4DC]/90 mt-1">
            Connect directly with farmers selling fresh produce nearby.
          </p>
        </div>
      </header>

      <main className="p-4 space-y-4">
        <div className="relative">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#404940] dark:text-[#BFC9BD]" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search farmers by name, village, or district"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); }}
            placeholder="Search farmers by name, village, or district..."
            className="w-full min-h-[46px] bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD] dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] placeholder:text-[#404940]/70 dark:placeholder:text-[#BFC9BD]/70 rounded-xl pl-10 pr-4 text-sm font-medium outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
          />
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-[#404940] dark:text-[#BFC9BD] gap-2">
            <Loader2 size={28} className="animate-spin text-[#005223] dark:text-[#8ED799]" />
            <span className="text-sm font-medium">Loading farmers...</span>
          </div>
        ) : filteredFarmers.length === 0 ? (
          <div className="py-14 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940] text-center">
            <Users size={36} className="mx-auto text-[#404940] dark:text-[#BFC9BD] mb-2.5" aria-hidden="true" />
            <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">No farmers found</p>
            <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">
              {searchQuery ? 'Try searching with a different name or district.' : 'Local producers will appear here once registered.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredFarmers.map((farmer, idx) => {
              const hasPhone = (farmer.phone || '').replace(/\D/g, '').length >= 10;
              const location = [farmer.village, farmer.district].filter(Boolean).join(', ') || 'Local Region';
              return (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.3) }}
                  key={farmer.id || farmer.uid || `${farmer.name}_${idx}`}
                >
                <Tilt3DCard maxTilt={5} className="ks-depth-card rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 shrink-0 bg-gradient-to-br from-[#005223] to-[#236B38] text-white rounded-2xl flex items-center justify-center font-display text-lg uppercase border border-[#FEB64D]/35">
                        {farmer.name?.charAt(0) || 'F'}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC] flex items-center gap-1.5 truncate">
                          <span className="truncate">{farmer.name || 'Farmer'}</span>
                          {farmer.certified === true && (
                            <ShieldCheck size={14} className="text-[#005223] dark:text-[#8ED799] shrink-0" aria-label="Verified farmer" />
                          )}
                        </h2>
                        <p className="text-xs text-[#404940] dark:text-[#BFC9BD] flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={12} className="text-[#005223] dark:text-[#8ED799] shrink-0" aria-hidden="true" />
                          <span className="truncate">{location}</span>
                        </p>
                      </div>
                    </div>
                    {farmer.rating != null && (
                      <div className="flex items-center gap-0.5 shrink-0 bg-[#FEB64D]/25 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D] px-2.5 py-1 rounded-full text-xs font-bold font-tabular">
                        <Star size={11} className="fill-current" aria-hidden="true" />
                        {farmer.rating}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="min-h-[42px] bg-[#F1F5ED] dark:bg-[#272B26] px-3 rounded-xl flex items-center justify-center gap-1.5">
                      <Leaf size={14} className="text-[#005223] dark:text-[#8ED799] shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold font-tabular text-[#181D18] dark:text-[#E0E4DC] truncate">
                        {farmer.landSize ? `${farmer.landSize} Acres` : 'Local Farm'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!hasPhone}
                      onClick={() => { handleContact(farmer); }}
                      className={`min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1.5 font-bold text-xs transition-colors ${
                        hasPhone
                          ? 'bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white'
                          : 'bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940]/60 dark:text-[#BFC9BD]/50 cursor-not-allowed'
                      }`}
                    >
                      <Phone size={14} aria-hidden="true" />
                      <span>{hasPhone ? 'Call Farmer' : 'No Phone'}</span>
                    </button>
                  </div>
                </Tilt3DCard>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
