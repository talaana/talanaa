import React, { useState } from 'react';
import {
  CircleDollarSign, CalendarDays, Repeat, Hammer, Truck, History, Gift, Users, Coins,
} from 'lucide-react';
import { UserWallet } from '../types';
import BannerSlider from './BannerSlider';
import ServiceLoan from './ServiceLoan';
import ServiceInstallment from './ServiceInstallment';
import ServiceAutoOrder from './ServiceAutoOrder';
import ServiceDelivery from './ServiceDelivery';
import ServiceGiftCard from './ServiceGiftCard';
import ServiceZargar from './ServiceZargar';
import { Card } from './ui';

interface ServicesTabProps {
  onNavigateToTab: (tabId: string, categoryFilter?: string | null) => void;
  activeMetal: 'gold' | 'silver';
  wallet: UserWallet;
  goldPrice18k: number;
  silverPrice999: number;
  onServicePageToggle: (open: boolean) => void;
  onMutationPendingChange: (pending: boolean) => void;
  onToast: (msg: string) => void;
}

export default function ServicesTab({ onNavigateToTab, activeMetal, wallet, goldPrice18k, silverPrice999, onServicePageToggle, onMutationPendingChange, onToast }: ServicesTabProps) {
  const [servicePage, setServicePage] = useState<string | null>(null);

  const goldServices = [
    { id: 'loan', label: 'وام آنی', sub: 'بدون ضامن', icon: <CircleDollarSign className="h-5 w-5" /> },
    { id: 'installment', label: 'خرید قسطی', sub: 'بیمه صنف طلا', icon: <CalendarDays className="h-5 w-5" /> },
    { id: 'auto', label: 'سفارش خودکار', sub: 'خرید پس‌انداز', icon: <Repeat className="h-5 w-5" /> },
    { id: 'zargar', label: 'طرح زرگر', sub: 'سفارش آنلاین ملزومات', icon: <Hammer className="h-5 w-5" /> },
    { id: 'delivery', label: 'تحویل طلا', sub: 'پست بیمه‌شده', icon: <Truck className="h-5 w-5" /> },
    { id: 'history', label: 'تاریخچه', sub: 'تراکنش‌ها', icon: <History className="h-5 w-5" /> },
    { id: 'gift', label: 'کارت هدیه', sub: 'طرح شکیل سفارشی', icon: <Gift className="h-5 w-5" /> },
    { id: 'invite', label: 'دعوت از دوستان', sub: 'کد هدیه طلایی', icon: <Users className="h-5 w-5" /> },
  ];

  const silverServices = [
    { id: 'deposit', label: 'واریز', sub: 'شارژ صندوق', icon: <Coins className="h-5 w-5" /> },
    { id: 'withdraw', label: 'برداشت', sub: 'فروش و تسویه', icon: <CircleDollarSign className="h-5 w-5" /> },
    { id: 'delivery', label: 'تحویل نقره', sub: 'شمش فیزیکی ۹۹۹', icon: <Truck className="h-5 w-5" /> },
    { id: 'history', label: 'تاریخچه', sub: 'گزارش تراکنش‌ها', icon: <History className="h-5 w-5" /> },
  ];

  const services = activeMetal === 'gold' ? goldServices : silverServices;

  const handleServiceClick = (id: string) => {
    if (id === 'history') { onNavigateToTab('orders'); return; }
    if (id === 'invite') { onNavigateToTab('profile'); return; }
    if (id === 'deposit' || id === 'withdraw') { onNavigateToTab('trade'); return; }
    if (id === 'zargar') { onServicePageToggle(true); setServicePage('zargar'); return; }
    onServicePageToggle(true);
    setServicePage(id);
  };

  if (servicePage === 'zargar') return <ServiceZargar activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onMutationPendingChange={onMutationPendingChange} onToast={onToast} />;
  if (servicePage === 'loan') return <ServiceLoan wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={onToast} />;
  if (servicePage === 'installment') return <ServiceInstallment wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={onToast} />;
  if (servicePage === 'auto') return <ServiceAutoOrder wallet={wallet} activeMetal={activeMetal} goldPrice18k={goldPrice18k} silverPrice999={silverPrice999} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={onToast} />;
  if (servicePage === 'delivery') return <ServiceDelivery wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={onToast} />;
  if (servicePage === 'gift') return <ServiceGiftCard wallet={wallet} activeMetal={activeMetal} onBack={() => { onServicePageToggle(false); setServicePage(null); }} onToast={onToast} />;

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-5 text-start lg:max-w-none lg:px-6" id="services-view">
      <section className="space-y-2" aria-labelledby="active-offers-heading">
        <h2 id="active-offers-heading" className="text-sm font-bold text-text-strong">طرح‌ها و فرصت‌های فعال</h2>
        <BannerSlider />
      </section>

      <Card as="section" elevation="raised" padding="md" aria-labelledby="services-heading">
        <h3 id="services-heading" className="mb-3 text-sm font-bold text-text-strong">
          {activeMetal === 'gold' ? 'لیست خدمات طلا' : 'لیست خدمات نقره'}
        </h3>
        <div className="grid grid-cols-4 gap-2 lg:grid-cols-8" id={activeMetal === 'gold' ? 'gold-services-grid' : 'silver-services-grid'}>
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              onClick={() => handleServiceClick(service.id)}
              className="group flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-surface p-2.5 text-center transition-colors hover:border-accent-soft hover:bg-accent-softer"
            >
              <span className="grid h-10 w-10 place-items-center rounded-control border border-line bg-surface-subtle text-text-muted transition-colors group-hover:border-accent-soft group-hover:text-accent-ink">
                {service.icon}
              </span>
              <span className="text-2xs font-bold leading-tight text-text-strong">{service.label}</span>
              <span className="line-clamp-2 text-2xs leading-snug text-text-muted">{service.sub}</span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
