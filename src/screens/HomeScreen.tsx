import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Download,
  Droplets,
  HardHat,
  Landmark,
  Leaf,
  Moon,
  Package,
  Plus,
  ScanLine,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Sprout,
  Store,
  Sun,
  TrendingUp,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useSyncState } from '../lib/store';
import type { CropRecord, WeatherPayload, SprayRecPayload, WeatherHourlySlot, WeatherForecastDay } from '../lib/models';
import { useAuth } from '../lib/AuthContext';
import { Task } from './TasksScreen';
import { fetchSprayRecommendation, fetchWeather } from '../lib/api';
import { resolveUserWeatherQuery } from '../lib/location';
import { PremiumModal } from '../components/PremiumModal';
import { useSubscription } from '../lib/subscription';
import { AnimatedCounter, StaggerReveal, StaggerTile, Tilt3DCard } from '../components/Motion3D';

function capitalizeName(raw?: string): string {
  const first = (raw || 'Kisan').trim().split(/\s+/)[0] || 'Kisan';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function WeatherLineIcon({
  iconCode,
  condition,
  size = 20,
  className = '',
}: {
  iconCode?: string | null;
  condition?: string;
  size?: number;
  className?: string;
}) {
  const code = (iconCode || '').toLowerCase();
  const cond = (condition || '').toLowerCase();
  const isNight = code.endsWith('n');

  if (code.startsWith('11') || cond.includes('thunder')) {
    return <CloudLightning size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (code.startsWith('09') || cond.includes('drizzle')) {
    return <CloudDrizzle size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (code.startsWith('10') || cond.includes('rain')) {
    return <CloudRain size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (code.startsWith('13') || cond.includes('snow')) {
    return <Snowflake size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (code.startsWith('50') || cond.includes('mist') || cond.includes('fog') || cond.includes('haze')) {
    return <CloudFog size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (code.startsWith('02')) {
    return isNight ? (
      <CloudMoon size={size} strokeWidth={1.8} className={className} aria-hidden="true" />
    ) : (
      <CloudSun size={size} strokeWidth={1.8} className={className} aria-hidden="true" />
    );
  }
  if (code.startsWith('03') || code.startsWith('04') || cond.includes('cloud')) {
    return <Cloud size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  if (isNight) {
    return <Moon size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
  }
  return <Sun size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;
}

export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tasks, setTasks] = useSyncState<Task[]>('ks_tasks', []);
  const [crops] = useSyncState<CropRecord[]>('ks_crops', []);

  const [weatherData, setWeatherData] = useState<WeatherPayload | null>(null);
  const [sprayRec, setSprayRec] = useState<SprayRecPayload | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [forecastOpen, setForecastOpen] = useState(false);

  const [showPremium, setShowPremium] = useState(false);
  const [showAlertPopUp, setShowAlertPopUp] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone;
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
      return () => { clearTimeout(timer); };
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
    resolveUserWeatherQuery({
      city: user?.city,
      district: user?.district,
      state: user?.state,
    })
      .then((query) => fetchWeather(query))
      .then((data) => {
        if (!active) return;
        setWeatherData(data);
        setWeatherError(null);
        return fetchSprayRecommendation(data.forecast);
      })
      .then((rec) => {
        if (active && rec) setSprayRec(rec);
      })
      .catch((err) => {
        if (active) setWeatherError(err?.message || 'Weather offline');
      });
    return () => {
      active = false;
    };
  }, [user?.city, user?.district, user?.state]);

  const currentLang = i18n.language || 'en';
  const isHindi = currentLang.startsWith('hi');
  const isPa = currentLang.startsWith('pa');

  const upcomingTasks = useMemo(
    () => (tasks || []).filter((task) => !task.completed).slice(0, 3),
    [tasks]
  );

  const toggleTaskDone = (taskId: Task['id']) => {
    setTasks(
      (tasks || []).map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task
      )
    );
  };

  const greetingText = () => {
    const hour = new Date().getHours();
    if (hour < 12) return isHindi ? 'सुप्रभात' : isPa ? 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ' : 'Good Morning';
    if (hour < 18) return isHindi ? 'शुभ दोपहर' : isPa ? 'ਸ਼ੁਭ ਦੁਪਹਿਰ' : 'Good Afternoon';
    return isHindi ? 'शुभ संध्या' : isPa ? 'ਸ਼ੁਭ ਸ਼ਾਮ' : 'Good Evening';
  };

  const firstName = capitalizeName(user?.name);
  const sprayIsGood = sprayRec ? !!sprayRec.isGood : weatherData?.sprayWindow;
  const miniHourly: WeatherHourlySlot[] = Array.isArray(weatherData?.hourly) ? weatherData.hourly.slice(0, 4) : [];
  const forecastDays: WeatherForecastDay[] = Array.isArray(weatherData?.forecast) ? weatherData.forecast.slice(1, 5) : [];

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-6">
      {/* Top Header — exact Stitch match */}
      <header className="px-4 pt-5 pb-4 flex items-center justify-between gap-3">
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="min-w-0 flex flex-col gap-1"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#005223] text-white dark:bg-[#16341E] dark:text-[#8ED799] dark:border dark:border-[#8ED799]/30 shrink-0">
              <Leaf size={16} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="font-display text-[17px] text-[#181D18] dark:text-[#E0E4DC] tracking-tight">
              KisanSaathi
            </span>
            {!isExpired ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DCEEDC] text-[#005223] dark:bg-[#16341E]/85 dark:text-[#BFEAC5] dark:border dark:border-[#8ED799]/25 text-[11px] font-semibold"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#005223] dark:bg-[#8ED799]" aria-hidden="true" />
                {daysLeft}d Free
              </span>
            ) : (
              <button
                type="button"
                onClick={() => { setShowPremium(true); }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold"
              >
                <AlertTriangle size={11} />
                EXPIRED
              </button>
            )}
          </div>
          <h1 className="font-display text-[25px] leading-snug text-[#181D18] dark:text-[#E0E4DC] tracking-tight truncate">
            {greetingText()}, {firstName}
          </h1>
        </motion.div>

        <motion.button
          type="button"
          aria-label={`Open ${firstName}'s profile`}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => { navigate('/profile'); }}
          className="w-11 h-11 rounded-full bg-white text-[#005223] border border-[#BFC9BD] dark:bg-[#232823] dark:text-[#8ED799] dark:border-[#8ED799]/35 font-display text-lg uppercase flex items-center justify-center shrink-0 shadow-[0_8px_20px_-8px_rgba(0,82,35,0.2)] dark:shadow-none"
        >
          {firstName.charAt(0)}
        </motion.button>
      </header>

      <main className="px-4 flex flex-col gap-5">
        {/* Optional PWA Install Banner */}
        <AnimatePresence>
          {showInstallBanner && (
            <motion.section
              initial={{ opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              className="bg-[#062416] text-white rounded-2xl p-3.5 relative overflow-hidden border border-[#236B38]/60"
            >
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
                className="absolute top-2.5 right-2.5 text-green-200/80 hover:text-white bg-white/10 rounded-full p-1"
              >
                <X size={13} />
              </button>
              <div className="flex items-center gap-3 pr-7">
                <div className="bg-[#8ED799]/18 p-2 rounded-xl text-[#8ED799] shrink-0">
                  <Smartphone size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xs font-bold text-white">Install KisanSaathi App</h2>
                  <p className="text-[11px] text-green-100/80 truncate">
                    Offline-ready &amp; faster on your home screen.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { navigate('/install-app'); }}
                  className="shrink-0 bg-[#8ED799] text-[#003916] text-[11px] font-bold px-3 py-1.5 rounded-full inline-flex items-center gap-1 active:scale-95 transition-transform"
                >
                  <Download size={12} />
                  Install
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* 1. Live Weather & Spray Advisory Hero Card — exact Stitch canopy-glow layout */}
        <motion.section
          aria-label="Live Weather and Spray Advisory"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.04 }}
        >
          <article className="ks-stitch-weather-card rounded-2xl p-4 bg-[#005223] text-white shadow-[0_14px_30px_-10px_rgba(0,82,35,0.42)] dark:text-[#E0E4DC] dark:border dark:border-[#8ED799]/25 dark:shadow-[0_16px_36px_-14px_rgba(0,0,0,0.65)] flex flex-col gap-3.5">
              {/* Top Row: Icon + Temp + Feels + Location + Toggle Chevron */}
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => { navigate('/weather'); }}
                  className="flex items-center gap-3.5 text-left min-w-0 flex-1"
                >
                  <div className="w-12 h-12 rounded-xl bg-white/14 border border-white/15 dark:bg-[#16341E]/75 dark:border-[#8ED799]/25 flex items-center justify-center text-[#FEB64D] shrink-0">
                    <WeatherLineIcon
                      iconCode={weatherData?.icon || weatherData?.forecast?.[0]?.icon}
                      condition={weatherData?.condition}
                      size={26}
                    />
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      {weatherData ? (
                        <span className="font-display text-[32px] leading-none text-white dark:text-[#E0E4DC]">
                          <AnimatedCounter value={Number(weatherData.temp) || 0} suffix="°C" />
                        </span>
                      ) : (
                        <span className="font-display text-xl text-white dark:text-[#E0E4DC]">
                          {weatherError ? 'Weather Offline' : 'Loading...'}
                        </span>
                      )}
                      {weatherData && (
                        <span className="text-xs font-medium text-[#D6F2DA] dark:text-[#BFC9BD] whitespace-nowrap">
                          Feels {weatherData.feelsLike ?? weatherData.temp}°C
                        </span>
                      )}
                    </div>
                    <p className="text-[15px] font-medium text-[#E8F8EA] dark:text-[#E0E4DC] mt-0.5 truncate">
                      {weatherData
                        ? `${weatherData.city || 'Your Location'} • ${weatherData.condition}`
                        : weatherError
                          ? 'Tap to retry live weather'
                          : 'Fetching live forecast...'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  aria-expanded={forecastOpen}
                  aria-label="Toggle 5-day forecast"
                  onClick={() => { setForecastOpen((o) => !o); }}
                  className="w-10 h-10 rounded-full bg-white/15 dark:bg-[#232823]/85 dark:border dark:border-[#404940] text-white dark:text-[#E0E4DC] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                >
                  <ChevronRight
                    size={19}
                    className={`transition-transform duration-200 ${forecastOpen ? 'rotate-90' : ''}`}
                  />
                </button>
              </div>

              {/* Row 2: Open Spray Pill + Humidity & Wind Telemetry (exact Stitch layout) */}
              {weatherData && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {sprayIsGood !== undefined && (
                    <span
                      role="status"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                        sprayIsGood
                          ? 'bg-[#FEB64D] text-[#3B2500] dark:bg-[#8ED799]/15 dark:text-[#8ED799] dark:border dark:border-[#8ED799]/40'
                          : 'bg-white/18 text-[#FFE2B0] dark:bg-[#FEB64D]/15 dark:text-[#FEB64D] dark:border dark:border-[#FEB64D]/40'
                      }`}
                    >
                      <Check size={13} strokeWidth={2.3} aria-hidden="true" />
                      {sprayIsGood ? 'Good to Spray' : 'Wait to Spray'}
                    </span>
                  )}

                  <div className="flex items-center gap-3.5 text-xs font-tabular text-[#D6F2DA] dark:text-[#BFC9BD]">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Droplets size={13} strokeWidth={1.8} aria-hidden="true" />
                      {weatherData.humidity ?? 0}%
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Wind size={13} strokeWidth={1.8} aria-hidden="true" />
                      {weatherData.windSpeed ?? 0} km/h
                    </span>
                  </div>
                </div>
              )}

              {/* Row 3: Thin divider + 5-slot mini 24h strip with crisp line icons */}
              {weatherData && (
                <div className="grid grid-cols-5 gap-1 pt-3 border-t border-white/18 dark:border-[#404940]/80">
                  <div className="flex flex-col items-center gap-1 py-1.5 rounded-lg bg-white/15 dark:bg-[#16341E]/55 dark:border dark:border-[#8ED799]/25">
                    <span className="text-[12px] font-medium text-white dark:text-[#8ED799]">Now</span>
                    <WeatherLineIcon
                      iconCode={weatherData.icon}
                      condition={weatherData.condition}
                      size={16}
                      className="text-[#FEB64D]"
                    />
                    <span className="text-[12px] font-tabular font-medium text-white dark:text-[#E0E4DC]">
                      {weatherData.temp}°
                    </span>
                  </div>
                  {miniHourly.map((slot, i) => {
                    const isDay = !(slot.icon || '').endsWith('n');
                    return (
                      <div key={`${slot.time}-${i}`} className="flex flex-col items-center gap-1 py-1.5">
                        <span className="text-[12px] font-normal text-[#D6F2DA] dark:text-[#BFC9BD] whitespace-nowrap">
                          {slot.time}
                        </span>
                        <WeatherLineIcon
                          iconCode={slot.icon}
                          condition={slot.condition}
                          size={16}
                          className={
                            isDay
                              ? 'text-[#FEB64D]'
                              : 'text-[#D6F2DA] dark:text-[#BFC9BD]'
                          }
                        />
                        <span className="text-[12px] font-tabular font-medium text-white dark:text-[#E0E4DC]">
                          {slot.temp}°
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Expandable 5-Day Forecast Drawer */}
              <AnimatePresence>
                {forecastOpen && forecastDays.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-2.5 border-t border-white/18 dark:border-[#404940]/80 space-y-2">
                      {forecastDays.map((day, idx) => (
                        <div key={`${day.day}-${idx}`} className="flex items-center justify-between text-xs">
                          <span className="text-[#D6F2DA] dark:text-[#BFC9BD] flex items-center gap-2">
                            <WeatherLineIcon iconCode={day.icon} condition={day.condition} size={14} className="text-[#FEB64D]" />
                            {day.day} • {day.condition}
                          </span>
                          <span className="font-tabular font-medium text-white dark:text-[#E0E4DC]">
                            {day.tempMin}° / {day.tempMax}°C
                          </span>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => { navigate('/weather'); }}
                        className="w-full pt-1.5 text-xs font-semibold text-[#FEB64D] dark:text-[#8ED799] flex items-center justify-center gap-1 hover:underline"
                      >
                        Open full forecast <ChevronRight size={13} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
          </article>
        </motion.section>

        {/* Field Actions (2x2 Bento Grid) — exact Stitch match */}
        <section aria-label="Primary Quick Actions" className="flex flex-col gap-2.5">
          <h2 className="font-display text-[17px] text-[#181D18] dark:text-[#E0E4DC]">Field Actions</h2>
          <StaggerReveal delay={0.14} className="grid grid-cols-2 gap-3 items-stretch">
            {[
              {
                path: '/disease',
                label: 'Diagnose Disease',
                sub: 'AI leaf scan',
                icon: ScanLine,
                featured: true,
                iconBg: 'bg-[#005223] text-white dark:bg-[#8ED799] dark:text-[#003916]',
              },
              {
                path: '/market',
                label: 'Live Mandi',
                sub: '₹/qtl & ₹/kg rates',
                icon: TrendingUp,
                featured: false,
                iconBg: 'bg-[#F8EAD2] text-[#835400] dark:bg-[#3A280A] dark:text-[#FEB64D] dark:border dark:border-[#FEB64D]/30',
              },
              {
                path: '/schemes',
                label: 'Govt Schemes',
                sub: 'Subsidies & KCC',
                icon: Landmark,
                featured: false,
                iconBg: 'bg-[#F1F5ED] text-[#005223] dark:bg-[#232823] dark:text-[#8ED799]',
              },
              {
                path: '/shop',
                label: 'Agri Shop',
                sub: 'Seeds & inputs',
                icon: ShoppingBag,
                featured: false,
                iconBg: 'bg-[#F1F5ED] text-[#835400] dark:bg-[#232823] dark:text-[#FEB64D]',
              },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <StaggerTile key={tile.path}>
                  <Tilt3DCard
                    maxTilt={7}
                    onClick={() => { navigate(tile.path); }}
                    className={`h-full min-h-[112px] rounded-xl p-3.5 flex flex-col justify-between gap-3.5 border ${
                      tile.featured
                        ? 'bg-[#DCEEDC] border-[#005223]/20 dark:bg-[#16341E]/75 dark:border-[#8ED799]/35 shadow-[0_8px_22px_-10px_rgba(0,82,35,0.2)] dark:shadow-none'
                        : 'bg-white border-[#BFC9BD]/80 dark:bg-[#191D18] dark:border-[#404940] shadow-[0_8px_22px_-10px_rgba(0,82,35,0.1)] dark:shadow-none'
                    }`}
                  >
                    <span className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${tile.iconBg}`}>
                      <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[15px] font-medium leading-snug text-[#181D18] dark:text-[#E0E4DC]">
                        {tile.label}
                      </span>
                      <span
                        className={`text-[12px] ${
                          tile.featured
                            ? 'text-[#005223] dark:text-[#8ED799]'
                            : 'text-[#404940] dark:text-[#BFC9BD]'
                        }`}
                      >
                        {tile.sub}
                      </span>
                    </div>
                  </Tilt3DCard>
                </StaggerTile>
              );
            })}
          </StaggerReveal>
        </section>

        {/* 4. More Services (Horizontal Scrollable Dock) */}
        <section aria-label="More Services" className="flex flex-col gap-2.5">
          <h2 className="font-display text-[17px] text-[#181D18] dark:text-[#E0E4DC]">More Services</h2>
          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
            {[
              { path: '/inventory', label: 'Inventory', icon: Package, tint: 'text-[#005223] dark:text-[#8ED799]' },
              { path: '/machinery', label: 'Machinery', icon: Wrench, tint: 'text-[#835400] dark:text-[#FEB64D]' },
              { path: '/labor', label: 'Labor', icon: HardHat, tint: 'text-[#005223] dark:text-[#8ED799]' },
              { path: '/d2c', label: 'D2C Store', icon: Store, tint: 'text-[#835400] dark:text-[#FEB64D]' },
              { path: '/soil-health', label: 'Soil Health', icon: Sprout, tint: 'text-[#005223] dark:text-[#8ED799]' },
            ].map((srv) => {
              const Icon = srv.icon;
              return (
                <button
                  key={srv.path}
                  type="button"
                  onClick={() => { navigate(srv.path); }}
                  className="shrink-0 min-w-[82px] min-h-[76px] px-2.5 py-2.5 rounded-xl bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] flex flex-col items-center justify-center gap-1.5 transition-transform active:scale-95"
                >
                  <Icon size={20} strokeWidth={1.8} className={srv.tint} aria-hidden="true" />
                  <span className="text-[12px] font-medium text-[#181D18] dark:text-[#E0E4DC] whitespace-nowrap">
                    {srv.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Upcoming Field Tasks */}
        <section aria-label="Upcoming Field Tasks" className="flex flex-col gap-2.5 pb-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[17px] text-[#181D18] dark:text-[#E0E4DC]">
              {t('upcoming_tasks', 'Upcoming Tasks')}
            </h2>
            <button
              type="button"
              onClick={() => { navigate('/tasks'); }}
              className="text-xs font-semibold text-[#005223] dark:text-[#8ED799] hover:underline py-1"
            >
              View All
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            {upcomingTasks.map((task) => (
              <div
                key={task.id}
                className="min-h-[58px] rounded-xl px-3.5 py-2.5 bg-white dark:bg-[#191D18] border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_6px_18px_-10px_rgba(0,82,35,0.1)] dark:shadow-none flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={`Mark "${task.title}" complete`}
                    onClick={() => { toggleTaskDone(task.id); }}
                    className="w-5 h-5 rounded-md border border-[#7F8B7E] dark:border-[#5D665C] bg-transparent dark:bg-[#141814] hover:border-[#005223] dark:hover:border-[#8ED799] flex items-center justify-center shrink-0 transition-colors"
                  >
                    {task.completed && <Check size={13} className="text-[#005223] dark:text-[#8ED799]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => { navigate('/tasks'); }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="text-[14px] font-medium text-[#181D18] dark:text-[#E0E4DC] block truncate">
                      {task.title}
                    </span>
                    {task.date && (
                      <span className="text-[12px] font-tabular text-[#835400] dark:text-[#FEB64D] block">
                        Due {task.date}
                      </span>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Open task details"
                  onClick={() => { navigate('/tasks'); }}
                  className="text-[#404940] dark:text-[#BFC9BD] p-1 shrink-0"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            ))}

            {/* Dashed Quick-Add Reference Card */}
            <button
              type="button"
              onClick={() => { navigate('/tasks'); }}
              className="w-full min-h-[54px] rounded-xl px-4 py-3 bg-[#F1F5ED]/75 dark:bg-[#141814]/70 border border-dashed border-[#7F8B7E] dark:border-[#4B554A] flex items-center justify-center gap-2 text-[14px] font-medium text-[#181D18] dark:text-[#E0E4DC] hover:border-[#005223] dark:hover:border-[#8ED799] transition-colors active:scale-[0.99]"
            >
              <Plus size={18} className="text-[#005223] dark:text-[#8ED799]" />
              <span>Add a task to your field</span>
            </button>
          </div>
        </section>
      </main>

      {/* Smart Field Alert Pop-up */}
      <AnimatePresence>
        {showAlertPopUp && crops.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="fixed top-20 left-4 right-4 z-50"
          >
            <div className="bg-amber-50 dark:bg-[#232016] border border-[#C4841D]/40 rounded-2xl p-4 flex items-start gap-3 shadow-2xl relative backdrop-blur-md">
              <button
                type="button"
                aria-label="Dismiss smart alert"
                onClick={dismissAlert}
                className="absolute top-2.5 right-2.5 text-[#835400] dark:text-[#FEB64D] bg-[#FEB64D]/20 rounded-full p-1"
              >
                <X size={14} />
              </button>
              <Sprout size={22} className="text-[#C4841D] dark:text-[#FEB64D] mt-0.5 shrink-0" />
              <div className="flex-1 pr-6">
                <h4 className="text-sm font-bold text-[#714800] dark:text-[#FEB64D]">
                  {t('smart_alerts', 'Field Advisory')}
                </h4>
                <p className="text-xs text-[#4F3500] dark:text-[#E8D5B0] mt-1 leading-relaxed">
                  Check field moisture levels for{' '}
                  <span className="font-bold">{crops[0]?.name || 'your crops'}</span> based on the latest forecast.
                </p>
                <button
                  type="button"
                  onClick={dismissAlert}
                  className="mt-2.5 text-xs font-bold text-white bg-[#C4841D] hover:bg-[#A46809] px-4 py-1.5 rounded-full"
                >
                  Got it
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PremiumModal isOpen={showPremium} onClose={() => { setShowPremium(false); }} />
    </div>
  );
}
