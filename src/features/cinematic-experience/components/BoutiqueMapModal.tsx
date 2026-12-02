import React from 'react';
import { MapPin } from 'lucide-react';
import type { SequenceNode } from '../types/sequenceGraph';
import { Dialog } from '../../../components/ui';

interface Props {
  open: boolean;
  scenes: SequenceNode[];
  activeIndex: number;
  onClose: () => void;
  onTeleport: (index: number) => void;
}

export default function BoutiqueMapModal({ open, scenes, activeIndex, onClose, onTeleport }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      tone="ink"
      size="lg"
      title="نقشه بوتیک"
      description="موقعیت فعلی شما و مسیر جابه‌جایی بین تالارها"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-white/10 bg-surface-ink-raised">
        <div className="absolute inset-y-6 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-white/10" />
        {scenes.map((scene, index) => {
          const side = index % 2 === 0 ? 'end-[8%]' : 'start-[8%]';
          const row = Math.floor(index / 2);
          const top = 12 + row * 34;
          const isActive = index === activeIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => { onTeleport(index); onClose(); }}
              aria-current={isActive ? 'location' : undefined}
              className={`absolute ${side} flex min-h-14 w-[38%] flex-col items-center justify-center rounded-card border px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? 'border-accent/60 bg-accent/10 text-white'
                  : 'border-white/10 bg-black/20 text-text-ink-muted hover:border-white/25 hover:bg-black/40 hover:text-white'
              }`}
              style={{ top: `${top}%` }}
            >
              <span className="text-2xs font-bold leading-tight">{scene.title}</span>
              {isActive && (
                <span className="mt-1 flex items-center gap-1 text-2xs font-bold text-accent">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  موقعیت شما
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-2xs leading-relaxed text-text-ink-muted">
        برای جابه‌جایی آنی بین تالارها، روی هر بخش کلیک کنید.
      </p>
    </Dialog>
  );
}
