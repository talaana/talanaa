import React from 'react';
import { ArrowRight, Sparkles, ShoppingBag, TrendingUp, Info } from 'lucide-react';
import { toPersianDigits } from '../utils';
import { Badge, Button, Card } from './ui';

interface NotificationsTabProps {
  onBack: () => void;
}

const iconTones: Record<string, string> = {
  market: 'border-success-line bg-success-soft text-success-ink',
  order: 'border-accent-soft bg-accent-softer text-accent-ink',
  info: 'border-info-line bg-info-soft text-info-ink',
  system: 'border-line bg-surface-sunken text-text-muted',
};

export default function NotificationsTab({ onBack }: NotificationsTabProps) {
  const notifications = [
    {
      id: 1,
      title: 'افزایش قیمت طلا',
      text: 'طلای ۱۸ عیار با رشد ۱.۲۵٪ به ۷,۴۵۲,۳۰۰ تومان رسید.',
      unread: true,
      time: '۱۰ دقیقه پیش',
      type: 'market',
      icon: <TrendingUp className="h-5 w-5" />,
    },
    {
      id: 2,
      title: 'سفارش موفق زیورآلات',
      text: 'خرید انگشتر طرح اسلیمی ثبت شد و آماده ارسال از گالری زرین است.',
      unread: false,
      time: 'دیروز',
      type: 'order',
      icon: <ShoppingBag className="h-5 w-5" />,
    },
    {
      id: 3,
      title: 'بروزرسانی بازار طلانا',
      text: 'طلافروشی جدید «گالری مهر» به ویترین طلانا اضافه شد. از کارهای جدید دیدن کنید.',
      unread: false,
      time: '۲ روز پیش',
      type: 'info',
      icon: <Sparkles className="h-5 w-5" />,
    },
    {
      id: 4,
      title: 'امنیت حساب کاربری',
      text: 'ورود با اثر انگشت برای امنیت بالاتر به بخش تنظیمات طلانا اضافه شد.',
      unread: false,
      time: '۴ روز پیش',
      type: 'system',
      icon: <Info className="h-5 w-5" />,
    },
  ];

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-5 text-start lg:max-w-none lg:px-6" id="notifications-view">
      <div className="flex items-center gap-3 border-b border-line-soft pb-3">
        <Button variant="ghost" size="lg" onClick={onBack} title="بازگشت" aria-label="بازگشت">
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
        <h2 className="text-base font-bold text-text-strong">اطلاع‌رسانی و اخبار طلانا</h2>
      </div>

      <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
        {notifications.map((notification) => (
          <li key={notification.id}>
            <Card
              as="article"
              padding="md"
              elevation={notification.unread ? 'raised' : 'flat'}
              className={`flex items-start gap-3 ${notification.unread ? 'border-accent-soft bg-accent-softer' : ''}`}
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-control border ${iconTones[notification.type]}`}>
                {notification.icon}
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-text-strong">{notification.title}</h3>
                  <div className="flex items-center gap-2">
                    <time className="text-2xs text-text-muted">{toPersianDigits(notification.time)}</time>
                    {notification.unread && <Badge tone="accent" size="sm">جدید</Badge>}
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-text-muted">{toPersianDigits(notification.text)}</p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
