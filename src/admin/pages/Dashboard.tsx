import React, { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import { ErrorState, LoadingState, StatCard } from '../../components/ui';

export default function AdminDashboard() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await admin.stats());
    } catch (err) {
      setError(toUserError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingState label="در حال بارگذاری آمار مدیریت…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const cards = [
    { label: 'کل کاربران', value: stats?.total_users, tone: 'neutral' as const },
    stats?.total_tenants == null
      ? { label: 'محصولات', value: stats?.total_products, tone: 'neutral' as const }
      : { label: 'فروشگاه‌ها', value: stats?.total_tenants, tone: 'accent' as const },
    { label: 'تراکنش‌ها', value: stats?.total_transactions, tone: 'success' as const },
    {
      label: 'درآمد کل',
      value: stats?.total_revenue == null
        ? '—'
        : `${toPersianDigits(Math.round(stats.total_revenue / 1000000))} میلیون تومان`,
      tone: 'accent' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">داشبورد مدیریت</h2>
        <p className="mt-1 text-sm text-text-muted">نمای کلی فعالیت‌ها و شاخص‌های فروشگاه</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label}>
            <StatCard
              label={card.label}
              value={card.value == null ? '—' : toPersianDigits(String(card.value))}
              tone={card.tone}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
