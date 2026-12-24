import React, { useRef, useState, useEffect } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  animate,
} from 'motion/react';

interface Tilt3DCardProps {
  key?: React.Key;
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  role?: string;
  tabIndex?: number;
  ariaLabel?: string;
}

/**
 * Interactive 3D perspective card with spring-physics tilt and moving specular glare.
 * Works smoothly on both desktop pointer hover and mobile touch interactions.
 */
export function Tilt3DCard({
  children,
  className = '',
  maxTilt = 9,
  glare = true,
  onClick,
  role,
  tabIndex,
  ariaLabel,
}: Tilt3DCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);

  const springConfig = { stiffness: 320, damping: 24, mass: 0.55 };
  const smoothX = useSpring(mx, springConfig);
  const smoothY = useSpring(my, springConfig);

  const rotateX = useTransform(smoothY, [0, 1], [maxTilt, -maxTilt]);
  const rotateY = useTransform(smoothX, [0, 1], [-maxTilt, maxTilt]);
  const glareX = useTransform(smoothX, [0, 1], ['0%', '100%']);
  const glareY = useTransform(smoothY, [0, 1], ['0%', '100%']);

  const [hovered, setHovered] = useState(false);

  const updatePointer = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mx.set(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)));
    my.set(Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)));
  };

  const resetPointer = () => {
    setHovered(false);
    mx.set(0.5);
    my.set(0.5);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
    }
  };

  return (
    <div className="ks-perspective h-full">
      <motion.div
        ref={ref}
        role={role ?? (onClick ? 'button' : undefined)}
        tabIndex={tabIndex ?? (onClick ? 0 : undefined)}
        aria-label={ariaLabel}
        onClick={onClick}
        onKeyDown={onClick ? handleKeyDown : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') setHovered(true);
          updatePointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => updatePointer(e.clientX, e.clientY)}
        onPointerUp={resetPointer}
        onPointerLeave={resetPointer}
        onPointerCancel={resetPointer}
        whileTap={{ scale: 0.965 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative overflow-hidden will-change-transform ${
          onClick ? 'cursor-pointer select-none' : ''
        } ${className}`}
      >
        {children}
        {glare && (
          <motion.div
            aria-hidden="true"
            style={{
              background: useTransform(
                [glareX, glareY],
                ([x, y]) =>
                  `radial-gradient(circle 140px at ${x} ${y}, rgba(255,255,255,0.18), transparent 72%)`
              ),
              opacity: hovered ? 1 : 0,
            }}
            className="pointer-events-none absolute inset-0 transition-opacity duration-200 z-20 rounded-[inherit]"
          />
        )}
      </motion.div>
    </div>
  );
}

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  useLocale?: boolean;
  duration?: number;
}

/**
 * Smooth spring-interpolated number counter for ₹ KPIs, yields, counts, and temperatures.
 */
export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  useLocale = true,
  duration = 0.85,
}: AnimatedCounterProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(safeTarget);
  const prevRef = useRef(0);

  useEffect(() => {
    const controls = animate(prevRef.current, safeTarget, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = safeTarget;
    return () => controls.stop();
  }, [safeTarget, duration]);

  const formatted = useLocale
    ? display.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : display.toFixed(decimals);

  return (
    <span className={`font-tabular ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Lightweight GPU-accelerated floating pollen / sunlight motes for hero banners.
 */
export function AmbientParticles({ count = 10, className = '' }: { count?: number; className?: string }) {
  const particles = Array.from({ length: count }).map((_, i) => ({
    left: `${(i * 19 + 7) % 94}%`,
    top: `${(i * 29 + 18) % 82}%`,
    size: i % 3 === 0 ? 5 : i % 2 === 0 ? 3.5 : 2.5,
    delay: `${(i * 0.7) % 5.5}s`,
    duration: `${6 + (i % 4) * 1.4}s`,
    gold: i % 2 === 0,
  }));

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {particles.map((p, idx) => (
        <span
          key={idx}
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
          className={`absolute rounded-full ks-float-drift ${
            p.gold ? 'bg-[#FEB64D]/70 shadow-[0_0_8px_rgba(254,182,77,0.8)]' : 'bg-[#9FE9A9]/65 shadow-[0_0_6px_rgba(159,233,169,0.7)]'
          }`}
        />
      ))}
    </div>
  );
}

/**
 * Glowing 3D radar dot for live statuses (weather spray window, cloud online, live mandi).
 */
export function PulseRadarDot({ color = 'emerald' }: { color?: 'emerald' | 'gold' | 'red' | 'blue' }) {
  const dotClass =
    color === 'gold'
      ? 'bg-[#FEB64D]'
      : color === 'red'
        ? 'bg-[#EF4444]'
        : color === 'blue'
          ? 'bg-[#3B82F6]'
          : 'bg-[#8ED799]';
  return (
    <span className="relative inline-flex h-2.5 w-2.5 items-center justify-center shrink-0" aria-hidden="true">
      <span className={`absolute inline-flex h-full w-full rounded-full ${dotClass} ks-pulse-ring`} />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${dotClass}`} />
    </span>
  );
}

/**
 * Glossy 3D depth progress bar with spring fill animation and subtle light shimmer.
 */
export function DepthProgressBar({
  percent,
  variant = 'emerald',
  heightClass = 'h-2.5',
}: {
  percent: number;
  variant?: 'emerald' | 'gold' | 'blue';
  heightClass?: string;
}) {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  const fillClass =
    variant === 'gold'
      ? 'from-[#835400] via-[#C4841D] to-[#FEB64D]'
      : variant === 'blue'
        ? 'from-[#1D4ED8] via-[#1A73E8] to-[#60A5FA]'
        : 'from-[#003916] via-[#005223] to-[#46B860] dark:from-[#46B860] dark:to-[#9FE9A9]';

  return (
    <div
      className={`w-full ${heightClass} rounded-full bg-[#ECEFE7] dark:bg-[#272B26] overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.16)]`}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className={`h-full rounded-full bg-gradient-to-r ${fillClass} ks-shimmer shadow-[0_0_10px_rgba(0,82,35,0.28)]`}
      />
    </div>
  );
}

/**
 * Animated AI laser scanner overlay for Disease Detector leaf photography.
 */
export function LaserScanOverlay() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-20">
      {/* Subtle glowing reticle corners */}
      <div className="absolute top-3 left-3 w-7 h-7 border-t-[3px] border-l-[3px] border-[#9FE9A9] rounded-tl-xl" />
      <div className="absolute top-3 right-3 w-7 h-7 border-t-[3px] border-r-[3px] border-[#9FE9A9] rounded-tr-xl" />
      <div className="absolute bottom-3 left-3 w-7 h-7 border-b-[3px] border-l-[3px] border-[#9FE9A9] rounded-bl-xl" />
      <div className="absolute bottom-3 right-3 w-7 h-7 border-b-[3px] border-r-[3px] border-[#9FE9A9] rounded-br-xl" />
      {/* Scanning green laser beam */}
      <div className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#9FE9A9] to-transparent shadow-[0_0_18px_4px_rgba(159,233,169,0.85)] ks-laser-line" />
      {/* Soft scan wash */}
      <div className="absolute inset-0 bg-[#005223]/18 backdrop-blur-[1px]" />
    </div>
  );
}

/**
 * Animated audio waveform bars for Kisan GPT listening / speaking states.
 */
export function VoiceWaveBars({ active = true, className = '' }: { active?: boolean; className?: string }) {
  const delays = ['0s', '0.18s', '0.32s', '0.12s', '0.26s'];
  return (
    <span aria-hidden="true" className={`inline-flex items-center gap-[3px] h-4 ${className}`}>
      {delays.map((delay, i) => (
        <span
          key={i}
          style={{ animationDelay: delay }}
          className={`w-[3px] h-full rounded-full bg-current origin-center ${active ? 'ks-wave-bar' : 'scale-y-[0.35]'}`}
        />
      ))}
    </span>
  );
}

/**
 * Staggered 3D entrance grid container and child tile.
 */
export function StaggerReveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren: delay,
            staggerChildren: 0.055,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerTile({
  children,
  className = '',
}: {
  key?: React.Key;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 18, scale: 0.96, rotateX: 8 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          rotateX: 0,
          transition: { type: 'spring', stiffness: 320, damping: 24 },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
