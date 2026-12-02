import React, { useState, useEffect, useRef } from 'react';
import type { UserWallet, Transaction } from '../types';
import { Info, Check, AlertCircle, Download, Upload } from 'lucide-react';
import { toPersianDigits, formatToman, formatGram } from '../utils';
import { toUserError } from '../lib/errors';
import { Button, Card, Dialog, Input, TabPanel, Tabs } from './ui';

interface InvestmentTabProps {
  wallet: UserWallet;
  goldPrice18k: number;
  silverPrice999: number;
  priceTrend: 'up' | 'down' | 'stable';
  activeMetal: 'gold' | 'silver';
  onTransaction: (tx: Transaction) => Promise<void>;
}

export default function InvestmentTab({
  wallet,
  goldPrice18k,
  silverPrice999,
  activeMetal,
  onTransaction
}: InvestmentTabProps) {
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy');
  const [gramsInput, setGramsInput] = useState<string>('');
  const [tomanInput, setTomanInput] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionLockRef = useRef(false);
  const attemptRef = useRef<{ signature: string; id: string } | null>(null);

  const activePrice = activeMetal === 'gold' ? goldPrice18k : silverPrice999;
  const activeMetalLabel = activeMetal === 'gold' ? 'طلای ۱۸ عیار' : 'نقره ۹۹۹';
  const activeMetalUnit = 'گرم';
  const activeMetalHolding = activeMetal === 'gold' ? wallet.goldGrams : (wallet.silverGrams || 0);

  const handleGramsChange = (val: string) => {
    const rawVal = val.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());
    setGramsInput(rawVal);
    if (!rawVal || isNaN(Number(rawVal))) {
      setTomanInput('');
      return;
    }
    const calculated = Math.round(Number(rawVal) * activePrice);
    setTomanInput(calculated.toString());
  };

  const handleTomanChange = (val: string) => {
    const rawVal = val.replace(/[,٬]/g, '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());
    setTomanInput(rawVal);
    if (!rawVal || isNaN(Number(rawVal))) {
      setGramsInput('');
      return;
    }
    const calculated = Number(rawVal) / activePrice;
    setGramsInput(calculated.toFixed(4));
  };

  const setPresetGrams = (grams: number) => {
    handleGramsChange(grams.toString());
  };

  const setPresetToman = (toman: number) => {
    handleTomanChange(toman.toString());
  };

  const handleTradeTypeChange = (value: string) => {
    if (submissionLockRef.current) return;
    attemptRef.current = null;
    setTradeType(value as 'buy' | 'sell');
    setGramsInput('');
    setTomanInput('');
  };

  useEffect(() => {
    if (submissionLockRef.current) return;
    attemptRef.current = null;
    setGramsInput('');
    setTomanInput('');
  }, [activeMetal]);

  const handleExecuteTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionLockRef.current) return;

    const grams = Number(gramsInput);
    const toman = Number(tomanInput);

    if (!grams || grams <= 0 || !toman || toman <= 0) {
      setStatusMessage({ type: 'error', text: 'لطفاً مقدار معتبری وارد کنید.' });
      return;
    }

    const currentFormattedDate = toPersianDigits(
      new Date().toLocaleDateString('fa-IR') + ' ' +
      new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    );

    const signature = `${activeMetal}:${tradeType}:${grams}:${toman}`;
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = { signature, id: `tx-${crypto.randomUUID()}` };
    }
    const transactionId = attemptRef.current.id;

    let newTx: Transaction;

    if (tradeType === 'buy') {
      if (toman > wallet.cashToman) {
        setStatusMessage({
          type: 'error',
          text: `موجودی ریالی شما کافی نیست. حداکثر امکان خرید: ${formatGram(wallet.cashToman / activePrice)} گرم`
        });
        return;
      }

      newTx = {
        id: transactionId,
        type: 'buy_gold',
        title: `خرید ${activeMetalLabel} سرمایه‌گذاری`,
        date: currentFormattedDate,
        amountToman: toman,
        weightGrams: grams,
        metal: activeMetal,
        status: 'completed',
        details: `خرید ${activeMetalLabel} آب‌شده از صرافی سریع طلانا به نرخ هر گرم ${formatToman(activePrice)} تومان`
      };
    } else {
      if (grams > activeMetalHolding) {
        setStatusMessage({
          type: 'error',
          text: `موجودی ${activeMetalLabel} شما کافی نیست. حداکثر مقدار برای فروش: ${formatGram(activeMetalHolding)} گرم`
        });
        return;
      }

      newTx = {
        id: transactionId,
        type: 'sell_gold',
        title: `فروش ${activeMetalLabel} سرمایه‌گذاری`,
        date: currentFormattedDate,
        amountToman: toman,
        weightGrams: grams,
        metal: activeMetal,
        status: 'completed',
        details: `فروش ${activeMetalLabel} آب‌شده به صرافی سریع طلانا به نرخ هر گرم ${formatToman(activePrice)} تومان`
      };
    }

    submissionLockRef.current = true;
    setIsSubmitting(true);

    try {
      await onTransaction(newTx);
      setStatusMessage({
        type: 'success',
        text: tradeType === 'buy'
          ? `با موفقیت ${formatGram(grams)} گرم ${activeMetalLabel} خریداری شد!`
          : `با موفقیت ${formatGram(grams)} گرم ${activeMetalLabel} فروخته شد!`
      });
      setGramsInput('');
      setTomanInput('');
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: toUserError(error, 'ثبت معامله انجام نشد. دوباره تلاش کنید.')
      });
    } finally {
      submissionLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const closeStatusMessage = () => setStatusMessage(null);
  const presetClassName = 'min-h-11 min-w-0 whitespace-normal px-2 text-2xs leading-tight';

  return (
    <div
      className="mx-auto w-full min-w-0 max-w-md px-4 pb-2 pt-4 text-text lg:mx-0 lg:max-w-none lg:px-6 [&_[role=dialog]_button]:min-h-11 [&_[role=dialog]_button]:min-w-11"
      dir="rtl"
      id="investment-view"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          as="section"
          id="gold-trade-card"
          elevation="raised"
          padding="lg"
          className="min-w-0 lg:order-1"
          aria-label={`معامله ${activeMetalLabel}`}
        >
          <Tabs
            items={[
              {
                id: 'buy',
                label: `خرید ${activeMetal === 'gold' ? 'طلا' : 'نقره'}`,
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                disabled: isSubmitting
              },
              {
                id: 'sell',
                label: `فروش ${activeMetal === 'gold' ? 'طلا' : 'نقره'}`,
                icon: <Upload className="h-4 w-4" aria-hidden="true" />,
                disabled: isSubmitting
              }
            ]}
            value={tradeType}
            onChange={handleTradeTypeChange}
            aria-label="نوع معامله"
            className="mb-5 w-full [&_[role=tab]]:min-h-11 [&_[role=tab]]:flex-1"
          />

          <TabPanel id={tradeType} active className="space-y-4">
            <form onSubmit={handleExecuteTrade} className="space-y-4" aria-busy={isSubmitting}>
              <dl className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border border-line-soft bg-surface-subtle p-3 text-xs">
                <dt className="font-bold text-text-muted">
                  {tradeType === 'buy' ? 'موجودی کیف پول:' : `${activeMetalLabel} قابل معامله:`}
                </dt>
                <dd className="min-w-0 max-w-full break-words text-end font-extrabold text-text-strong tnum" data-numeric="true">
                  {tradeType === 'buy'
                    ? `${formatToman(wallet.cashToman)} تومان`
                    : `${formatGram(activeMetalHolding)} ${activeMetalUnit}`}
                </dd>
              </dl>

              <div className="space-y-4">
                <Input
                  id="input-trade-grams"
                  type="text"
                  label={`وزن درخواستی (${activeMetalUnit}):`}
                  value={gramsInput ? toPersianDigits(gramsInput) : ''}
                  onChange={(e) => handleGramsChange(e.target.value)}
                  placeholder={toPersianDigits('مثلاً ۰.۵')}
                  controlSize="lg"
                  inputMode="decimal"
                  suffix={activeMetalUnit}
                  disabled={isSubmitting}
                  dir="rtl"
                  autoComplete="off"
                  spellCheck={false}
                  className="text-start font-bold tnum"
                />

                <Input
                  id="input-trade-toman"
                  type="text"
                  label="معادل ارزش فاکتور (تومان):"
                  value={tomanInput ? toPersianDigits(/^\d+$/.test(tomanInput) ? Number(tomanInput).toLocaleString('en-US') : tomanInput) : ''}
                  onChange={(e) => handleTomanChange(e.target.value)}
                  placeholder={toPersianDigits('مثلاً ۵,۰۰۰,۰۰۰')}
                  controlSize="lg"
                  inputMode="numeric"
                  suffix="تومان"
                  disabled={isSubmitting}
                  dir="rtl"
                  autoComplete="off"
                  spellCheck={false}
                  className="text-start font-bold tnum"
                />
              </div>

              <div className="space-y-2">
                <p id="trade-presets-label" className="text-2xs font-bold text-text-muted">
                  مقادیر پیشنهادی سریع:
                </p>
                <div
                  role="group"
                  aria-labelledby="trade-presets-label"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {tradeType === 'buy' ? (
                    <>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetToman(1000000)} disabled={isSubmitting} className={presetClassName}>۱ میلیون</Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetToman(5000000)} disabled={isSubmitting} className={presetClassName}>۵ میلیون</Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetal === 'gold' ? 0.5 : 5)} disabled={isSubmitting} className={presetClassName}>
                        {activeMetal === 'gold' ? '۰.۵ گرم' : '۵ گرم'}
                      </Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetal === 'gold' ? 1 : 10)} disabled={isSubmitting} className={presetClassName}>
                        {activeMetal === 'gold' ? '۱ گرم' : '۱۰ گرم'}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetalHolding * 0.25)} disabled={isSubmitting} className={presetClassName}>۲۵٪ موجودی</Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetalHolding * 0.50)} disabled={isSubmitting} className={presetClassName}>۵۰٪ موجودی</Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetalHolding)} disabled={isSubmitting} className={presetClassName}>کل موجودی</Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setPresetGrams(activeMetal === 'gold' ? 0.1 : 1)} disabled={isSubmitting} className={presetClassName}>
                        {activeMetal === 'gold' ? '۰.۱ گرم' : '۱ گرم'}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <Button
                type="submit"
                variant={tradeType === 'buy' ? 'success' : 'danger'}
                size="lg"
                block
                loading={isSubmitting}
                disabled={isSubmitting}
                id="btn-trade-submit"
              >
                {isSubmitting
                  ? 'در حال ثبت معامله...'
                  : tradeType === 'buy'
                    ? `تأیید خرید ${activeMetalLabel}`
                    : `تأیید فروش ${activeMetalLabel}`}
              </Button>
            </form>
          </TabPanel>
        </Card>

        <Card as="aside" elevation="raised" padding="md" className="flex min-w-0 items-start gap-3" aria-labelledby="investment-info-title">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <h2 id="investment-info-title" className="text-sm font-bold text-text-strong">
              مکانیزم معاملات امن طلانا چگونه است؟
            </h2>
            <p className="text-2xs leading-relaxed text-text-muted">
              تمام خریدهای طلا و نقره به صورت سرمایه‌گذاری بدون کارمزد شمش آب‌شده ۱۸ عیار و ۹۹۹ در صندوق امانات طلانا ثبت می‌گردند. شما هر لحظه می‌توانید دارایی آنلاین خود را به صورت فیزیکی تحویل بگیرید یا در بخش «ویترین» با زیورآلات طلا معاوضه نمایید.
            </p>
          </div>
        </Card>
      </div>

      <Dialog
        open={statusMessage !== null}
        onClose={closeStatusMessage}
        title={statusMessage?.type === 'success' ? 'عملیات موفقیت‌آمیز بود' : 'خطا در عملیات'}
        description={statusMessage?.text}
        size="sm"
        footer={
          <Button id="btn-status-modal-close" variant="secondary" size="lg" block onClick={closeStatusMessage} data-autofocus>
            متوجه شدم
          </Button>
        }
      >
        <div id="status-modal" className="flex justify-center">
          <div className={`grid h-12 w-12 place-items-center rounded-full ${statusMessage?.type === 'success' ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'}`}>
            {statusMessage?.type === 'success'
              ? <Check className="h-6 w-6" aria-hidden="true" />
              : <AlertCircle className="h-6 w-6" aria-hidden="true" />}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
