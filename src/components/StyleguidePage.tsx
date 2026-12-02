import React, { useState } from 'react';
import { ArrowLeft, Gem, PackageOpen, WalletCards } from 'lucide-react';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  ErrorState,
  Input,
  Select,
  StatCard,
  StatusPill,
  TabPanel,
  Tabs,
  Textarea,
} from './ui';

const tabItems = [
  { id: 'gold', label: 'طلا' },
  { id: 'silver', label: 'نقره', disabled: true },
  { id: 'cash', label: 'نقد' },
];

export default function StyleguidePage() {
  const [activeTab, setActiveTab] = useState('gold');

  return (
    <div dir="rtl" className="min-h-screen bg-surface-subtle text-text">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-card bg-surface-ink text-accent shadow-raised">
              <Gem className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-2xs font-bold text-accent-ink">طلانا · ZarAsan</p>
              <h1 className="text-xl font-extrabold text-text-strong">سیستم طراحی طلانا</h1>
            </div>
          </div>
          <ButtonLink href="#/" variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            بازگشت به طلانا
          </ButtonLink>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <section className="overflow-hidden rounded-blob bg-surface-ink text-white shadow-float">
          <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <div>
              <Badge tone="ink" size="sm">Refined bazaar gold</Badge>
              <h2 className="mt-4 max-w-2xl text-2xl font-black leading-tight text-white sm:text-3xl">
                طلا برای اقدام، خاکستری برای ساختار، رنگ فقط برای معنای مشخص.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-7 text-slate-300">
                یک زبان بصری مشترک برای بازارچه، پنل فروشگاه و پنل مدیریت؛ با تایپوگرافی فارسی، کنترل‌های قابل دسترس و چیدمان راست‌به‌چپ.
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                ['رنگ برند', 'طلایی'],
                ['شعاع کنترل', '۱۰'],
                ['اندازه پایه', '۱۴'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-card border border-white/10 bg-white/5 px-2 py-4">
                  <dt className="text-2xs text-slate-400">{label}</dt>
                  <dd className="mt-1 text-lg font-extrabold text-white tnum">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="h-1 bg-accent" />
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card padding="none" elevation="raised">
            <CardHeader title="کنترل‌ها" description="یک اقدام اصلی در هر نما؛ بقیه کنترل‌ها سکوت بیشتری دارند." />
            <CardBody className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Button>ذخیره تغییرات</Button>
                <Button variant="secondary">انصراف</Button>
                <Button variant="soft">نسخه پیش‌فرض</Button>
                <Button variant="ghost">جزئیات</Button>
                <Button variant="danger">حذف</Button>
                <Button variant="success">تأیید شد</Button>
                <Button disabled>غیرفعال</Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="نام فروشگاه" placeholder="مثلاً زرآسان" defaultValue="زرآسان" required />
                <Select label="نوع کسب‌وکار" defaultValue="store">
                  <option value="marketplace">بازارچه</option>
                  <option value="store">فروشگاه</option>
                  <option value="supplier">تأمین‌کننده</option>
                </Select>
                <Input label="مبلغ" placeholder="۰" inputMode="numeric" suffix="تومان" error="مبلغ را درست وارد کنید." />
                <Input label="شماره پیگیری" placeholder="رمز پیگیری" defaultValue="TL-2048" description="این شناسه در رسید مشتری نمایش داده می‌شود." />
                <Textarea label="یادداشت داخلی" placeholder="اختیاری" className="sm:col-span-2" />
                <Checkbox label="نمایش موجودی برای مشتری" defaultChecked className="sm:col-span-2" />
              </div>
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card padding="none" data-styleguide-card>
              <CardHeader title="تب‌ها و وضعیت‌ها" description="پیمایش با کلیدهای جهت و Home و End؛ تب غیرفعال نادیده گرفته می‌شود." />
              <CardBody className="space-y-5">
                <Tabs
                  items={tabItems}
                  value={activeTab}
                  onChange={setActiveTab}
                  aria-label="نمایش تب‌ها"
                />
                <TabPanel id="gold" active={activeTab === 'gold'}>
                  <p className="rounded-control bg-surface-subtle p-3 text-sm text-text-muted">
                    محتوای تب طلا
                  </p>
                </TabPanel>
                <TabPanel id="cash" active={activeTab === 'cash'}>
                  <p className="rounded-control bg-surface-subtle p-3 text-sm text-text-muted">
                    محتوای تب نقد
                  </p>
                </TabPanel>
                <div className="flex flex-wrap gap-2">
                  <StatusPill label="تأییدشده" tone="success" />
                  <StatusPill label="در انتظار بررسی" tone="warning" />
                  <StatusPill label="ناموفق" tone="danger" />
                  <StatusPill label="اطلاع‌رسانی" tone="info" />
                  <StatusPill label="پیش‌نویس" tone="neutral" />
                  <Badge tone="accent">جدید</Badge>
                </div>
              </CardBody>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <StatCard label="موجودی طلا" value="۱۲٫۴۸۰" hint="گرم · به‌روزرسانی امروز" tone="accent" />
              <StatCard label="تراکنش‌های امروز" value="۳۸" hint="۱۲ تراکنش در انتظار" tone="neutral" />
            </div>

            <Card>
              <CardHeader title="رنگ‌ها" description="رنگ همیشه همراه برچسب یا متن استفاده می‌شود." />
              <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ['bg-accent', 'اقدام'],
                  ['bg-success', 'موفق'],
                  ['bg-warning', 'هشدار'],
                  ['bg-danger', 'خطا'],
                  ['bg-info', 'اطلاع'],
                  ['bg-surface-ink', 'سطح تیره'],
                  ['bg-surface-sunken', 'سطح ملایم'],
                  ['bg-surface border border-line', 'سطح اصلی'],
                ].map(([className, label]) => (
                  <div key={label} className="space-y-2">
                    <div className={`h-12 rounded-control ${className}`} aria-hidden="true" />
                    <p className="text-2xs font-bold text-text-muted">{label}</p>
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card padding="none">
            <CardHeader title="خالی بودن" description="کاربر می‌داند چه چیزی وجود ندارد و قدم بعدی چیست." />
            <CardBody>
              <EmptyState
                icon={<PackageOpen className="h-6 w-6" aria-hidden="true" />}
                title="هنوز محصولی ثبت نشده"
                description="اولین محصول را اضافه کنید تا در ویترین فروشگاه نمایش داده شود."
                action={<Button size="sm">افزودن محصول</Button>}
              />
            </CardBody>
          </Card>
          <Card padding="none">
            <CardHeader title="خطا" description="پیام فارسی، توضیح روشن و یک راه برای تلاش دوباره." />
            <CardBody>
              <ErrorState
                title="دریافت اطلاعات ممکن نشد"
                message="ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید."
                onRetry={() => undefined}
              />
            </CardBody>
          </Card>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-2xs text-text-muted">
          <p>توکن‌های طراحی در src/index.css و اجزای مشترک در src/components/ui تعریف شده‌اند.</p>
          <span className="inline-flex items-center gap-1.5">
            <WalletCards className="h-4 w-4" aria-hidden="true" />
            مشترک برای اپ و پنل‌ها
          </span>
        </footer>
      </main>
    </div>
  );
}
