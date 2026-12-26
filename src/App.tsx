/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { Home, Sprout, Tractor, MessageSquare, User, CloudOff, Store, Users, Calendar, BarChart3, Sparkles, Milk } from "lucide-react";
import './lib/i18n';
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import { ThemeProvider } from "./lib/ThemeContext";
import { useNotifications } from "./lib/useNotifications";
import { SplashScreen } from './screens/SplashScreen';
import { ErrorPage } from './screens/ErrorPage';
import { syncLocalData as syncLocalDataToFirestore } from './lib/dbClient';

// Route-level code splitting for faster startup on mobile networks
const HomeScreen = lazy(() => import("./screens/HomeScreen").then(m => ({ default: m.HomeScreen })));
const CropsScreen = lazy(() => import("./screens/CropsScreen").then(m => ({ default: m.CropsScreen })));
const DairyScreen = lazy(() => import("./screens/DairyScreen").then(m => ({ default: m.DairyScreen })));
const MarketScreen = lazy(() => import("./screens/MarketScreen").then(m => ({ default: m.MarketScreen })));
const AIScreen = lazy(() => import("./screens/AIScreen").then(m => ({ default: m.AIScreen })));
const ProfileScreen = lazy(() => import("./screens/ProfileScreen").then(m => ({ default: m.ProfileScreen })));
const CropLogScreen = lazy(() => import("./screens/CropLogScreen").then(m => ({ default: m.CropLogScreen })));
const DiseaseDetectorScreen = lazy(() => import("./screens/DiseaseDetectorScreen").then(m => ({ default: m.DiseaseDetectorScreen })));
const WeatherScreen = lazy(() => import("./screens/WeatherScreen").then(m => ({ default: m.WeatherScreen })));
const ReportsScreen = lazy(() => import("./screens/ReportsScreen").then(m => ({ default: m.ReportsScreen })));
const FinanceScreen = lazy(() => import("./screens/FinanceScreen").then(m => ({ default: m.FinanceScreen })));
const LoginScreen = lazy(() => import("./screens/LoginScreen").then(m => ({ default: m.LoginScreen })));
const RegisterScreen = lazy(() => import("./screens/RegisterScreen").then(m => ({ default: m.RegisterScreen })));
const TasksScreen = lazy(() => import("./screens/TasksScreen").then(m => ({ default: m.TasksScreen })));
const SettingsScreen = lazy(() => import("./screens/SettingsScreen").then(m => ({ default: m.SettingsScreen })));
const InventoryScreen = lazy(() => import("./screens/InventoryScreen").then(m => ({ default: m.InventoryScreen })));
const SoilHealthScreen = lazy(() => import("./screens/SoilHealthScreen").then(m => ({ default: m.SoilHealthScreen })));
const SchemesScreen = lazy(() => import("./screens/SchemesScreen").then(m => ({ default: m.SchemesScreen })));
const ShopScreen = lazy(() => import("./screens/ShopScreen").then(m => ({ default: m.ShopScreen })));
const LogisticsScreen = lazy(() => import("./screens/LogisticsScreen").then(m => ({ default: m.LogisticsScreen })));
const MachineryScreen = lazy(() => import("./screens/MachineryScreen").then(m => ({ default: m.MachineryScreen })));
const LaborScreen = lazy(() => import("./screens/LaborScreen").then(m => ({ default: m.LaborScreen })));
const D2CScreen = lazy(() => import("./screens/D2CScreen").then(m => ({ default: m.D2CScreen })));
const ConsumerHomeScreen = lazy(() => import("./screens/ConsumerHomeScreen").then(m => ({ default: m.ConsumerHomeScreen })));
const FarmerOrdersScreen = lazy(() => import("./screens/FarmerOrdersScreen").then(m => ({ default: m.FarmerOrdersScreen })));
const FarmerDirectoryScreen = lazy(() => import("./screens/FarmerDirectoryScreen").then(m => ({ default: m.FarmerDirectoryScreen })));
const SubscriptionsScreen = lazy(() => import("./screens/SubscriptionsScreen").then(m => ({ default: m.SubscriptionsScreen })));
const InstallAppScreen = lazy(() => import("./screens/InstallAppScreen").then(m => ({ default: m.InstallAppScreen })));

function ScreenLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-background dark:bg-[#121212]">
      <div className="animate-spin text-primary"><Tractor size={36} /></div>
    </div>
  );
}

function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();

  const isConsumer = user?.role === 'consumer';

  if (isConsumer) {
    const consumerItems = [
      { path: "/", icon: Store, label: "Market" },
      { path: "/directory", icon: Users, label: "Farmers" },
      { path: "/subscriptions", icon: Calendar, label: "Subs" },
      { path: "/profile", icon: User, label: t("profile") }
    ];
    const showNav = consumerItems.some(item => location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path)));
    if (!showNav) return null;

    return (
      <nav aria-label="Primary navigation" className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[400px] z-50 safe-area-bottom">
        <div className="flex justify-around items-center h-[68px] px-2 rounded-2xl bg-white/92 dark:bg-[#191D18]/92 backdrop-blur-xl border border-[#BFC9BD]/70 dark:border-[#404940] shadow-2xl">
          {consumerItems.map((item) => {
            const isActive = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
            const Icon = item.icon;
            return (
              <motion.button
                type="button"
                key={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => { navigate(item.path); }}
                whileTap={{ scale: 0.9 }}
                className={`flex flex-col items-center justify-center min-h-[48px] w-full gap-1 transition-colors rounded-xl ${
                  isActive
                    ? 'text-[#005223] dark:text-[#8ED799]'
                    : 'text-[#404940] dark:text-[#BFC9BD]'
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                <span className={`text-[11px] leading-tight ${isActive ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    );
  }

  const farmerPaths = ['/', '/crops', '/dairy', '/reports', '/finance', '/profile'];
  const showNav = farmerPaths.some(path => location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`)));
  if (!showNav) return null;

  const isRouteActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <nav aria-label="Primary navigation" className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[400px] z-50 safe-area-bottom">
      <div className="relative rounded-2xl px-2 py-1.5 bg-white/94 dark:bg-[#191D18]/92 backdrop-blur-xl border border-[#BFC9BD]/80 dark:border-[#404940] shadow-[0_14px_34px_-10px_rgba(0,57,22,0.22)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.75)] grid grid-cols-5 items-center">
        {[
          { path: '/', icon: Home, label: t('home', 'Home') },
          { path: '/crops', icon: Sprout, label: t('crops', 'Crops') },
        ].map((item) => {
          const active = isRouteActive(item.path);
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => { navigate(item.path); }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 ${
                active ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              <span className={`text-[11px] leading-tight ${active ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}

        {/* Elevated Glowing Center Kisan GPT Orb — exact Stitch match */}
        <div className="flex flex-col items-center justify-center -mt-6">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => { navigate('/ai'); }}
            aria-label="Open Kisan GPT AI Assistant"
            className="w-14 h-14 rounded-full bg-[#005223] text-white border-2 border-[#FEB64D] shadow-[0_8px_22px_rgba(0,82,35,0.35),0_0_0_4px_#F7FAF3] dark:bg-[#8ED799] dark:text-[#003916] dark:border-[#101410] dark:shadow-[0_0_24px_rgba(142,215,153,0.45),0_6px_16px_rgba(0,0,0,0.55)] flex items-center justify-center"
          >
            <Sparkles size={24} strokeWidth={2} aria-hidden="true" />
          </motion.button>
          <span className="text-[10.5px] font-medium text-[#005223] dark:text-[#8ED799] mt-0.5 whitespace-nowrap">
            Kisan GPT
          </span>
        </div>

        {[
          { path: '/dairy', icon: Milk, label: t('dairy', 'Dairy') },
          { path: '/reports', icon: BarChart3, label: t('reports', 'Reports') },
        ].map((item) => {
          const active = isRouteActive(item.path);
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => { navigate(item.path); }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 ${
                active ? 'text-[#005223] dark:text-[#8ED799]' : 'text-[#404940] dark:text-[#BFC9BD]'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              <span className={`text-[11px] leading-tight ${active ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function PageWrapper({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { user } = useAuth();
  const isConsumer = user?.role === 'consumer';
  const navPaths = isConsumer ? ['/', '/directory', '/subscriptions', '/profile'] : ['/', '/crops', '/dairy', '/reports', '/finance', '/profile'];
  const showNav = navPaths.some(path => location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`)));

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.99 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`${showNav ? 'pb-32' : 'pb-0'} max-w-md mx-auto bg-[#F7FAF3] dark:bg-[#101410] min-h-[100dvh] relative shadow-2xl shadow-[#003916]/12 dark:shadow-black/70`}
    >
      {children}
    </motion.div>
  );
}

function FloatingAIFab() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  if (['/ai', '/login', '/register'].includes(location.pathname)) return null;

  const isConsumer = user?.role === 'consumer';
  const navPaths = isConsumer ? ['/', '/directory', '/subscriptions', '/profile'] : ['/', '/crops', '/dairy', '/reports', '/finance', '/profile'];
  const showNav = navPaths.some(path => location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`)));

  // Hide corner FAB when Farmer dock already displays the elevated center Kisan GPT orb
  if (!isConsumer && showNav) return null;

  return (
    <motion.button
      type="button"
      onClick={() => { navigate('/ai'); }}
      aria-label="Ask Kisan GPT"
      whileHover={{ scale: 1.1, rotate: -4 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
      className={`fixed ${showNav ? 'bottom-24' : 'bottom-6'} right-4 bg-gradient-to-br from-[#005223] via-[#1B5E31] to-[#236B38] dark:from-[#8ED799] dark:to-[#56B868] text-white dark:text-[#003916] w-14 h-14 rounded-2xl z-50 flex items-center justify-center border border-[#FEB64D]/60 ks-orb-glow ks-float-slow ks-shimmer`}
    >
      <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-[#FEB64D] ks-pulse-ring" />
        <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-[#FEB64D] border-2 border-white dark:border-[#101410]" />
      </span>
      <MessageSquare size={22} aria-hidden="true" />
    </motion.button>
  );
}

function ProtectedFarmerRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'consumer') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function InnerApp() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // Call useNotifications here so the background interval runs while the app is active
  useNotifications();

  useEffect(() => {
    // Attempt database synchronization on boot
    void syncLocalDataToFirestore();

    const handleOnline = () => {
      setIsOnline(true);
      void syncLocalDataToFirestore();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (loading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-background dark:bg-[#121212]"><div className="animate-spin text-primary"><Tractor size={48} /></div></div>;
  }

  if (!user) {
    return (
      <div className="min-h-[100dvh] bg-gray-50 dark:bg-gray-900 overflow-hidden">
        <Suspense fallback={<ScreenLoader />}>
          <AnimatePresence mode="wait">
            <Routes location={location}>
              <Route path="/register" element={<PageWrapper><RegisterScreen /></PageWrapper>} />
              <Route path="*" element={<PageWrapper><LoginScreen /></PageWrapper>} />
            </Routes>
          </AnimatePresence>
        </Suspense>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECEFE7] dark:bg-[#0B0F0B] relative">
      {!isOnline && (
        <div className="fixed top-0 left-0 right-0 z-[60] bg-orange-500 text-white text-xs font-bold py-1.5 px-4 flex items-center justify-center space-x-2 shadow-md">
          <CloudOff size={14} />
          <span>Working Offline. Changes will sync later.</span>
        </div>
      )}
      <Suspense fallback={<ScreenLoader />}>
        <AnimatePresence mode="wait">
          <Routes location={location}>
            <Route path="/" element={<PageWrapper>{user.role === 'consumer' ? <ConsumerHomeScreen /> : <HomeScreen />}</PageWrapper>} />
            <Route path="/directory" element={<PageWrapper><FarmerDirectoryScreen /></PageWrapper>} />
            <Route path="/subscriptions" element={<PageWrapper><SubscriptionsScreen /></PageWrapper>} />
            <Route path="/crops" element={<PageWrapper><ProtectedFarmerRoute><CropsScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/crops/:id" element={<PageWrapper><ProtectedFarmerRoute><CropLogScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/disease" element={<PageWrapper><ProtectedFarmerRoute><DiseaseDetectorScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/dairy" element={<PageWrapper><ProtectedFarmerRoute><DairyScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/market" element={<PageWrapper><ProtectedFarmerRoute><MarketScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/finance" element={<PageWrapper><ProtectedFarmerRoute><FinanceScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/ai" element={<PageWrapper><AIScreen /></PageWrapper>} />
            <Route path="/profile" element={<PageWrapper><ProfileScreen /></PageWrapper>} />
            <Route path="/install-app" element={<PageWrapper><InstallAppScreen /></PageWrapper>} />
            <Route path="/weather" element={<PageWrapper><ProtectedFarmerRoute><WeatherScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/tasks" element={<PageWrapper><ProtectedFarmerRoute><TasksScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/reports" element={<PageWrapper><ProtectedFarmerRoute><ReportsScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/settings" element={<PageWrapper><SettingsScreen /></PageWrapper>} />
            <Route path="/inventory" element={<PageWrapper><ProtectedFarmerRoute><InventoryScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/soil-health" element={<PageWrapper><ProtectedFarmerRoute><SoilHealthScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/schemes" element={<PageWrapper><ProtectedFarmerRoute><SchemesScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/shop" element={<PageWrapper><ProtectedFarmerRoute><ShopScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/agri-orders" element={<PageWrapper><ProtectedFarmerRoute><FarmerOrdersScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/logistics" element={<PageWrapper><ProtectedFarmerRoute><LogisticsScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/machinery" element={<PageWrapper><ProtectedFarmerRoute><MachineryScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/labor" element={<PageWrapper><ProtectedFarmerRoute><LaborScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="/d2c" element={<PageWrapper><ProtectedFarmerRoute><D2CScreen /></ProtectedFarmerRoute></PageWrapper>} />
            <Route path="*" element={<PageWrapper><ErrorPage mode="404" /></PageWrapper>} />
          </Routes>
        </AnimatePresence>
      </Suspense>
      <FloatingAIFab />
      <BottomNav />
    </div>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 1500);
    return () => { clearTimeout(timer); };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <AnimatePresence mode="wait">
              {showSplash ? (
                <motion.div key="splash" className="fixed inset-0 z-[100] w-full bg-[#05291A] flex items-center justify-center" exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                  <div className="w-full max-w-md mx-auto h-full relative">
                    <SplashScreen />
                  </div>
                </motion.div>
              ) : (
                <motion.div key="app" className="h-full w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
                  <InnerApp />
                </motion.div>
              )}
            </AnimatePresence>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

