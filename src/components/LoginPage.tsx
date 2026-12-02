import React, { useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck, WalletCards } from 'lucide-react';
import { apiAssetUrl } from '../utils';
import { Button, Input } from './ui';

interface Props {
  platformName: string;
  platformLogo: string;
  platformSubtitle: string;
  brandColor: string;
  silverColor: string;
  onLogin: (phone: string, password: string) => void | Promise<void>;
  onRequestOtp: (phone: string) => void | Promise<void>;
  onVerifyOtp: (phone: string, code: string) => void | Promise<void>;
  loginMode: 'password' | 'otp';
  setLoginMode: (mode: 'password' | 'otp') => void;
  loginPhone: string;
  setLoginPhone: (phone: string) => void;
  loginPassword: string;
  setLoginPassword: (password: string) => void;
  loginError: string;
  setLoginError: (error: string) => void;
  otpCode: string;
  setOtpCode: (code: string) => void;
  otpSent: boolean;
  setOtpSent: (sent: boolean) => void;
  otpLoading: boolean;
  setOtpLoading: (loading: boolean) => void;
}

export default function LoginPage(props: Props) {
  const {
    platformName,
    platformLogo,
    platformSubtitle,
    brandColor,
    onLogin,
    onRequestOtp,
    onVerifyOtp,
    loginMode,
    setLoginMode,
    loginPhone,
    setLoginPhone,
    loginPassword,
    setLoginPassword,
    loginError,
    setLoginError,
    otpCode,
    setOtpCode,
    otpSent,
    setOtpSent,
    otpLoading,
    setOtpLoading,
  } = props;

  const [passwordLoading, setPasswordLoading] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError('');
    setPasswordLoading(true);
    try {
      await onLogin(loginPhone, loginPassword);
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    if (loginPhone.length !== 11) {
      setLoginError('شماره موبایل باید ۱۱ رقم باشد');
      return;
    }
    setLoginError('');
    setOtpLoading(true);
    try {
      await onRequestOtp(loginPhone);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError('');
    setVerifyLoading(true);
    try {
      await onVerifyOtp(loginPhone, otpCode);
    } finally {
      setVerifyLoading(false);
    }
  };

  const switchMode = (mode: 'password' | 'otp') => {
    setLoginMode(mode);
    setLoginError('');
    setOtpSent(false);
    setOtpCode('');
  };

  const errorAlert = loginError ? (
    <div role="alert" className="flex items-start gap-2 rounded-control border border-danger-line bg-danger-soft px-3 py-2.5 text-2xs font-bold leading-6 text-danger-ink">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{loginError}</span>
    </div>
  ) : null;

  return (
    <div
      dir="rtl"
      className="grid min-h-screen bg-surface-subtle text-text lg:grid-cols-[minmax(340px,0.85fr)_minmax(460px,1.15fr)]"
      style={{ '--login-brand': brandColor } as React.CSSProperties}
    >
      <aside className="relative hidden overflow-hidden bg-surface-ink p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute -end-24 -top-24 h-80 w-80 rounded-full border border-white/10" aria-hidden="true" />
        <div className="absolute -end-10 -top-10 h-52 w-52 rounded-full border border-accent/30" aria-hidden="true" />
        <div className="absolute bottom-12 start-10 h-px w-32 bg-accent" aria-hidden="true" />

        <div className="relative flex items-center gap-3">
          <img src={platformLogo} alt="" className="h-12 w-12 rounded-card border border-white/10 object-cover" />
          <div>
            <p className="text-lg font-black text-white">{platformName}</p>
            <p className="mt-0.5 text-2xs text-slate-400">{platformSubtitle}</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <p className="mb-3 text-2xs font-bold text-accent">ورود به حساب طلانا</p>
          <h1 className="text-3xl font-black leading-[1.45] text-white xl:text-4xl">
            طلا، نقره و معاملات شما؛ در یک حساب امن.
          </h1>
          <p className="mt-4 text-sm leading-7 text-slate-300">
            به فروشگاه یا بازارچه وارد شوید و موجودی، سفارش‌ها و معاملات خود را یک‌جا مدیریت کنید.
          </p>
        </div>

        <div className="relative grid gap-3 text-sm text-slate-300">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-control bg-white/5 text-accent"><WalletCards className="h-4 w-4" aria-hidden="true" /></span>
            کیف پول طلا، نقره و پول نقد
          </div>
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-control bg-white/5 text-accent"><KeyRound className="h-4 w-4" aria-hidden="true" /></span>
            دسترسی سریع با رمز عبور یا کد یکبار مصرف
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src={platformLogo} alt="" className="h-12 w-12 rounded-card border border-line object-cover" />
            <div>
              <p className="text-base font-black text-text-strong">{platformName}</p>
              <p className="mt-0.5 text-2xs text-text-muted">{platformSubtitle}</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="text-2xs font-bold text-accent-ink">خوش آمدید</p>
            <h2 className="mt-1.5 text-2xl font-black text-text-strong">ورود به {platformName}</h2>
            <p className="mt-2 text-sm leading-6 text-text-muted">روش ورود مورد نظر خود را انتخاب کنید.</p>
          </div>

          <div role="group" aria-label="روش ورود" className="mb-6 grid grid-cols-2 gap-1 rounded-control border border-line bg-surface-sunken p-1">
            <Button
              type="button"
              variant={loginMode === 'password' ? 'soft' : 'ghost'}
              size="sm"
              aria-pressed={loginMode === 'password'}
              onClick={() => switchMode('password')}
              className="h-10"
            >
              رمز عبور
            </Button>
            <Button
              type="button"
              variant={loginMode === 'otp' ? 'soft' : 'ghost'}
              size="sm"
              aria-pressed={loginMode === 'otp'}
              onClick={() => switchMode('otp')}
              className="h-10"
            >
              کد یکبار مصرف
            </Button>
          </div>

          <Input
            label="شماره موبایل"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={loginPhone}
            onChange={(event) => {
              setLoginPhone(event.target.value);
              setOtpSent(false);
              setOtpCode('');
              setLoginError('');
            }}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            maxLength={11}
            required
            controlSize="lg"
            className="text-left font-mono"
            wrapperClassName="mb-4"
          />

          {loginMode === 'password' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="رمز عبور"
                type="password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(event) => {
                  setLoginPassword(event.target.value);
                  setLoginError('');
                }}
                placeholder="رمز عبور خود را وارد کنید"
                required
                controlSize="lg"
                className="text-left"
              />
              {errorAlert}
              <Button
                type="submit"
                size="lg"
                block
                loading={passwordLoading}
                className="bg-[var(--login-brand)] hover:brightness-95"
              >
                ورود به {platformName}
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {!otpSent ? (
                <>
                  {errorAlert}
                  <Button type="button" size="lg" block loading={otpLoading} onClick={handleRequestOtp}>
                    دریافت کد تأیید
                  </Button>
                  <p className="text-center text-2xs leading-6 text-text-muted">کد تأیید به شماره موبایل شما ارسال می‌شود.</p>
                </>
              ) : (
                <>
                  <Input
                    label="کد تأیید ۶ رقمی"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(event) => {
                      setOtpCode(event.target.value);
                      setLoginError('');
                    }}
                    placeholder="۶ رقم"
                    maxLength={6}
                    required
                    controlSize="lg"
                    className="text-center font-mono tracking-[0.35em]"
                    description="کد را بدون فاصله وارد کنید."
                  />
                  {errorAlert}
                  <Button type="submit" size="lg" block loading={verifyLoading}>
                    تأیید و ورود
                  </Button>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                        setLoginError('');
                      }}
                    >
                      ویرایش شماره موبایل
                    </Button>
                    <Button type="button" variant="soft" size="sm" loading={otpLoading} onClick={handleRequestOtp}>
                      ارسال مجدد کد
                    </Button>
                  </div>
                </>
              )}
            </form>
          )}

          <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-2xs text-text-muted">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
            اطلاعات ورود شما فقط برای احراز هویت استفاده می‌شود.
          </p>
        </div>
      </main>
    </div>
  );
}
