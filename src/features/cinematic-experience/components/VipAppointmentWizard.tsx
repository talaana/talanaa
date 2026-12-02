import React, { useCallback, useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, ChevronLeft } from 'lucide-react';
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS,
  jalaliMonthDays,
  jalaliWeekday,
  todayJalali,
  formatJalali,
  toPersianDigits,
} from '../utils/jalali';
import { Button, Dialog, Input } from '../../../components/ui';

interface Props {
  open: boolean;
  onClose: () => void;
  productTitle?: string;
}

const SALONS = [
  'سالن اختصاصی الماس',
  'سالن خصوصی VIP',
  'اتاق مشاوره طراحی سه‌بعدی',
];

const CONSULT_TYPES = [
  'رزرو پرو قطعه',
  'طراحی سفارشی سه‌بعدی',
  'مشاوره سرمایه‌گذاری طلا',
];

export default function VipAppointmentWizard({ open, onClose, productTitle }: Props) {
  const today = useMemo(() => todayJalali(), []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewDate, setViewDate] = useState({ year: today.year, month: today.month });
  const [salon, setSalon] = useState(SALONS[0]);
  const [consultType, setConsultType] = useState(CONSULT_TYPES[0]);
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const grid = useMemo(() => buildMonthGrid(viewDate.year, viewDate.month), [viewDate]);

  const prevMonth = () => {
    setViewDate(current => current.month === 1
      ? { year: current.year - 1, month: 12 }
      : { year: current.year, month: current.month - 1 });
  };
  const nextMonth = () => {
    setViewDate(current => current.month === 12
      ? { year: current.year + 1, month: 1 }
      : { year: current.year, month: current.month + 1 });
  };

  const submit = () => {
    if (phone.replace(/\D/g, '').length !== 11) {
      setError('شماره موبایل باید ۱۱ رقم باشد.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  const reset = useCallback(() => {
    setSubmitted(false);
    setSelectedDate(today);
    setSalon(SALONS[0]);
    setConsultType(CONSULT_TYPES[0]);
    setPhone('');
    setError('');
  }, [today]);

  const close = useCallback(() => {
    onClose();
    window.setTimeout(reset, 250);
  }, [onClose, reset]);

  return (
    <Dialog
      open={open}
      onClose={close}
      tone="ink"
      presentation="sheet"
      size="md"
      title="رزرو VIP و مشاوره اختصاصی"
      description={productTitle}
      footer={!submitted ? (
        <Button
          variant="secondary"
          block
          className="border-white/15 bg-white text-slate-950 hover:bg-accent-softer"
          onClick={submit}
        >
          تأیید رزرو {formatJalali(selectedDate)}
        </Button>
      ) : undefined}
    >
      {submitted ? (
        <div className="space-y-4 py-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-success" aria-hidden="true" />
          <h3 className="text-lg font-extrabold text-white">درخواست شما ثبت شد</h3>
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-text-ink-muted">
            رزرو «{salon}» برای تاریخ {formatJalali(selectedDate)} ثبت شد. همکاران ما برای تأیید نهایی با شما تماس می‌گیرند.
          </p>
          <Button variant="ink" onClick={reset}>ثبت درخواست جدید</Button>
        </div>
      ) : (
        <div className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-2xs font-bold text-text-ink-muted">نوع درخواست</legend>
            <div className="flex flex-wrap gap-2">
              {CONSULT_TYPES.map(type => (
                <Button
                  key={type}
                  variant={consultType === type ? 'soft' : 'ink'}
                  size="sm"
                  aria-pressed={consultType === type}
                  onClick={() => setConsultType(type)}
                  className="min-h-11"
                >
                  {type}
                </Button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-2xs font-bold text-text-ink-muted">سالن اختصاصی</legend>
            <div className="space-y-2">
              {SALONS.map(item => (
                <Button
                  key={item}
                  variant={salon === item ? 'soft' : 'ink'}
                  block
                  aria-pressed={salon === item}
                  onClick={() => setSalon(item)}
                  className="min-h-11 justify-start px-4 text-sm"
                >
                  {item}
                </Button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-2xs font-bold text-text-ink-muted">تاریخ رزرو (شمسی)</legend>
            <div className="rounded-card border border-white/10 bg-black/20 p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <Button variant="ink" aria-label="ماه قبل" onClick={prevMonth}>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <span className="text-sm font-bold text-white">
                  {JALALI_MONTH_NAMES[viewDate.month - 1]} {toPersianDigits(viewDate.year)}
                </span>
                <Button variant="ink" aria-label="ماه بعد" onClick={nextMonth}>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center">
                {JALALI_WEEKDAYS.map(day => (
                  <span key={day} className="py-1 text-2xs font-bold text-text-ink-muted">{day.slice(0, 1)}</span>
                ))}
                {grid.map((cell, index) => cell === null ? (
                  <span key={`blank-${index}`} />
                ) : (
                  <button
                    key={`${viewDate.year}-${viewDate.month}-${cell}`}
                    type="button"
                    onClick={() => setSelectedDate({ year: viewDate.year, month: viewDate.month, day: cell })}
                    aria-label={formatJalali({ year: viewDate.year, month: viewDate.month, day: cell })}
                    aria-pressed={selectedDate.year === viewDate.year && selectedDate.month === viewDate.month && selectedDate.day === cell}
                    className={`min-h-11 rounded-control text-2xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      selectedDate.year === viewDate.year && selectedDate.month === viewDate.month && selectedDate.day === cell
                        ? 'bg-accent-soft text-accent-ink'
                        : 'text-text-ink-muted hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {toPersianDigits(cell)}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          <Input
            label="شماره موبایل"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={11}
            value={phone}
            onChange={event => setPhone(event.target.value)}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            error={error}
            dir="ltr"
          />
        </div>
      )}
    </Dialog>
  );
}

function buildMonthGrid(year: number, month: number): Array<number | null> {
  const daysInMonth = jalaliMonthDays(year, month);
  const start = jalaliWeekday(year, month, 1);
  const cells: Array<number | null> = [];
  for (let index = 0; index < start; index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
