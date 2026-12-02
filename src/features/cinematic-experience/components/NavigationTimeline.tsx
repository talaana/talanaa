import React from 'react';
import type { SequenceNode } from '../types/sequenceGraph';

interface Props {
  scenes: SequenceNode[];
  activeIndex: number;
  onSelect: (index: number) => void;
}

export default function NavigationTimeline({ scenes, activeIndex, onSelect }: Props) {
  return (
    <div dir="rtl" className="absolute inset-x-0 bottom-5 z-20 flex justify-center px-3">
      <nav aria-label="تالارهای بوتیک" className="custom-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-black/40 px-2 py-1 backdrop-blur-md">
        {scenes.map((scene, index) => (
          <button
            key={scene.id}
            type="button"
            onClick={() => onSelect(index)}
            aria-label={scene.title}
            aria-current={index === activeIndex ? 'step' : undefined}
            title={scene.title}
            className="group grid h-11 min-w-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span
              className={`block rounded-full transition-all ${
                index === activeIndex
                  ? 'w-8 h-2.5 bg-accent'
                  : 'h-2.5 w-2.5 bg-white/30 group-hover:bg-white/60'
              }`}
            />
          </button>
        ))}
      </nav>
    </div>
  );
}
