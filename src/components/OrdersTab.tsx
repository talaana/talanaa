import React, { useState } from 'react';
import { Transaction } from '../types';
import { ShoppingBag, ArrowUpRight, ArrowDownLeft, Truck, ShieldCheck, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatToman, formatGram, toPersianDigits } from '../utils';
import { Badge, Button, Card, EmptyState } from './ui';

interface OrdersTabProps {
  transactions: Transaction[];
  onBack: () => void;
}

export default function OrdersTab({ transactions, onBack }: OrdersTabProps) {
  const [filterType, setFilterType] = useState<'all' | 'investment' | 'physical'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (filterType === 'all') return true;
    if (filterType === 'investment') return tx.type === 'buy_gold' || tx.type === 'sell_gold';
    if (filterType === 'physical') return tx.type === 'buy_product';
    return true;
  });

  const filters: { id: 'all' | 'investment' | 'physical'; label: string }[] = [
    { id: 'all', label: 'همه' },
    { id: 'investment', label: 'سرمایه‌گذاری' },
    { id: 'physical', label: 'ویترین زیورآلات' },
  ];

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-5 text-start lg:max-w-none lg:px-6" id="orders-view">
      <div className="flex items-center gap-3 border-b border-line-soft pb-3">
        <Button variant="ghost" size="lg" onClick={onBack} title="بازگشت" aria-label="بازگشت">
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
        <h2 className="text-base font-bold text-text-strong">تاریخچه معاملات و فاکتورها</h2>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-text-strong">فاکتورها</h3>
        <Badge tone="neutral">تعداد کل: {toPersianDigits(transactions.length.toString())} مورد</Badge>
      </div>

      <div className="flex rounded-control border border-line bg-surface-sunken p-1" role="group" aria-label="فیلتر تراکنش‌ها">
        {filters.map((filter) => (
          <Button
            key={filter.id}
            variant={filterType === filter.id ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setFilterType(filter.id)}
            aria-pressed={filterType === filter.id}
            className="min-h-11 min-w-0 flex-1 px-2 text-2xs"
          >
            {filter.label}
          </Button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredTransactions.map((tx) => {
          const isExpanded = expandedId === tx.id;
          const detailsId = `transaction-details-${tx.id}`;
          const headerId = `transaction-header-${tx.id}`;
          const iconTone = tx.type === 'buy_gold'
            ? 'border-success-line bg-success-soft text-success'
            : tx.type === 'sell_gold'
              ? 'border-danger-line bg-danger-soft text-danger'
              : 'border-accent-soft bg-accent-softer text-accent-ink';

          return (
            <Card as="article" key={tx.id} padding="none" elevation="raised" className="overflow-hidden">
              <button
                type="button"
                id={headerId}
                onClick={() => toggleExpand(tx.id)}
                aria-expanded={isExpanded}
                aria-controls={detailsId}
                className="flex w-full items-center justify-between gap-3 p-4 text-start transition-colors hover:bg-surface-subtle"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-control border ${iconTone}`}>
                    {tx.type === 'buy_gold' && <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />}
                    {tx.type === 'sell_gold' && <ArrowUpRight className="h-5 w-5" aria-hidden="true" />}
                    {tx.type === 'buy_product' && <ShoppingBag className="h-5 w-5" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-text-strong">{toPersianDigits(tx.title)}</span>
                    <span className="mt-0.5 block text-2xs text-text-muted">{toPersianDigits(tx.date)}</span>
                  </div>
                </div>
                {isExpanded ? <ChevronUp className="h-5 w-5 shrink-0 text-text-muted" aria-hidden="true" /> : <ChevronDown className="h-5 w-5 shrink-0 text-text-muted" aria-hidden="true" />}
              </button>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    id={detailsId}
                    role="region"
                    aria-labelledby={headerId}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden border-t border-line bg-surface-subtle"
                  >
                    <div className="space-y-3 p-4 text-xs">
                      {tx.image && (
                        <img
                          src={tx.image}
                          alt={tx.title}
                          referrerPolicy="no-referrer"
                          width="64"
                          height="64"
                          className="h-16 w-16 rounded-card border border-line object-cover"
                        />
                      )}

                      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                        <div>
                          <dt className="text-2xs text-text-muted">کد رهگیری تراکنش</dt>
                          <dd className="mt-0.5 break-all font-mono text-xs font-bold text-text-strong">{toPersianDigits(tx.id)}</dd>
                        </div>
                        <div>
                          <dt className="text-2xs text-text-muted">وضعیت سند فاکتور</dt>
                          <dd className="mt-1"><Badge tone="success" size="sm"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />تأیید شده صنف طلا</Badge></dd>
                        </div>
                        {tx.weightGrams !== undefined && (
                          <div>
                            <dt className="text-2xs text-text-muted">وزن ناخالص</dt>
                            <dd className="tnum mt-0.5 text-xs font-bold text-text-strong" data-numeric="true">{formatGram(tx.weightGrams)} گرم</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-2xs text-text-muted">مبلغ نهایی تراکنش</dt>
                          <dd className="tnum mt-0.5 text-xs font-bold text-accent-ink" data-numeric="true">{formatToman(tx.amountToman)} تومان</dd>
                        </div>
                      </dl>

                      {tx.details && (
                        <p className="rounded-card border border-line bg-surface p-3 text-2xs leading-relaxed text-text-muted">
                          {toPersianDigits(tx.details)}
                        </p>
                      )}

                      {tx.type === 'buy_product' && (
                        <div className="space-y-3 rounded-card border border-accent-soft bg-accent-softer p-3">
                          <div className="flex items-center justify-between gap-3 text-xs font-bold text-accent-ink">
                            <span>وضعیت ارسال مرسوله فیزیکی</span>
                            <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
                          </div>
                          <ol className="flex items-center justify-between text-2xs" aria-label="مراحل ارسال">
                            <li className="flex flex-col items-center gap-1 text-center font-bold text-accent-ink">
                              <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
                              ثبت غرفه
                            </li>
                            <li className="mx-2 h-0.5 flex-1 bg-accent-soft" aria-hidden="true" />
                            <li className="flex flex-col items-center gap-1 text-center text-text-muted">
                              <span className="h-2.5 w-2.5 rounded-full bg-line-strong" aria-hidden="true" />
                              بیمه صنف طلا
                            </li>
                            <li className="mx-2 h-0.5 flex-1 bg-line" aria-hidden="true" />
                            <li className="flex flex-col items-center gap-1 text-center text-text-muted">
                              <span className="h-2.5 w-2.5 rounded-full bg-line-strong" aria-hidden="true" />
                              ارسال با پست
                            </li>
                          </ol>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          );
        })}

        {filteredTransactions.length === 0 && (
          <EmptyState
            className="rounded-card border border-line bg-surface"
            icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
            title="هنوز تراکنشی در این دسته‌بندی ثبت نشده است"
            description="پس از انجام اولین معامله، فاکتور و جزئیات آن اینجا نمایش داده می‌شود."
            action={<Button variant="secondary" onClick={onBack}>بازگشت به خانه</Button>}
          />
        )}
      </div>
    </div>
  );
}
