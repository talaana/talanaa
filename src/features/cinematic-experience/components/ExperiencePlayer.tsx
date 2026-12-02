import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Map as MapIcon, Volume2, VolumeX, Gem, ShoppingBag } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { ExperienceGraph, GraphEdge, Hotspot, SequenceNode } from '../types/sequenceGraph';
import type { GoldProduct } from '../types/goldProduct';
import { compileGraph, indexOfSequence } from '../lib/runtime';
import { toPersianDigits } from '../utils/jalali';
import { getAudioEngine } from '../services/AudioAmbienceEngine';
import { findDemoProduct } from '../data/demoCatalog';
import { BagStore } from '../services/BagStore';
import VideoExperienceManager, { useScrollSwipeNavigate } from './VideoExperienceManager';
import SpatialHotspotLayer from './SpatialHotspotLayer';
import HotspotDetailModal from './HotspotDetailModal';
import SpaceInfoOverlay from './SpaceInfoOverlay';
import NavigationTimeline from './NavigationTimeline';
import BoutiqueMapModal from './BoutiqueMapModal';
import VipAppointmentWizard from './VipAppointmentWizard';

interface TransitionState {
  edge: GraphEdge;
  forward: boolean;
  from: SequenceNode;
  to: SequenceNode;
}

interface Props {
  graph: ExperienceGraph;
  rawGoldPerGramToman: number;
  onDirectPurchase: (product: GoldProduct) => void;
  onFirstGesture?: () => void;
  header?: React.ReactNode;
}

/**
 * Shared cinematic player — sequence nodes + transition edges driven by
 * scroll/swipe. Timeline and map teleport jump without playing edge video.
 */
export default function ExperiencePlayer({
  graph,
  rawGoldPerGramToman,
  onDirectPurchase,
  onFirstGesture,
  header,
}: Props) {
  const view = useMemo(() => compileGraph(graph), [graph]);
  const audio = getAudioEngine();

  const [activeId, setActiveId] = useState<string | null>(view.entryNodeId);
  const [transition, setTransition] = useState<TransitionState | null>(null);
  const [muted, setMuted] = useState(true);
  const [selectedHotspot, setSelectedHotspot] = useState<Hotspot | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const [vipProductTitle, setVipProductTitle] = useState<string | undefined>(undefined);
  const [bagCount, setBagCount] = useState(BagStore.count());
  const [gestureDone, setGestureDone] = useState(false);

  // Keep active id in sync when the compiled graph changes.
  useEffect(() => {
    if (!activeId || !view.sequences.some((s) => s.id === activeId)) {
      setActiveId(view.entryNodeId);
    }
  }, [view, activeId]);

  const sequence = view.sequences.find((s) => s.id === activeId) ?? view.sequences[0] ?? null;
  const activeIndex = sequence ? indexOfSequence(view, sequence.id) : 0;

  useEffect(() => {
    const unsub = BagStore.subscribe(() => setBagCount(BagStore.count()));
    return unsub;
  }, []);

  useEffect(() => {
    return () => {
      audio.stop();
    };
  }, [audio]);

  const handleGesture = useCallback(() => {
    if (!gestureDone) {
      audio.resume();
      audio.start();
      audio.setMuted(muted);
      setGestureDone(true);
      onFirstGesture?.();
    }
  }, [gestureDone, muted, audio, onFirstGesture]);

  const toggleMute = useCallback(() => {
    audio.resume();
    audio.start();
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  }, [muted, audio]);

  const beginTransition = useCallback(
    (dir: 'forward' | 'reverse') => {
      if (transition || !sequence) return;
      const nb = view.neighbors[sequence.id];
      const step = dir === 'forward' ? nb?.forward : nb?.reverse;
      if (!step) return;
      const to = view.sequences.find((s) => s.id === step.nodeId);
      if (!to) return;
      setTransition({
        edge: step.edge,
        forward: step.forward,
        from: sequence,
        to,
      });
    },
    [transition, sequence, view],
  );

  const onTransitionComplete = useCallback(() => {
    setTransition((t) => {
      if (t) setActiveId(t.to.id);
      return null;
    });
  }, []);

  useScrollSwipeNavigate(!transition && !mapOpen && !vipOpen && !selectedHotspot, () => beginTransition('forward'), () => beginTransition('reverse'));

  const teleport = useCallback((index: number) => {
    const next = view.sequences[index];
    if (!next || transition) return;
    setActiveId(next.id);
    setMapOpen(false);
  }, [view.sequences, transition]);

  const resolveProduct = useCallback((hotspot: Hotspot): GoldProduct | null => {
    return findDemoProduct(hotspot.productId) ?? null;
  }, []);

  const currentProduct = selectedHotspot ? resolveProduct(selectedHotspot) : null;
  const idle = !transition;

  return (
    <div
      dir="rtl"
      className="relative h-[100dvh] w-full overflow-hidden bg-surface-ink font-sans text-white"
      onPointerDown={handleGesture}
    >
      <VideoExperienceManager
        sequence={sequence}
        transition={transition}
        onTransitionComplete={onTransitionComplete}
      />

      {header}

      {idle && sequence && (
        <SpatialHotspotLayer
          hotspots={sequence.hotspots}
          onHotspotClick={(hs) => setSelectedHotspot(hs)}
        />
      )}

      {sequence && (
        <SpaceInfoOverlay
          title={sequence.title}
          subtitle={sequence.subtitle}
          sceneIndex={activeIndex}
          sceneCount={view.sequences.length}
        />
      )}

      {view.sequences.length > 1 && (
        <NavigationTimeline
          scenes={view.sequences}
          activeIndex={activeIndex}
          onSelect={teleport}
        />
      )}

      {/* Hint */}
      {idle && view.sequences.length > 1 && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <p className="text-2xs font-bold text-amber-100/70">
            اسکرول یا سوایپ برای حرکت بین تالارها
          </p>
        </div>
      )}

      <div className="absolute start-4 top-16 z-20 flex items-center gap-2">
        <Button
          onClick={() => setMapOpen(true)}
          aria-label="نقشه بوتیک"
          variant="ink"
          size="lg"
          className="rounded-full border-white/20 bg-black/40 backdrop-blur-md hover:bg-black/60"
        >
          <MapIcon className="h-5 w-5" aria-hidden="true" />
        </Button>
        <Button
          onClick={toggleMute}
          aria-label={muted ? 'فعال کردن صدا' : 'قطع صدا'}
          aria-pressed={!muted}
          variant="ink"
          size="lg"
          className="rounded-full border-white/20 bg-black/40 backdrop-blur-md hover:bg-black/60"
        >
          {muted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
        </Button>
      </div>

      <div className="absolute bottom-16 start-4 z-20 flex items-center gap-2 sm:bottom-4">
        <Button
          onClick={() => { setVipProductTitle(undefined); setVipOpen(true); }}
          variant="secondary"
          className="min-h-11 border-white/15 bg-white text-slate-950 hover:bg-accent-softer"
        >
          <Gem className="h-4 w-4" aria-hidden="true" /> رزرو VIP و مشاوره
        </Button>
        <Button
          onClick={() => setVipOpen(true)}
          variant="ink"
          size="lg"
          className="relative rounded-full border-white/20 bg-black/40 backdrop-blur-md hover:bg-black/60"
          aria-label="سبد خرید"
        >
          <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          {bagCount > 0 && (
            <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent-soft px-1 text-2xs font-extrabold text-accent-ink">
              {toPersianDigits(bagCount)}
            </span>
          )}
        </Button>
      </div>

      <HotspotDetailModal
        product={currentProduct}
        rawGoldPerGramToman={rawGoldPerGramToman}
        onClose={() => setSelectedHotspot(null)}
        onAddToBag={(p) => { BagStore.add(p); setSelectedHotspot(null); }}
        onDirectPurchase={(p) => { onDirectPurchase(p); setSelectedHotspot(null); }}
        onBookVip={() => { setVipProductTitle(currentProduct?.title); setSelectedHotspot(null); setVipOpen(true); }}
      />
      <BoutiqueMapModal
        open={mapOpen}
        scenes={view.sequences}
        activeIndex={activeIndex}
        onClose={() => setMapOpen(false)}
        onTeleport={teleport}
      />
      <VipAppointmentWizard open={vipOpen} onClose={() => setVipOpen(false)} productTitle={vipProductTitle} />
    </div>
  );
}
