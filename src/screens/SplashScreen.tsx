import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Leaf } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { KisanEmblem } from '../components/auth/AuthIllustrations';

export function SplashScreen() {
  const { t } = useTranslation();
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const timer1 = setTimeout(() => { setStage(1); }, 220);
    const timer2 = setTimeout(() => { setStage(2); }, 900);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  return (
    <div className="w-full h-full flex flex-col justify-between bg-[#05291A] text-white overflow-hidden relative shadow-2xl shadow-black/50">
      {/* Full-bleed background illustration */}
      <motion.img
        src="/images/splash-bg.jpg"
        alt="Kisan Saathi sunrise farmland"
        initial={{ scale: 1.06, opacity: 0.9 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
        className="absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none"
      />

      {/* Subtle top & bottom gradient scrims for crisp text readability */}
      <div className="absolute inset-x-0 top-0 h-[55%] bg-gradient-to-b from-[#042416]/70 via-[#042416]/25 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#02150D]/90 via-[#02150D]/45 to-transparent pointer-events-none" />

      {/* Top Logo, Title & Tagline (positioned in the upper emerald sky) */}
      <div className="relative z-10 flex flex-col items-center px-6 pt-14 sm:pt-16">
        <motion.div
          initial={{ scale: 0.65, opacity: 0, y: 12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ duration: 0.65, type: 'spring', bounce: 0.38 }}
        >
          <KisanEmblem size={126} className="drop-shadow-[0_12px_28px_rgba(253,224,71,0.3)]" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={stage >= 1 ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          transition={{ duration: 0.55 }}
          className="mt-4 text-center"
        >
          <div className="relative inline-flex items-start">
            <h1 className="text-[2.75rem] leading-[0.95] font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              Kisan
              <span className="block text-amber-400">Saathi</span>
            </h1>
            <Leaf
              size={22}
              className="absolute -right-6 bottom-6 text-lime-400 fill-lime-400/90 rotate-12 drop-shadow-md"
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scaleX: 0.85 }}
          animate={stage >= 2 ? { opacity: 1, scaleX: 1 } : { opacity: 0, scaleX: 0.85 }}
          transition={{ duration: 0.55 }}
          className="mt-3.5 flex items-center gap-2.5 text-emerald-50/95 text-xs sm:text-sm font-semibold tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
        >
          <span className="w-6 h-px bg-emerald-200/60" />
          <span>{t('auth_tagline', 'Har Kisan Ka Smart Saathi')}</span>
          <span className="w-6 h-px bg-emerald-200/60" />
        </motion.div>
      </div>

      {/* Bottom Circular Loader */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 0.5 }}
        className="relative z-10 pb-8 flex flex-col items-center gap-2.5 px-4 text-center"
      >
        <div className="w-8 h-8 rounded-full border-[3px] border-white/30 border-t-amber-300 animate-spin drop-shadow-sm" />
        <p className="text-xs font-medium tracking-wide text-emerald-50/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          {t('loading_partner', 'Loading your smart farming partner...')}
        </p>
      </motion.div>
    </div>
  );
}
