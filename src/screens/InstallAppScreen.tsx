import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ScreenHeader } from '../components/ScreenHeader';
import { 
  Smartphone, Download, Sparkles, Info, Star, ShieldCheck, Zap, WifiOff, BellRing, Monitor, Chrome, Apple
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AmbientParticles, Tilt3DCard } from '../components/Motion3D';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ExtendedWindow extends Window {
  deferredPrompt?: BeforeInstallPromptEvent | null;
  opera?: string;
  MSStream?: unknown;
}

export function InstallAppScreen() {
  const navigate = useNavigate();
  const extWindow = window as ExtendedWindow;
  const [canInstall, setCanInstall] = useState(Boolean(extWindow.deferredPrompt));
  const [platform, setPlatform] = useState<'android' | 'ios' | 'desktop'>('android');
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    // Detect Platform
    const userAgent = navigator.userAgent || navigator.vendor || extWindow.opera || '';
    if (/iPad|iPhone|iPod/.test(userAgent) && !extWindow.MSStream) {
      setPlatform('ios');
    } else if (/Macintosh|Windows|Linux|X11/.test(userAgent) && !/Mobi|Android/i.test(userAgent)) {
      setPlatform('desktop');
    } else {
      setPlatform('android');
    }

    const handleInstallable = () => {
      setCanInstall(true);
    };

    window.addEventListener('pwa-installable', handleInstallable);
    return () => {
      window.removeEventListener('pwa-installable', handleInstallable);
    };
  }, []);

  const triggerNativeInstall = async () => {
    const promptEvent = (window as ExtendedWindow).deferredPrompt;
    if (!promptEvent) return;

    // Show the install prompt
    await promptEvent.prompt();
    
    // Wait for the user to respond to the prompt
    const { outcome } = await promptEvent.userChoice;
    console.log(`User response to install prompt: ${outcome}`);
    
    // We've used the prompt, and can't use it again
    (window as ExtendedWindow).deferredPrompt = null;
    setCanInstall(false);
  };

  const stepsAndroid = [
    {
      title: "Tap the Menu icon",
      desc: "Look for the three vertical dots (⋮) in the top-right corner of your Chrome browser address bar.",
    },
    {
      title: "Select 'Install App'",
      desc: "Scroll down and tap 'Install app' or 'Add to Home screen' from the menu.",
    },
    {
      title: "Confirm & Launch",
      desc: "Tap 'Install' in the pop-up. Kisan Saathi will instantly appear on your home screen!",
    }
  ];

  const stepsIOS = [
    {
      title: "Tap the Share button",
      desc: "Tap the Share button (square icon with an arrow pointing up) at the bottom of Safari browser.",
      icon: <Apple size={18} className="text-blue-500" />
    },
    {
      title: "Select 'Add to Home Screen'",
      desc: "Scroll down and select 'Add to Home Screen' (plus icon) from the option list.",
    },
    {
      title: "Confirm Name & Add",
      desc: "Tap 'Add' in the top-right corner. Kisan Saathi will appear instantly as an app icon!",
    }
  ];

  const stepsDesktop = [
    {
      title: "Look at the Address Bar",
      desc: "Look at the right side of your Chrome/Edge browser address bar for the 'Install Kisan Saathi' icon.",
    },
    {
      title: "Click 'Install'",
      desc: "Click the monitor icon or the 'Install' prompt.",
    },
    {
      title: "Run as Desktop App",
      desc: "The app will launch in a dedicated, distraction-free native window on your computer!",
    }
  ];

  const currentSteps = platform === 'ios' ? stepsIOS : platform === 'desktop' ? stepsDesktop : stepsAndroid;

  return (
    <div className="min-h-screen bg-[#F7FAF3] dark:bg-[#101410] pb-24 text-[#181D18] dark:text-[#E0E4DC]">
      <ScreenHeader
        title="Install Kisan Saathi"
        subtitle="Save as a fast offline app"
        onBack={() => { navigate('/profile'); }}
        rightSlot={
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] text-[10px] font-bold uppercase tracking-wider">
            <Smartphone size={12} /> PWA
          </span>
        }
      />

      <div className="p-4 max-w-md mx-auto space-y-5">
        {/* 3D Aurora Hero App Card */}
        <Tilt3DCard maxTilt={8} className="relative overflow-hidden rounded-3xl ks-aurora-hero p-6 text-center text-white border border-[#FEB64D]/30 shadow-[0_20px_40px_-14px_rgba(0,57,22,0.55)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 ks-dot-grid opacity-50" />
          <AmbientParticles count={10} />
          <div className="relative z-10">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-22 h-22 mx-auto mb-3 ks-glass rounded-2xl p-3 flex items-center justify-center ks-float-slow"
            >
              <img
                src="/images/logo.png"
                alt="Kisan Saathi Icon"
                className="w-full h-full object-contain drop-shadow-[0_6px_16px_rgba(254,182,77,0.45)]"
                referrerPolicy="no-referrer"
              />
            </motion.div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEB64D]/20 border border-[#FEB64D]/40 text-[#FEB64D] text-[10px] font-bold uppercase tracking-wider mb-2 ks-shimmer">
              <Sparkles size={11} /> Zero Storage Hassle
            </span>
            <h2 className="font-display text-2xl leading-tight">Run as a Native App</h2>
            <p className="text-xs text-[#E0E4DC]/90 leading-relaxed max-w-[280px] mx-auto mt-1.5">
              Instant launch from your home screen with offline crop logs, mandi rates, and weather alerts.
            </p>
          </div>
        </Tilt3DCard>

        {/* Dynamic Native Prompt Button */}
        <AnimatePresence mode="wait">
          {canInstall ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] border-2 border-[#005223]/30 dark:border-[#8ED799]/40 p-5 rounded-2xl text-center space-y-3"
            >
              <div className="flex items-center justify-center gap-1.5 text-[#005223] dark:text-[#8ED799] font-bold text-xs uppercase tracking-wider">
                <Sparkles size={14} />
                <span>Compatible Browser Detected</span>
              </div>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">
                Your browser supports 1-click app installation. Tap below to add Kisan Saathi to your device.
              </p>
              <button
                type="button"
                onClick={() => { void triggerNativeInstall(); }}
                className="w-full min-h-[48px] bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:hover:bg-[#77C884] text-white dark:text-[#003916] text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
              >
                <Download size={18} />
                <span>Install Kisan Saathi Now</span>
              </button>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] p-4 rounded-2xl flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center shrink-0">
                <Info size={18} />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-xs font-bold uppercase text-[#835400] dark:text-[#FEB64D] tracking-wider">Manual Setup Guide</h3>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD] leading-relaxed">
                  Follow the 3 quick browser steps below to pin Kisan Saathi right on your home screen.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Key Benefits */}
        <section className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider flex items-center gap-1.5">
            <Star size={14} className="text-[#C4841D] dark:text-[#FEB64D]" /> App Mode Advantages
          </h3>

          <div className="space-y-2.5">
            <div className="flex items-center gap-3 p-3 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl">
              <div className="w-9 h-9 rounded-xl bg-[#005223]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center shrink-0">
                <Zap size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC]">Lightning Fast Launch</p>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">Opens full-screen directly from your home screen.</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl">
              <div className="w-9 h-9 rounded-xl bg-[#C4841D]/15 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D] flex items-center justify-center shrink-0">
                <WifiOff size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC]">Offline Resilience</p>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">View saved crops, dairy logs, and tasks with weak signal.</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 bg-[#F1F5ED] dark:bg-[#272B26] rounded-xl">
              <div className="w-9 h-9 rounded-xl bg-[#1A73E8]/10 dark:bg-blue-400/15 text-[#1A73E8] dark:text-blue-300 flex items-center justify-center shrink-0">
                <BellRing size={16} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC]">Smart Farm Alerts</p>
                <p className="text-xs text-[#404940] dark:text-[#BFC9BD]">Spray advisories, irrigation reminders & mandi shifts.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Selector */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#ECEFE7] dark:bg-[#272B26] p-1.5 rounded-2xl border border-[#BFC9BD]/50 dark:border-[#404940]">
          {[
            { id: 'android', label: 'Android', icon: <Chrome size={14} /> },
            { id: 'ios', label: 'iPhone', icon: <Apple size={14} /> },
            { id: 'desktop', label: 'Desktop', icon: <Monitor size={14} /> }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPlatform(item.id as 'android' | 'ios' | 'desktop');
                setActiveStep(0);
              }}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                platform === item.id
                  ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-sm'
                  : 'text-[#404940] dark:text-[#BFC9BD] hover:text-[#181D18] dark:hover:text-[#E0E4DC]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Step-by-Step Installation Cards */}
        <section className="bg-[#FFFFFF] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] rounded-2xl p-4 space-y-3">
          <div className="flex justify-between items-center gap-2">
            <h3 className="text-xs font-bold uppercase text-[#404940] dark:text-[#BFC9BD] tracking-wider">
              {platform === 'ios' ? 'Safari Steps' : platform === 'desktop' ? 'Desktop Steps' : 'Android Chrome Steps'}
            </h3>
            <span className="text-[10px] bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] px-2.5 py-0.5 rounded-full font-bold whitespace-nowrap">
              PWA Standard
            </span>
          </div>

          <div className="space-y-2.5">
            {currentSteps.map((step, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => { setActiveStep(idx); }}
                className={`w-full flex gap-3.5 items-start p-3.5 rounded-xl text-left transition-all border ${
                  idx === activeStep
                    ? 'bg-[#F1F5ED] dark:bg-[#272B26] border-[#005223]/30 dark:border-[#8ED799]/40'
                    : 'bg-transparent border-transparent hover:bg-[#F7FAF3] dark:hover:bg-[#181D18]'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-tabular shrink-0 ${
                    idx === activeStep
                      ? 'bg-[#005223] dark:bg-[#8ED799] text-white dark:text-[#003916]'
                      : 'bg-[#ECEFE7] dark:bg-[#272B26] text-[#404940] dark:text-[#BFC9BD]'
                  }`}
                >
                  {idx + 1}
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC]">{step.title}</h4>
                  <p className="text-xs text-[#404940] dark:text-[#BFC9BD] leading-relaxed">{step.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Security Assurance */}
        <div className="bg-[#003916] text-[#9FE9A9] p-4 rounded-2xl flex items-center justify-center gap-2.5 border border-[#236B38]">
          <ShieldCheck size={18} className="shrink-0 text-[#8ED799]" />
          <span className="text-[11px] font-semibold tracking-wide text-center">
            Safe, lightweight & ad-free — no app store download required
          </span>
        </div>
      </div>
    </div>
  );
}
