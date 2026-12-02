import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { GoldProduct } from '../types/goldProduct';
import { CampaignStorage, getDefaultCampaign } from '../services/CampaignStorage';
import ExperiencePlayer from '../components/ExperiencePlayer';

interface Props {
  /** Live gold gram price (18K) in Toman. */
  rawGoldPerGramToman: number;
  /** Entry points preserved from the legacy landing page. */
  onEnterMarketplace: () => void;
  onEnterStore: (slug: string) => void;
  onStartBuilding: (type?: 'marketplace' | 'store' | 'supplier') => void;
  /** Direct purchase handler — wired to the host transaction API. */
  onDirectPurchase: (product: GoldProduct) => void;
}

/**
 * Feature A — the ultra-luxury cinematic main landing. Replaces the static
 * landing page with the shared scene engine; legacy entry points still work.
 */
export default function MainJewelryExperienceLanding({
  rawGoldPerGramToman,
  onEnterMarketplace,
  onEnterStore,
  onStartBuilding,
  onDirectPurchase,
}: Props) {
  const [campaign] = useState(() => CampaignStorage.getBySlug('default') ?? getDefaultCampaign());

  const header = (
    <header className="absolute top-0 right-0 left-0 z-30 pointer-events-none">
      <div dir="rtl" className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <button
          onClick={onEnterMarketplace}
          className="pointer-events-auto flex min-h-11 items-center gap-2 text-sm font-extrabold text-white drop-shadow-lg"
        >
          <img src="/talana_logo.png" alt="" className="h-9 w-9 rounded-xl object-cover" />
          <span>طلانا</span>
        </button>
        <nav aria-label="ناوبری اصلی" className="pointer-events-auto hidden items-center gap-2 text-2xs font-bold text-amber-100/80 md:flex">
          <button onClick={() => onStartBuilding()} className="min-h-11 rounded-control px-3 transition-colors hover:bg-white/10 hover:text-white">ساخت فروشگاه</button>
          <button onClick={() => onEnterStore('pars-gold')} className="min-h-11 rounded-control px-3 transition-colors hover:bg-white/10 hover:text-white">فروشگاه نمونه</button>
          <button onClick={onEnterMarketplace} className="min-h-11 rounded-control px-3 transition-colors hover:bg-white/10 hover:text-white">بازارچه</button>
        </nav>
        <Button
          onClick={onEnterMarketplace}
          variant="ink"
          className="pointer-events-auto min-h-11 px-4 text-2xs"
        >
          ورود به بازارچه <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </header>
  );

  return (
    <ExperiencePlayer
      graph={campaign.graph}
      rawGoldPerGramToman={rawGoldPerGramToman}
      onDirectPurchase={onDirectPurchase}
      header={header}
    />
  );
}
