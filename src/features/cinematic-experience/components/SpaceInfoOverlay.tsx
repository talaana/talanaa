import React from 'react';
import { motion } from 'motion/react';
import { toPersianDigits } from '../utils/jalali';

interface Props {
  title: string;
  subtitle?: string;
  sceneIndex: number;
  sceneCount: number;
}

/** Overlay showing the current hall name and position within the journey. */
export default function SpaceInfoOverlay({ title, subtitle, sceneIndex, sceneCount }: Props) {
  return (
    <motion.div
      key={title}
      dir="rtl"
      className="absolute bottom-36 end-4 z-20 max-w-[min(20rem,calc(100vw-2rem))] sm:bottom-20 sm:end-8"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="mb-1.5 flex items-center gap-2 text-2xs font-bold text-accent">
        <span className="h-px w-6 bg-accent/50" />
        <span>تالار {toPersianDigits(sceneIndex + 1)} از {toPersianDigits(sceneCount)}</span>
      </div>
      <h2 className="text-2xl font-extrabold leading-tight text-white drop-shadow-lg sm:text-3xl">{title}</h2>
      {subtitle && <p className="mt-1 text-sm font-bold text-text-ink-muted">{subtitle}</p>}
    </motion.div>
  );
}
