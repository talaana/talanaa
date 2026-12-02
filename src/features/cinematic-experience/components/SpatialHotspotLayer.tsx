import React from 'react';
import { motion } from 'motion/react';
import type { Hotspot } from '../types/sequenceGraph';

interface Props {
  hotspots: Hotspot[];
  onHotspotClick: (hotspot: Hotspot) => void;
}

export default function SpatialHotspotLayer({ hotspots, onHotspotClick }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {hotspots.map(hotspot => (
        <motion.button
          key={hotspot.id}
          type="button"
          onClick={() => onHotspotClick(hotspot)}
          aria-label={hotspot.label}
          className="group pointer-events-auto absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          style={{ left: `${hotspot.x * 100}%`, top: `${hotspot.y * 100}%` }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
          <span className="absolute inset-0 animate-ping rounded-full border-2 border-accent/70" aria-hidden="true" />
          <span className="absolute -inset-2 rounded-full border border-accent/40" aria-hidden="true" />
          <span className="relative block h-4 w-4 rounded-full bg-accent shadow-[0_0_12px_rgba(202,138,4,0.9)] ring-2 ring-white/80 transition-transform group-hover:scale-125" aria-hidden="true" />
          <span className="pointer-events-none absolute top-full mt-1 whitespace-nowrap rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-2xs font-bold text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus:opacity-100">
            {hotspot.label}
          </span>
        </motion.button>
      ))}
    </div>
  );
}
