import React, { useState, useEffect } from 'react';
import { Bell, User, WifiOff, Shield } from 'lucide-react';
import { formatToman } from '../utils';
import { Button } from './ui';

interface HeaderProps {
  userName: string;
  onNavigateToTab: (tabId: string) => void;
  activeMetal: 'gold' | 'silver';
  onMetalChange: (metal: 'gold' | 'silver') => void;
  goldPrice18k: number;
  silverPrice999: number;
  platformName?: string;
  platformLogo?: string;
  isMarketplace?: boolean;
  showAdminButton?: boolean;
  onGoToAdmin?: () => void;
  silverTabColor?: string;
  brandColor?: string;
  disabled?: boolean;
}

export default function Header({
  onNavigateToTab,
  activeMetal,
  onMetalChange,
  goldPrice18k,
  silverPrice999,
  platformName = 'طلانا',
  platformLogo = '/talana_logo.png',
  showAdminButton = false,
  onGoToAdmin,
  silverTabColor = 'var(--color-line-ink)',
  brandColor = 'var(--color-accent)',
  disabled = false,
}: HeaderProps) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const activePrice = activeMetal === 'gold' ? goldPrice18k : silverPrice999;
  const activeColor = activeMetal === 'gold' ? brandColor : silverTabColor;

  return (
    <header className="sticky top-0 z-50 border-b border-line-soft bg-surface shadow-raised" id="app-header" role="banner">
      <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3 lg:max-w-none lg:px-6">
        <Button
          variant="ghost"
          size="lg"
          onClick={() => onNavigateToTab('profile')}
          title="حساب کاربری"
          aria-label="پروفایل کاربری"
          id="btn-header-profile"
          disabled={disabled}
        >
          <User className="h-6 w-6" style={{ color: activeColor }} aria-hidden="true" />
        </Button>

        <div className="flex min-w-0 items-center gap-2">
          {!isOnline && (
            <WifiOff className="h-4 w-4 shrink-0 text-warning" title="آفلاین - حالت محلی" aria-label="آفلاین" role="img" />
          )}
          <img
            src={platformLogo}
            className="h-7 w-7 shrink-0 rounded-control object-cover"
            alt={`لوگو ${platformName}`}
            referrerPolicy="no-referrer"
            width="28"
            height="28"
          />
          <span className="truncate text-sm font-bold text-text-strong">{platformName}</span>
        </div>

        <div className="flex items-center gap-1">
          {showAdminButton && onGoToAdmin && (
            <Button variant="ghost" size="lg" onClick={onGoToAdmin} title="پنل مدیریت" aria-label="پنل مدیریت" disabled={disabled}>
              <Shield className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="lg"
            onClick={() => onNavigateToTab('notifications')}
            className="relative"
            id="btn-header-bell"
            title="اطلاع‌رسانی"
            aria-label="اعلان‌ها"
            disabled={disabled}
          >
            <Bell className="h-6 w-6" aria-hidden="true" />
            <span className="absolute end-1 top-1 h-1.5 w-1.5 rounded-full bg-danger" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-md px-4 lg:max-w-none lg:px-6">
        <div className="mt-2 flex w-full gap-1 rounded-card border border-line bg-surface-sunken p-1" id="metal-switcher" role="group" aria-label="انتخاب فلز">
          <Button
            variant={activeMetal === 'gold' ? 'soft' : 'secondary'}
            size="lg"
            onClick={() => onMetalChange('gold')}
            aria-pressed={activeMetal === 'gold'}
            disabled={disabled}
            className="min-w-0 flex-1"
            style={activeMetal === 'gold' ? { backgroundColor: brandColor, color: 'var(--color-text-inverse)' } : undefined}
          >
            <img src="/assets/gold.png" alt="" className={`h-7 w-7 object-contain ${activeMetal === 'gold' ? 'brightness-0 invert' : ''}`} />
            طلا
          </Button>
          <Button
            variant={activeMetal === 'silver' ? 'soft' : 'secondary'}
            size="lg"
            onClick={() => onMetalChange('silver')}
            aria-pressed={activeMetal === 'silver'}
            disabled={disabled}
            className="min-w-0 flex-1"
            style={activeMetal === 'silver' ? { backgroundColor: silverTabColor, color: 'var(--color-text-inverse)' } : undefined}
          >
            <img src="/assets/silver.png" alt="" className="h-7 w-7 object-contain" />
            نقره
          </Button>
        </div>
      </div>

      <div
        className={`mx-auto mt-2 flex max-w-md items-center justify-between gap-3 rounded-card border px-4 py-2.5 text-xs font-bold lg:max-w-none lg:px-6 ${activeMetal === 'gold' ? 'border-accent-soft bg-accent-softer' : 'border-line bg-surface-sunken'}`}
        style={{ color: activeColor }}
        id="header-live-price"
        data-numeric="true"
      >
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: activeColor }} />
          </span>
          <span className="font-bold">نرخ لحظه‌ای {activeMetal === 'gold' ? 'طلا' : 'نقره'}:</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="tnum text-sm font-bold">{formatToman(activePrice)}</span>
          <span className="text-2xs font-bold">تومان / گرم</span>
        </div>
      </div>
    </header>
  );
}
