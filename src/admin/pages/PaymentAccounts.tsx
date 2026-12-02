import React, { useState, useEffect } from 'react';
import { admin } from '../api';
import { CreditCard, Plus, Trash2, Edit2, Check, Star } from 'lucide-react';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
} from '../../components/ui';

interface PaymentAccount {
  id: number;
  account_type: 'bank_account' | 'card' | 'wallet';
  bank_name: string | null;
  account_number: string | null;
  card_number: string | null;
  iban: string | null;
  account_holder: string | null;
  is_default: boolean;
  is_active: boolean;
}

const typeLabels: Record<string, string> = {
  bank_account: 'حساب بانکی',
  card: 'کارت بانکی',
  wallet: 'کیف پول',
};

const ACCOUNT_FORM_ID = 'admin-payment-account-form';

export default function PaymentAccounts() {
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PaymentAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentAccount | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.paymentAccounts.list();
      setAccounts(data || []);
    } catch (error) {
      setLoadError(toUserError(error, 'بارگذاری حساب‌های پرداخت انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.paymentAccounts.remove(deleteTarget.id);
      setDeleteTarget(null);
      load();
    } catch (error) {
      setActionError(toUserError(error, 'حذف حساب انجام نشد.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSetDefault = async (account: PaymentAccount) => {
    setSettingDefaultId(account.id);
    setActionError('');
    try {
      await admin.paymentAccounts.update(account.id, { is_default: true });
      load();
    } catch (error) {
      setActionError(toUserError(error, 'تنظیم حساب پیش‌فرض انجام نشد.'));
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleEdit = (account: PaymentAccount) => {
    setEditing(account);
    setShowForm(true);
  };

  const handleCreated = () => {
    setShowForm(false);
    setEditing(null);
    load();
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong">حساب‌های پرداخت</h2>
          <p className="mt-1 text-sm text-text-muted">مدیریت حساب‌ها و کارت‌های بانکی برای دریافت پرداخت</p>
        </div>
        <Button
          size="lg"
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          حساب جدید
        </Button>
      </div>

      {actionError && (
        <ErrorState
          title="عملیات انجام نشد"
          message={actionError}
          secondaryAction={<Button variant="secondary" size="sm" onClick={() => setActionError('')}>بستن</Button>}
        />
      )}

      {loading ? (
        <LoadingState label="در حال بارگذاری حساب‌های پرداخت…" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CreditCard className="h-6 w-6" aria-hidden="true" />}
            title="حسابی ثبت نشده"
            description="حساب‌ها و کارت‌های بانکی خود را اضافه کنید تا مشتریان بتوانند به آن‌ها پرداخت کنند."
            action={
              <Button size="lg" onClick={() => { setEditing(null); setShowForm(true); }}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                افزودن حساب
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map(account => (
            <Card
              key={account.id}
              as="article"
              padding="none"
              elevation={account.is_default ? 'raised' : 'flat'}
              className={account.is_default ? 'border-accent-soft' : ''}
            >
              <div className="space-y-4 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-accent-softer text-accent-ink">
                      <CreditCard className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-extrabold text-text-strong">{typeLabels[account.account_type]}</h3>
                    {account.is_default && (
                      <Badge tone="accent" size="sm">
                        <Star className="h-3 w-3" aria-hidden="true" />
                        پیش‌فرض
                      </Badge>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`ویرایش ${typeLabels[account.account_type]} ${account.bank_name || account.account_holder || ''}`}
                      onClick={() => handleEdit(account)}
                      className="h-11 w-11 sm:h-8 sm:w-8"
                    >
                      <Edit2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`حذف ${typeLabels[account.account_type]} ${account.bank_name || account.account_holder || ''}`}
                      onClick={() => { setActionError(''); setDeleteTarget(account); }}
                      className="h-11 w-11 sm:h-8 sm:w-8"
                    >
                      <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <dl className="space-y-2.5 text-sm">
                  {account.bank_name && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-text-muted">بانک</dt>
                      <dd className="text-end font-bold text-text-strong">{account.bank_name}</dd>
                    </div>
                  )}
                  {account.account_holder && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-text-muted">دارنده</dt>
                      <dd className="text-end font-bold text-text-strong">{account.account_holder}</dd>
                    </div>
                  )}
                  {account.card_number && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-text-muted">شماره کارت</dt>
                      <dd className="min-w-0 break-all text-end font-bold text-text-strong tnum" dir="ltr">{account.card_number}</dd>
                    </div>
                  )}
                  {account.account_number && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-text-muted">شماره حساب</dt>
                      <dd className="min-w-0 break-all text-end font-bold text-text-strong tnum" dir="ltr">{account.account_number}</dd>
                    </div>
                  )}
                  {account.iban && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-text-muted">شبا</dt>
                      <dd className="min-w-0 break-all text-end text-2xs font-bold text-text-strong tnum" dir="ltr">{account.iban}</dd>
                    </div>
                  )}
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
                  <StatusPill label={account.is_active ? 'فعال' : 'غیرفعال'} tone={account.is_active ? 'success' : 'neutral'} />
                  {!account.is_default && (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={settingDefaultId === account.id}
                      onClick={() => handleSetDefault(account)}
                      className="min-h-11 sm:min-h-0"
                    >
                      تنظیم به عنوان پیش‌فرض
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {showForm && (
        <AccountForm
          account={editing}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onCreated={handleCreated}
        />
      )}

      <div className="[&_button]:min-h-11 sm:[&_button]:min-h-0">
        <ConfirmDialog
          open={deleteTarget !== null}
          title="حذف حساب پرداخت"
          message={`آیا از حذف ${deleteTarget ? typeLabels[deleteTarget.account_type] : 'این حساب'} مطمئنید؟ این عملیات قابل بازگشت نیست.`}
          confirmLabel="حذف حساب"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </div>
  );
}

function AccountForm({ account, onClose, onCreated }: { account: PaymentAccount | null; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    account_type: account?.account_type || 'bank_account' as PaymentAccount['account_type'],
    bank_name: account?.bank_name || '',
    account_number: account?.account_number || '',
    card_number: account?.card_number || '',
    iban: account?.iban || '',
    account_holder: account?.account_holder || '',
    is_default: account?.is_default || false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (account) {
        await admin.paymentAccounts.update(account.id, form);
      } else {
        await admin.paymentAccounts.create(form);
      }
      onCreated();
    } catch (submitError) {
      setError(toUserError(submitError, 'ذخیره حساب انجام نشد.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={saving ? () => {} : onClose}
      title={account ? 'ویرایش حساب' : 'حساب جدید'}
      description="اطلاعات حساب پرداخت را وارد کنید."
      presentation="sheet"
      dismissable={!saving}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>انصراف</Button>
          <Button type="submit" form={ACCOUNT_FORM_ID} size="lg" loading={saving}>
            <Check className="h-4 w-4" aria-hidden="true" />
            ذخیره
          </Button>
        </>
      }
    >
      <form id={ACCOUNT_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="نوع حساب"
          value={form.account_type}
          onChange={event => setForm({ ...form, account_type: event.target.value as PaymentAccount['account_type'] })}
          controlSize="lg"
          data-autofocus
        >
          <option value="bank_account">حساب بانکی</option>
          <option value="card">کارت بانکی</option>
          <option value="wallet">کیف پول</option>
        </Select>

        <Input
          label="نام بانک"
          value={form.bank_name}
          onChange={event => setForm({ ...form, bank_name: event.target.value })}
          placeholder="مثلاً: ملت، ملی، پاسارگاد"
          controlSize="lg"
        />

        <Input
          label="دارنده حساب"
          value={form.account_holder}
          onChange={event => setForm({ ...form, account_holder: event.target.value })}
          placeholder="نام و نام خانوادگی"
          controlSize="lg"
        />

        {form.account_type === 'card' && (
          <Input
            label="شماره کارت"
            value={form.card_number}
            onChange={event => setForm({ ...form, card_number: event.target.value })}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            inputMode="numeric"
            dir="ltr"
            className="text-start"
            controlSize="lg"
          />
        )}

        {form.account_type === 'bank_account' && (
          <>
            <Input
              label="شماره حساب"
              value={form.account_number}
              onChange={event => setForm({ ...form, account_number: event.target.value })}
              inputMode="numeric"
              dir="ltr"
              className="text-start"
              controlSize="lg"
            />
            <Input
              label="شبا (IBAN)"
              value={form.iban}
              onChange={event => setForm({ ...form, iban: event.target.value })}
              placeholder="IR..."
              dir="ltr"
              className="text-start"
              controlSize="lg"
            />
          </>
        )}

        <Checkbox
          label="تنظیم به عنوان حساب پیش‌فرض"
          checked={form.is_default}
          onChange={event => setForm({ ...form, is_default: event.target.checked })}
        />

        {error && <ErrorState title="ذخیره انجام نشد" message={error} />}
      </form>
    </Dialog>
  );
}
