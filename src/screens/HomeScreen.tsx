import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Cloud, ChevronRight, AlertTriangle, Sprout, Plus, Leaf, Package, TestTube2, Crown, Clock, X, Landmark, ShoppingCart, HardHat, Store, Tractor, Smartphone, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSyncState } from '../lib/store';
import { useAuth } from '../lib/AuthContext';
import { Task } from './TasksScreen';
import { motion, AnimatePresence } from 'motion/react';
import { fetchWeather, fetchSprayRecommendation } from '../lib/api';
import { PremiumModal } from '../components/PremiumModal';
import { useSubscription } from '../lib/subscription';
import {
  Tilt3DCard,
  AnimatedCounter,
  AmbientParticles,
  PulseRadarDot,
  StaggerReveal,
  StaggerTile,
} from '../components/Motion3D';

export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tasks] = useSyncState<Task[]>('ks_tasks', []);
  const [crops] = useSyncState<any[]>('ks_crops', []);

  const [weatherData, setWeatherData] = useState<any>(null);
  const [sprayRec, setSprayRec] = useState<any>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [showPremium, setShowPremium] = useState(false);
  const [showAlertPopUp, setShowAlertPopUp] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    let dismissed = false;
    try {
      dismissed = !!localStorage.getItem('ks_dismiss_pwa_banner');
    } catch {}
    if (!standalone && !dismissed) {
      setShowInstallBanner(true);
    }
  }, []);

  const { isExpired, daysLeft } = useSubscription();

  const hasCrops = crops.length > 0;
  useEffect(() => {
    let hasSeenAlert = false;
    try {
      hasSeenAlert = !!sessionStorage.getItem('ks_seen_alert');
    } catch {}
    if (!hasSeenAlert && hasCrops) {
      const timer = setTimeout(() => {
        setShowAlertPopUp(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [hasCrops]);

  const dismissAlert = () => {
    setShowAlertPopUp(false);
    try {
      sessionStorage.setItem('ks_seen_alert', 'true');
    } catch {}
  };

  useEffect(() => {
    let active = true;
    fetchWeather()
      .then(data => {
        if (!active) return;
        setWeatherData(data);
        return fetchSprayRecommendation(data.forecast);
      })
      .then(rec => {
        if (active && rec) setSprayRec(rec);
      })
      .catch(err => {
        if (active) setWeatherError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentLang = i18n.language || 'en';
  const isHindi = currentLang.startsWith('hi');
  const isPa = currentLang.startsWith('pa');

  const upcomingTasks = (tasks || []).filter(t => !t.completed).slice(0, 3);
  
  const greetingText = () => {
    const hour = new Date().getHours();
    if (hour < 12) return isHindi ? 'सुप्रभात' : isPa ? 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ' : 'Good Morning';
    if (hour < 18) return isHindi ? 'शुभ दोपहर' : isPa ? 'ਸ਼ੁਭ ਦੁਪਹਿਰ' : 'Good Afternoon';
    return isHindi ? 'शुभ संध्या' : isPa ? 'ਸ਼ੁਭ ਸ਼ਾਮ' : 'Good Evening';
  };

  const renderTwoLineLabel = (label: string) => {
    const spaceIndex = label.indexOf(' ');
    if (spaceIndex === -1) return label;
    return (
      <>
        {label.slice(0, spaceIndex)}
        <br />
        {label.slice(spaceIndex + 1)}
      </>
    );
  };

  return (
    <div className="space-y-6">
      {/* Immersive 3D Aurora Hero Banner */}
      <div className="ks-aurora-hero rounded-b-[32px] p-5 pt-6 pb-11 shadow-[0_18px_40px_-14px_rgba(0,57,22,0.5)] relative overflow-hidden">
        {/* Dot-grid texture & floating ambient pollen particles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-55" />
        <AmbientParticles count={12} />
        {/* Floating 3D depth glass rings */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-[#FEB64D]/22 blur-2xl ks-float-slow" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -left-10 w-40 h-40 rounded-full bg-[#8ED799]/20 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 right-0 h-14 bg-white/5 rounded-t-[100%] translate-y-6 scale-110" />

        <header className="flex justify-between items-center relative z-10 gap-3">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          >
            <h1 className="text-[10px] text-[#9FE9A9] font-bold uppercase tracking-widest mb-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1">
                <Leaf size={11} /> KisanSaathi
              </span>
              {!isExpired ? (
                <span className="ks-glass text-white rounded-full px-2.5 py-0.5 text-[9px] font-semibold inline-flex items-center gap-1">
                  <PulseRadarDot color="emerald" /> {daysLeft}d Free
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPremium(true)}
                  className="bg-gradient-to-r from-red-500 to-rose-600 text-white rounded-full px-2 py-0.5 text-[9px] font-black shadow-sm inline-flex items-center gap-0.5"
                >
                  <AlertTriangle size={9} /> EXPIRED
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPremium(true)}
                className="bg-gradient-to-r from-[#C4841D] to-[#FEB64D] text-[#181D18] rounded-full px-2 py-0.5 text-[9px] font-black shadow-sm inline-flex items-center gap-0.5 ks-shimmer"
              >
                <Crown size={9} /> PRO
              </button>
            </h1>
            <h2 className="font-display text-2xl text-white tracking-tight flex flex-wrap items-center gap-1.5 drop-shadow-sm">
              <span>{greetingText()},</span>
              <span className="text-[#FEB64D]">{user?.name?.split(' ')[0] || 'Kisan'}</span>
            </h2>
          </motion.div>

          <motion.button
            type="button"
            aria-label="Open profile"
            initial={{ opacity: 0, scale: 0.75, rotate: -10 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            whileHover={{ scale: 1.08, rotate: 4 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
            className="ks-glass p-1.5 rounded-2xl cursor-pointer shrink-0"
            onClick={() => navigate('/profile')}
          >
            <div className="w-10 h-10 bg-gradient-to-br from-white to-[#ECEFE7] text-[#005223] rounded-xl flex items-center justify-center font-display text-lg uppercase shadow-inner">
              {user?.name?.charAt(0) || 'K'}
            </div>
          </motion.button>
        </header>
      </div>

      <div className="px-5 space-y-6 -mt-4 relative z-20 pb-10">
        {/* PWA Install Banner */}
        <AnimatePresence>
          {showInstallBanner && (
            <motion.section
              initial={{ opacity: 0, height: 0, y: -10 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -10 }}
              className="bg-gradient-to-r from-[#062416] to-[#0d3823] text-white rounded-[20px] p-4 shadow-md relative overflow-hidden border border-emerald-900/50"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl" />
              <button
                type="button"
                aria-label="Dismiss install banner"
                onClick={(e) => {
                  e.stopPropagation();
                  try {
                    localStorage.setItem('ks_dismiss_pwa_banner', 'true');
                  } catch {}
                  setShowInstallBanner(false);
                }}
                className="absolute top-3 right-3 text-green-300/80 hover:text-white transition-colors bg-white/10 rounded-full p-1"
              >
                <X size={14} />
              </button>
              
              <div className="flex items-start space-x-3.5 pr-6">
                <div className="bg-emerald-500/20 p-2.5 rounded-2xl text-emerald-400">
                  <Smartphone size={20} className="animate-pulse" />
                </div>
                <div className="text-left space-y-1">
                  <h4 className="text-sm font-black text-white">Install Kisan Saathi</h4>
                  <p className="text-[11px] text-green-200/80 leading-relaxed font-medium">
                    Run full-screen, offline-ready & lightning fast on your phone or desktop screen!
                  </p>
                  <div className="pt-2">
                    <button 
                      onClick={() => navigate('/install-app')}
                      className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full shadow-sm active:scale-95 transition-all flex items-center space-x-1"
                    >
                      <Download size={10} />
                      <span>Configure App Now</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* 3D Tilt Weather & Spray Widget */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 24, delay: 0.08 }}
        >
          <Tilt3DCard
            maxTilt={7}
            onClick={() => navigate('/weather')}
            ariaLabel="Open Weather and Spray Advisory"
            className="w-full text-left ks-depth-card rounded-3xl p-4 min-h-[76px] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#F1F5ED] to-[#ECEFE7] dark:from-[#272B26] dark:to-[#181D18] text-[#005223] dark:text-[#8ED799] flex items-center justify-center shadow-inner shrink-0 ks-float-slow">
                {weatherData?.forecast?.[0]?.icon ? (
                  <img src={`https://openweathermap.org/img/wn/${weatherData.forecast[0].icon}.png`} alt="weather" className="w-9 h-9 drop-shadow-sm" />
                ) : (
                  <Cloud size={26} aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 leading-none">
                  {weatherData ? (
                    <span className="font-display text-2xl text-[#181D18] dark:text-[#E0E4DC]">
                      <AnimatedCounter value={Number(weatherData.temp) || 0} suffix="°C" />
                    </span>
                  ) : (
                    <span className="text-base font-bold text-[#181D18] dark:text-[#E0E4DC]">
                      {weatherError ? 'Weather Offline' : 'Loading...'}
                    </span>
                  )}
                  {sprayRec && sprayRec.isGood && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] bg-[#236B38]/12 dark:bg-[#236B38] text-[#005223] dark:text-[#9FE9A9] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                      <PulseRadarDot color="emerald" /> Good to Spray
                    </span>
                  )}
                  {sprayRec && !sprayRec.isGood && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] bg-[#FEB64D]/35 dark:bg-[#835400] text-[#714800] dark:text-[#FFB956] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                      <PulseRadarDot color="gold" /> Wait to Spray
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] font-medium mt-1.5 truncate">
                  {weatherData ? `${weatherData.condition} • View 5-Day Forecast` : weatherError ? 'Tap to retry forecast' : 'Fetching local forecast...'}
                </p>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#F1F5ED] dark:bg-[#272B26] flex items-center justify-center shrink-0">
              <ChevronRight size={16} className="text-[#005223] dark:text-[#8ED799]" aria-hidden="true" />
            </div>
          </Tilt3DCard>
        </motion.div>

        {/* 3D Shimmering Pro Banner */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.14 }}
        >
          <Tilt3DCard
            maxTilt={7}
            onClick={() => setShowPremium(true)}
            className="bg-gradient-to-br from-[#141A14] via-[#1C271C] to-[#003916] rounded-2xl p-4 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.45)] flex justify-between items-center border border-[#FEB64D]/30 ks-shimmer"
          >
            <div className="flex items-center gap-3.5 relative z-10">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#C4841D] to-[#FEB64D] text-[#181D18] flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(254,182,77,0.6)]">
                <Crown size={20} />
              </div>
              <div>
                <h4 className="font-display text-white text-base leading-tight">Unlock KisanSaathi Pro</h4>
                <p className="text-[#BFC9BD] text-xs mt-0.5">AI crop scans, PDF reports &amp; voice GPT</p>
              </div>
            </div>
            <div className="bg-white/12 text-[#FEB64D] p-2 rounded-full backdrop-blur-sm relative z-10">
              <ChevronRight size={16} />
            </div>
          </Tilt3DCard>
        </motion.div>

        {/* 3D Perspective Quick Action Tiles */}
        <StaggerReveal delay={0.18} className="grid grid-cols-2 gap-3.5">
          {[
            {
              path: '/disease',
              label: t('diagnose_disease'),
              sub: 'AI leaf scan',
              icon: Sprout,
              bg: 'from-[#005223] to-[#236B38] text-white shadow-[0_10px_20px_-6px_rgba(0,82,35,0.5)]',
            },
            {
              path: '/market',
              label: t('live_mandi'),
              sub: '₹/Qtl rates',
              icon: ChevronRight,
              bg: 'from-[#835400] to-[#C4841D] text-white shadow-[0_10px_20px_-6px_rgba(196,132,29,0.5)]',
            },
            {
              path: '/schemes',
              label: t('govt_schemes'),
              sub: 'Subsidies & KCC',
              icon: Landmark,
              bg: 'from-[#1B5E31] to-[#2F7E47] text-white shadow-[0_10px_20px_-6px_rgba(27,94,49,0.45)]',
            },
            {
              path: '/shop',
              label: 'Agri Shop',
              sub: 'Seeds & inputs',
              icon: ShoppingCart,
              bg: 'from-[#A46809] to-[#FEB64D] text-[#181D18] shadow-[0_10px_20px_-6px_rgba(254,182,77,0.5)]',
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <StaggerTile key={tile.path}>
                <Tilt3DCard
                  maxTilt={11}
                  onClick={() => navigate(tile.path)}
                  className="ks-depth-card rounded-3xl p-4 min-h-[126px] flex flex-col items-start justify-between group"
                >
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${tile.bg} flex items-center justify-center group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200`}>
                    <Icon size={23} strokeWidth={2.2} aria-hidden="true" />
                  </div>
                  <div className="mt-3">
                    <span className="font-display text-sm leading-snug text-[#181D18] dark:text-[#E0E4DC] block">
                      {renderTwoLineLabel(tile.label)}
                    </span>
                    <span className="text-[11px] font-medium text-[#404940] dark:text-[#BFC9BD] mt-0.5 block">
                      {tile.sub}
                    </span>
                  </div>
                </Tilt3DCard>
              </StaggerTile>
            );
          })}
        </StaggerReveal>

        {/* More Services 3D Orbs */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.35 }}
        >
          <h3 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase mb-3 px-1 mt-4">
            More Services
          </h3>
          <div className="flex overflow-x-auto gap-3 pb-3 pt-1 scrollbar-hide -mx-5 px-5">
            {[
              { path: '/inventory', label: 'Inventory', icon: Package, tint: 'text-[#005223] dark:text-[#8ED799]' },
              { path: '/machinery', label: 'Machinery', icon: Tractor, tint: 'text-[#835400] dark:text-[#FEB64D]' },
              { path: '/labor', label: 'Labor', icon: HardHat, tint: 'text-[#0F766E] dark:text-teal-300' },
              { path: '/d2c', label: 'D2C Store', icon: Store, tint: 'text-[#005223] dark:text-[#8ED799]' },
              { path: '/soil-health', label: 'Soil Health', icon: TestTube2, tint: 'text-[#835400] dark:text-[#FEB64D]' },
            ].map((srv) => {
              const Icon = srv.icon;
              return (
                <motion.button
                  key={srv.path}
                  type="button"
                  whileHover={{ y: -5, scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  onClick={() => navigate(srv.path)}
                  className="flex flex-col items-center min-w-[74px] shrink-0"
                >
                  <div className={`w-14 h-14 ks-depth-card rounded-2xl flex items-center justify-center ${srv.tint} mb-2`}>
                    <Icon size={22} />
                  </div>
                  <span className="text-[11px] font-semibold text-[#181D18] dark:text-[#E0E4DC] text-center leading-tight whitespace-nowrap">
                    {srv.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </motion.section>

        {/* Upcoming Tasks */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.42 }}
          className="pb-10"
        >
          <div className="flex justify-between items-center mb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-5 bg-gradient-to-b from-[#005223] to-[#C4841D] rounded-full" />
              <h3 className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">{t("upcoming_tasks")}</h3>
            </div>
            <button type="button" onClick={() => navigate('/tasks')} className="text-xs font-bold text-[#005223] dark:text-[#8ED799] hover:underline">
              View All
            </button>
          </div>

          <div className="space-y-3">
            {upcomingTasks.length > 0 ? (
              upcomingTasks.map((task, index) => (
                <motion.div
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  whileHover={{ x: 4 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ delay: 0.48 + index * 0.08 }}
                  key={task.id}
                  className="ks-depth-card p-4 rounded-2xl flex justify-between items-center cursor-pointer"
                  onClick={() => navigate('/tasks')}
                >
                  <span className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] truncate pr-3">{task.title}</span>
                  <span className="text-xs font-tabular text-[#835400] dark:text-[#FEB64D] font-bold bg-[#FEB64D]/22 px-3 py-1 rounded-full whitespace-nowrap">
                    {task.date}
                  </span>
                </motion.div>
              ))
            ) : (
              <motion.div
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="bg-[#FFFFFF]/70 dark:bg-[#1C211C]/70 border-2 border-[#BFC9BD] dark:border-[#404940] border-dashed rounded-2xl p-7 text-center cursor-pointer hover:border-[#005223]/50 transition-colors"
                onClick={() => navigate('/tasks')}
              >
                <Plus size={26} className="text-[#005223] dark:text-[#8ED799] mx-auto mb-2" />
                <p className="text-sm text-[#404940] dark:text-[#BFC9BD] font-semibold">Add a task to your field</p>
              </motion.div>
            )}
          </div>
        </motion.section>
      </div>

      <AnimatePresence>
        {showAlertPopUp && crops.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="fixed top-20 left-4 right-4 z-50 shadow-2xl"
          >
            <div className="bg-orange-50 dark:bg-orange-900/40 border border-orange-200 dark:border-orange-500/30 rounded-2xl p-5 flex items-start space-x-4 shadow-xl relative backdrop-blur-md">
              <button
                type="button"
                aria-label="Dismiss smart alert"
                onClick={dismissAlert}
                className="absolute top-3 right-3 text-orange-400 hover:text-orange-600 dark:text-orange-300 dark:hover:text-orange-100 transition-colors bg-orange-100/50 dark:bg-orange-900/50 rounded-full p-1"
              >
                <X size={16} />
              </button>
              <div className="text-orange-500 dark:text-orange-400 mt-0.5 shadow-orange-500/20">
                <AlertTriangle size={24} />
              </div>
              <div className="flex-1 pr-6">
                <h4 className="text-base font-bold text-orange-800 dark:text-orange-300">{t("smart_alerts")}</h4>
                <p className="text-sm text-orange-700 dark:text-orange-200 mt-1 leading-relaxed">
                  Consider checking field moisture levels for <span className="font-bold">{crops[0]?.name || 'your crops'}</span> soon based on upcoming weather forecast.
                </p>
                <div className="mt-3">
                  <button onClick={dismissAlert} className="text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 px-4 py-2 rounded-full shadow-sm active:scale-95 transition-all">
                    Got it
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PremiumModal isOpen={showPremium} onClose={() => setShowPremium(false)} />
    </div>
  );
}
