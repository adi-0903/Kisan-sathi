import React from 'react';
import { motion } from 'motion/react';

export function BrandLogo({ size = 120, className = '' }: { size?: number; className?: string }) {
  return (
    <motion.div
      className={`relative flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      whileHover={{ scale: 1.05 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      <img
        src="/images/logo.png"
        alt="Kisan Saathi Logo"
        className="w-full h-full object-contain select-none drop-shadow-[0_4px_14px_rgba(253,224,71,0.28)]"
      />
    </motion.div>
  );
}
