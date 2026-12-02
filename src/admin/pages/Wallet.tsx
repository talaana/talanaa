import React, { useState, useEffect } from 'react';
import { admin } from '../api';
import { Wallet as WalletIcon, Search, Plus, Minus, Check } from 'lucide-react';
import { formatToman, formatGram } from '../../utils';
import { toUserError } from '../../lib/errors';
import {
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  StatCard,
} from '../../components/ui';

interface User {
  id: number;
  name: string;
  phone?: string;
}

interface WalletData {
  user: User;
  gold_grams: number;
  silver_grams: number;
  cash_toman: number;
}

type OperationType = 'deposit' | 'withdraw';
type MetalType = 'gold' | 'silver' | 'cash';

const metalLabels: Record<MetalType, string> = {
  cash: 'نقدی',
  gold: 'طلا',
  silver: 'نقره',
};

const WALLET_OPERATION_FORM_ID = 'admin-wallet-operation-form';

export default function AdminWallet() {
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [walletTarget, setWalletTarget] = useState<User | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [operation, setOperation] = useState<OperationType>('deposit');
  const [metal, setMetal] = useState<MetalType>('cash');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    loadUsers();
  }, [search]);

  const loadUsers = async () => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const data = await admin.users.list();
      setUsers(data.data || data || []);
    } catch (error) {
      setUsersError(toUserError(error, 'بارگذاری کاربران انجام نشد.'));
    } finally {
      setUsersLoading(false);
    }
  };

  const loadWallet = async (user: User) => {
    setLoading(true);
    setWalletError('');
    setWalletTarget(user);
    try {
      const data = await admin.wallet.show(user.id);
      setWallet(data);
      setSelectedUser(user);
    } catch (error) {
      setWalletError(toUserError(error, 'بارگذاری کیف پول انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedUser || !amount) return;

    setSubmitting(true);
    setOperationError('');
    setSuccess('');

    try {
      const payload = {
        metal,
        amount: parseFloat(amount),
        description: description || undefined,
      };

      if (operation === 'deposit') {
        await admin.wallet.deposit(selectedUser.id, payload);
      } else {
        await admin.wallet.withdraw(selectedUser.id, payload);
      }

      setSuccess(operation === 'deposit' ? 'واریز با موفقیت انجام شد' : 'برداشت با موفقیت انجام شد');
      setShowForm(false);
      setAmount('');
      setDescription('');
      await loadWallet(selectedUser);
    } catch (error) {
      setOperationError(toUserError(error, 'ثبت عملیات کیف پول انجام نشد.'));
    } finally {
      setSubmitting(false);
    }
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(search.toLowerCase()) ||
    user.phone?.includes(search)
  );

  const openOperation = (nextOperation: OperationType) => {
    setOperation(nextOperation);
    setOperationError('');
    setShowForm(true);
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-text-strong">مدیریت کیف پول</h2>
        <p className="mt-1 text-sm text-text-muted">واریز و برداشت از کیف پول کاربران</p>
      </div>

      {success && (
        <Card padding="sm" role="status" className="flex items-center gap-2 border-success-line bg-success-soft text-sm font-bold text-success-ink">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </Card>
      )}

      {operationError && !showForm && (
        <ErrorState
          title="عملیات انجام نشد"
          message={operationError}
          secondaryAction={<Button variant="secondary" size="sm" onClick={() => setOperationError('')}>بستن</Button>}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card padding="none" className="min-w-0">
          <CardHeader title="کاربران" description="کاربری را برای مشاهده کیف پول انتخاب کنید." />
          <div className="space-y-3 p-4">
            <Input
              label="جستجوی کاربر"
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="نام یا شماره موبایل"
              startIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            />

            {usersLoading ? (
              <LoadingState label="در حال بارگذاری کاربران…" className="py-8" />
            ) : usersError ? (
              <ErrorState message={usersError} onRetry={loadUsers} className="px-3 py-6" />
            ) : filteredUsers.length === 0 ? (
              <EmptyState
                title={search ? 'کاربری پیدا نشد' : 'کاربری ثبت نشده'}
                description={search ? 'عبارت جستجو را تغییر دهید.' : 'کاربران برای انتخاب در این بخش نمایش داده می‌شوند.'}
                className="px-3 py-8"
              />
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto" aria-label="فهرست کاربران">
                {filteredUsers.map(user => {
                  const selected = selectedUser?.id === user.id;
                  return (
                    <li key={user.id}>
                      <Button
                        variant={selected ? 'soft' : 'secondary'}
                        aria-pressed={selected}
                        aria-controls="admin-wallet-details"
                        onClick={() => { setSuccess(''); loadWallet(user); }}
                        className="h-auto min-h-11 w-full justify-start px-3 py-2.5 text-start"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-text-strong">{user.name}</span>
                          {user.phone && <span className="mt-0.5 block text-2xs text-text-muted" dir="ltr">{user.phone}</span>}
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <section id="admin-wallet-details" className="min-w-0 space-y-4 lg:col-span-2" aria-label="جزئیات کیف پول">
          {loading ? (
            <Card><LoadingState label="در حال بارگذاری کیف پول…" /></Card>
          ) : walletError ? (
            <ErrorState
              message={walletError}
              onRetry={walletTarget ? () => loadWallet(walletTarget) : undefined}
            />
          ) : wallet ? (
            <>
              <Card padding="none">
                <CardHeader
                  title={wallet.user.name}
                  description={wallet.user.phone ? <span dir="ltr">{wallet.user.phone}</span> : 'موجودی‌های کاربر'}
                  actions={
                    <Button variant="success" size="lg" onClick={() => openOperation('deposit')}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      واریز
                    </Button>
                  }
                />
                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
                  <StatCard label="طلا" value={`${formatGram(wallet.gold_grams)} گرم`} tone="accent" />
                  <StatCard label="نقره" value={`${formatGram(wallet.silver_grams)} گرم`} />
                  <StatCard label="نقدی" value={`${formatToman(wallet.cash_toman)} تومان`} tone="success" />
                </div>
              </Card>

              <Button variant="danger" size="lg" block onClick={() => openOperation('withdraw')}>
                <Minus className="h-4 w-4" aria-hidden="true" />
                برداشت از کیف پول
              </Button>
            </>
          ) : (
            <Card>
              <EmptyState
                icon={<WalletIcon className="h-6 w-6" aria-hidden="true" />}
                title="کاربری انتخاب نشده"
                description="یک کاربر از فهرست انتخاب کنید تا موجودی کیف پول نمایش داده شود."
              />
            </Card>
          )}
        </section>
      </div>

      {showForm && selectedUser && (
        <Dialog
          open
          onClose={submitting ? () => {} : () => { setShowForm(false); setOperationError(''); }}
          title={operation === 'deposit' ? 'واریز به کیف پول' : 'برداشت از کیف پول'}
          description={`کاربر: ${selectedUser.name}`}
          presentation="sheet"
          dismissable={!submitting}
          footer={
            <>
              <Button variant="secondary" size="lg" onClick={() => { setShowForm(false); setOperationError(''); }} disabled={submitting}>
                انصراف
              </Button>
              <Button
                type="submit"
                form={WALLET_OPERATION_FORM_ID}
                variant={operation === 'deposit' ? 'success' : 'danger'}
                size="lg"
                loading={submitting}
              >
                {operation === 'deposit' ? 'واریز' : 'برداشت'}
              </Button>
            </>
          }
        >
          <form id={WALLET_OPERATION_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-2xs font-bold text-text">نوع دارایی</legend>
              <div className="grid grid-cols-3 gap-2">
                {(['cash', 'gold', 'silver'] as MetalType[]).map(value => (
                  <Button
                    key={value}
                    type="button"
                    variant={metal === value ? 'soft' : 'secondary'}
                    aria-pressed={metal === value}
                    onClick={() => setMetal(value)}
                    className="min-h-11"
                  >
                    {metalLabels[value]}
                  </Button>
                ))}
              </div>
            </fieldset>

            <Input
              label={`مبلغ ${metal === 'cash' ? '(تومان)' : '(گرم)'}`}
              type="number"
              step="0.0001"
              value={amount}
              onChange={event => setAmount(event.target.value)}
              placeholder={metal === 'cash' ? '۱۰۰۰۰۰۰' : '۱.۵'}
              controlSize="lg"
              required
              data-autofocus
            />

            <Input
              label="توضیحات (اختیاری)"
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder="توضیحات عملیات"
              controlSize="lg"
            />

            {operationError && <ErrorState title="ثبت عملیات انجام نشد" message={operationError} />}
          </form>
        </Dialog>
      )}
    </div>
  );
}
