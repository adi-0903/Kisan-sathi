import { useEffect, useState, useCallback } from 'react';
import { ScreenHeader } from '../components/ScreenHeader';
import { CloudRain, Cloud, Wind, Sun, Droplet, RefreshCw, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fetchWeather, fetchSprayRecommendation } from '../lib/api';
import { Tilt3DCard, AnimatedCounter, AmbientParticles, PulseRadarDot } from '../components/Motion3D';

interface ForecastDay {
  day: string;
  date?: string;
  temp: number;
  condition?: string;
  rainProb: number;
  icon?: string;
}

interface WeatherData {
  temp: number;
  humidity: number;
  windSpeed: number;
  rainProb: number;
  condition: string;
  forecast?: ForecastDay[];
}

interface SprayRecommendation {
  recommendation?: string;
  reasoning?: string;
  isGood?: boolean;
}

export function WeatherScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState<WeatherData | null>(null);
  const [sprayRec, setSprayRec] = useState<SprayRecommendation | null>(null);
  const [sprayError, setSprayError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  const loadWeather = useCallback(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSprayError(false);

    fetchWeather()
      .then((d: WeatherData) => {
        if (!active) return;
        setData(d);
        setLoading(false);
        fetchSprayRecommendation(d.forecast || [])
          .then((rec: SprayRecommendation) => {
            if (active && rec) setSprayRec(rec);
          })
          .catch(() => {
            if (active) setSprayError(true);
          });
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to load weather data. Please try again.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return loadWeather();
  }, [loadWeather]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] p-6 flex flex-col items-center justify-center gap-3">
        <Loader2 size={32} className="animate-spin text-[#005223] dark:text-[#8ED799]" />
        <p className="text-sm font-medium text-[#404940] dark:text-[#BFC9BD]">Loading weather forecast...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC]">
        <ScreenHeader title={t('weather_forecast', 'Weather Forecast')} onBack={() => navigate(-1)} />
        <div className="p-6 flex flex-col items-center justify-center text-center mt-12">
          <div className="w-16 h-16 rounded-2xl bg-[#ECEFE7] dark:bg-[#1C211C] flex items-center justify-center mb-4">
            <Cloud size={32} className="text-[#404940] dark:text-[#BFC9BD]" aria-hidden="true" />
          </div>
          <p className="font-display text-xl mb-1.5">Weather Unavailable</p>
          <p className="text-sm text-[#404940] dark:text-[#BFC9BD] mb-6 max-w-xs">{error || 'No forecast data returned.'}</p>
          <button
            type="button"
            onClick={loadWeather}
            className="min-h-[44px] px-6 rounded-full bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916] font-bold text-sm inline-flex items-center gap-2"
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const MainIcon =
    data.condition === 'Clear' || data.condition === 'Sunny'
      ? Sun
      : data.condition === 'Clouds' || data.condition === 'Cloudy'
        ? Cloud
        : CloudRain;
  const mainIconColor =
    data.condition === 'Clear' || data.condition === 'Sunny'
      ? 'text-[#FEB64D]'
      : data.condition === 'Clouds' || data.condition === 'Cloudy'
        ? 'text-[#E0E4DC]'
        : 'text-sky-200';

  const isSprayGood = sprayRec?.isGood ?? (data.windSpeed < 15 && data.rainProb < 35);

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] pb-24">
      <ScreenHeader
        title={t('weather_forecast', 'Weather & Spray')}
        subtitle="Ludhiana, Punjab"
        onBack={() => navigate(-1)}
        rightSlot={
          <button
            type="button"
            onClick={loadWeather}
            aria-label="Refresh weather"
            className="w-10 h-10 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center active:scale-95 transition-transform"
          >
            <RefreshCw size={16} />
          </button>
        }
      />

      <div className="p-4 space-y-4">
        {/* 3D Aurora Current Weather Card */}
        <Tilt3DCard maxTilt={6} className="rounded-3xl ks-aurora-hero text-white p-6 border border-[#9FE9A9]/25 shadow-[0_18px_36px_-12px_rgba(0,57,22,0.5)]">
          <AmbientParticles count={10} />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9FE9A9]">
                  <PulseRadarDot color="emerald" /> Current Conditions
                </span>
                <div className="font-display text-6xl leading-none mt-1.5 drop-shadow-sm">
                  <AnimatedCounter value={Number(data.temp) || 0} suffix="°" /><span className="text-3xl text-white/75">C</span>
                </div>
                <div className="text-base font-medium text-white/95 mt-1">{data.condition}</div>
              </div>
              <div className="w-20 h-20 ks-glass rounded-2xl flex items-center justify-center shrink-0 ks-float-slow">
                <MainIcon size={46} className={mainIconColor} aria-hidden="true" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="ks-glass p-3 rounded-2xl flex flex-col items-center">
                <CloudRain size={18} className="mb-1 text-sky-200" aria-hidden="true" />
                <div className="text-sm font-bold"><AnimatedCounter value={Number(data.rainProb) || 0} suffix="%" /></div>
                <div className="text-[10px] text-white/75 uppercase tracking-wider">Rain</div>
              </div>
              <div className="ks-glass p-3 rounded-2xl flex flex-col items-center">
                <Wind size={18} className="mb-1 text-[#9FE9A9]" aria-hidden="true" />
                <div className="text-sm font-bold"><AnimatedCounter value={Number(data.windSpeed) || 0} suffix=" km/h" /></div>
                <div className="text-[10px] text-white/75 uppercase tracking-wider">Wind</div>
              </div>
              <div className="ks-glass p-3 rounded-2xl flex flex-col items-center">
                <Droplet size={18} className="mb-1 text-[#FEB64D]" aria-hidden="true" />
                <div className="text-sm font-bold"><AnimatedCounter value={Number(data.humidity) || 0} suffix="%" /></div>
                <div className="text-[10px] text-white/75 uppercase tracking-wider">Humidity</div>
              </div>
            </div>
          </div>
        </Tilt3DCard>

        {/* Spray Advisory Banner */}
        <section
          className={`rounded-2xl p-4 border ${
            isSprayGood
              ? 'bg-[#FFFFFF] dark:bg-[#1C211C] border-[#005223]/30 dark:border-[#8ED799]/35'
              : 'bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 border-[#C4841D]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#404940] dark:text-[#BFC9BD]">
              {t('ai_spray_advice', 'AI Spray Advisory')}
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                isSprayGood
                  ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]'
                  : 'bg-[#835400] dark:bg-[#FEB64D] text-white dark:text-[#181D18]'
              }`}
            >
              {isSprayGood ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              <span>{isSprayGood ? 'Good to Spray' : 'Avoid Spraying'}</span>
            </span>
          </div>
          {sprayRec ? (
            <p className="text-sm leading-relaxed text-[#181D18] dark:text-[#E0E4DC]">{sprayRec.reasoning}</p>
          ) : sprayError ? (
            <p className="text-sm text-[#404940] dark:text-[#BFC9BD]">
              Spray advice is temporarily unavailable. Check wind speed and rain probability above.
            </p>
          ) : (
            <p className="text-sm text-[#404940] dark:text-[#BFC9BD]">Analyzing weather window...</p>
          )}
        </section>

        {/* 5-Day Forecast */}
        {data.forecast && data.forecast.length > 0 && (
          <section className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#BFC9BD]/50 dark:border-[#404940] bg-[#F1F5ED] dark:bg-[#181D18]">
              <h2 className="text-xs font-bold text-[#404940] dark:text-[#BFC9BD] uppercase tracking-wider">
                {t('5_day_forecast', '5-Day Forecast')}
              </h2>
            </div>
            <div className="divide-y divide-[#BFC9BD]/40 dark:divide-[#404940]">
              {data.forecast.map((day, i) => {
                const iconKey = day.date || `${day.day}_${i}`;
                const showFallback = !day.icon || failedIcons[iconKey];
                return (
                  <div key={iconKey} className="px-4 py-3 flex items-center justify-between gap-2 min-h-[56px]">
                    <span className="w-12 font-semibold text-sm text-[#181D18] dark:text-[#E0E4DC] shrink-0">{day.day}</span>
                    <div className="flex-1 flex items-center justify-center gap-2">
                      {!showFallback ? (
                        <img
                          src={`https://openweathermap.org/img/wn/${day.icon}.png`}
                          alt={day.condition || 'Forecast'}
                          onError={() => setFailedIcons((prev) => ({ ...prev, [iconKey]: true }))}
                          className="w-9 h-9 bg-[#005223]/10 dark:bg-white/10 rounded-full p-0.5"
                        />
                      ) : (
                        <Cloud size={22} className="text-[#404940] dark:text-[#BFC9BD]" aria-hidden="true" />
                      )}
                      {day.condition && (
                        <span className="text-xs text-[#404940] dark:text-[#BFC9BD] hidden sm:inline">{day.condition}</span>
                      )}
                    </div>
                    <div className="text-right flex items-center justify-end gap-3 shrink-0">
                      <span className="text-xs font-tabular font-medium text-[#1A73E8] dark:text-sky-300 bg-[#1A73E8]/10 px-2 py-0.5 rounded-full">
                        {day.rainProb}%
                      </span>
                      <span className="font-bold font-tabular text-base w-10 text-right text-[#181D18] dark:text-[#E0E4DC]">
                        {day.temp}°
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
