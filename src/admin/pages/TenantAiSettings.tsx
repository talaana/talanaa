import { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toUserError } from '../../lib/errors';
import { CheckCircle, Info, Link2, Save, Sparkles, Unlink, X } from 'lucide-react';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
} from '../../components/ui';

interface TenantAiConfig {
  mode: string;
  enabled: boolean;
  openrouter_api_key?: string;
  openai_api_key?: string;
}

interface OwnAiSettings {
  settings: TenantAiConfig;
  chatgpt_connected: boolean;
}

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

export default function TenantAiSettings() {
  const [config, setConfig] = useState<TenantAiConfig>({
    mode: 'chatgpt_oauth',
    enabled: true,
  });
  const [chatgptConnected, setChatgptConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [message, setMessage] = useState<Feedback | null>(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
    if (params.get('oauth_success') === '1') {
      setChatgptConnected(true);
      setMessage({ type: 'success', text: 'ChatGPT با موفقیت متصل شد.' });
      window.history.replaceState({}, '', window.location.pathname + window.location.hash.split('?')[0]);
    }
    const oauthError = params.get('oauth_error');
    if (oauthError) {
      setMessage({ type: 'error', text: `خطا در اتصال ChatGPT: ${oauthError}` });
      window.history.replaceState({}, '', window.location.pathname + window.location.hash.split('?')[0]);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.aiSettings.getOwn() as OwnAiSettings;
      setConfig(data.settings);
      setChatgptConnected(data.chatgpt_connected);
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت تنظیمات هوش مصنوعی'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await admin.aiSettings.updateOwn(config);
      setMessage({ type: 'success', text: 'تنظیمات با موفقیت ذخیره شد.' });
    } catch (error) {
      setMessage({ type: 'error', text: toUserError(error, 'خطا در ذخیره تنظیمات') });
    } finally {
      setSaving(false);
    }
  };

  const handleConnectChatGpt = async () => {
    setConnecting(true);
    setMessage(null);
    try {
      const result = await admin.aiSettings.connectChatGptOwn();
      if (result.authorization_url) {
        window.open(result.authorization_url, '_blank', 'width=600,height=700,noopener,noreferrer');
        setMessage({ type: 'success', text: 'پنجره ورود ChatGPT باز شد. وارد شوید و اجازه دسترسی بدهید.' });
      } else {
        setMessage({ type: 'error', text: 'نشانی ورود ChatGPT دریافت نشد. دوباره تلاش کنید.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: toUserError(error, 'خطا در شروع اتصال ChatGPT') });
    } finally {
      setConnecting(false);
    }
  };

  const cancelDisconnect = useCallback(() => setDisconnectOpen(false), []);

  const handleDisconnectChatGpt = async () => {
    setConnecting(true);
    setMessage(null);
    try {
      await admin.aiSettings.disconnectChatGptOwn();
      setChatgptConnected(false);
      setDisconnectOpen(false);
      setMessage({ type: 'success', text: 'اتصال ChatGPT قطع شد.' });
    } catch (error) {
      setMessage({ type: 'error', text: toUserError(error, 'خطا در قطع اتصال ChatGPT') });
      setDisconnectOpen(false);
    } finally {
      setConnecting(false);
    }
  };

  const busy = saving || connecting;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-text-strong lg:text-2xl">
          <Sparkles className="h-6 w-6 text-accent-ink" aria-hidden="true" />
          تنظیمات هوش مصنوعی
        </h1>
        <p className="mt-1 text-sm text-text-muted">نحوه استفاده از AI برای ساخت قالب فاکتور را تنظیم کنید</p>
      </div>

      {loading ? (
        <Card elevation="raised"><LoadingState label="در حال دریافت تنظیمات…" /></Card>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={loadConfig} />
      ) : (
        <>
          {message?.type === 'error' && <ErrorState title="خطا در تنظیمات هوش مصنوعی" message={message.text} />}
          {message?.type === 'success' && (
            <Card padding="sm" className="border-success-line bg-success-soft" role="status">
              <div className="flex items-start gap-2">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <p className="flex-1 text-sm font-bold text-success-ink">{message.text}</p>
                <Button variant="ghost" size="sm" className="h-11 w-11 sm:h-8 sm:w-8" aria-label="بستن پیام" onClick={() => setMessage(null)}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          )}

          <Card padding="md" className="border-info-line bg-info-soft" role="note">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-info-ink">پیشنهاد ما</p>
                <p className="mt-1 text-xs leading-relaxed text-info-ink">حالت پیش‌فرض ChatGPT رایگان است و به API key نیاز ندارد. فقط یک بار با حساب ChatGPT خود وارد شوید.</p>
              </div>
            </div>
          </Card>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSave();
            }}
          >
            <Card elevation="raised">
              <CardBody className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-text-strong">فعال‌سازی هوش مصنوعی</p>
                  <p id="tenant-ai-enabled-description" className="mt-1 text-xs text-text-muted">آیا می‌خواهید از AI برای ساخت قالب فاکتور استفاده کنید؟</p>
                </div>
                <Checkbox
                  label="فعال"
                  checked={config.enabled}
                  onChange={(event) => setConfig((current) => ({ ...current, enabled: event.target.checked }))}
                  aria-describedby="tenant-ai-enabled-description"
                  disabled={busy}
                  className="min-h-11 shrink-0"
                />
              </CardBody>
            </Card>

            {config.enabled && (
              <Card elevation="raised">
                <CardHeader title="روش تولید قالب" description="روش مناسب خود را انتخاب و در صورت نیاز کلید API وارد کنید." />
                <CardBody className="space-y-5">
                  <Select
                    label="حالت هوش مصنوعی"
                    value={config.mode}
                    onChange={(event) => setConfig((current) => ({ ...current, mode: event.target.value }))}
                    controlSize="lg"
                    disabled={busy}
                  >
                    <option value="chatgpt_oauth">ChatGPT (رایگان؛ پیشنهادی)</option>
                    <option value="openrouter_free">OpenRouter (رایگان با محدودیت)</option>
                    <option value="openai_api">OpenAI API (پولی؛ کیفیت بالا)</option>
                  </Select>

                  {config.mode === 'chatgpt_oauth' && (
                    <Card padding="md" className="border-success-line bg-success-soft">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-success-ink">رایگان و ساده</h3>
                          <p className="mt-1 text-xs leading-relaxed text-success-ink">از اشتراک ChatGPT خودتان استفاده می‌شود. فقط یک بار وارد شوید.</p>
                          <div className="mt-3">
                            <StatusPill label={chatgptConnected ? 'ChatGPT متصل است' : 'ChatGPT متصل نیست'} tone={chatgptConnected ? 'success' : 'warning'} />
                          </div>
                        </div>
                        {chatgptConnected ? (
                          <Button variant="danger" size="lg" loading={connecting} onClick={() => setDisconnectOpen(true)}>
                            <Unlink className="h-4 w-4" aria-hidden="true" />
                            قطع اتصال
                          </Button>
                        ) : (
                          <Button variant="success" size="lg" loading={connecting} onClick={handleConnectChatGpt}>
                            <Link2 className="h-4 w-4" aria-hidden="true" />
                            اتصال به ChatGPT
                          </Button>
                        )}
                      </div>
                    </Card>
                  )}

                  {config.mode === 'openrouter_free' && (
                    <div className="space-y-2">
                      <Input
                        label="OpenRouter API Key"
                        labelHint="اختیاری"
                        type="password"
                        value={config.openrouter_api_key || ''}
                        onChange={(event) => setConfig((current) => ({ ...current, openrouter_api_key: event.target.value }))}
                        placeholder="sk-or-v1-..."
                        description="بدون کلید هم با محدودیت روزانه کار می‌کند."
                        dir="ltr"
                        className="text-start font-mono"
                        controlSize="lg"
                        autoComplete="off"
                        disabled={busy}
                      />
                      <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold text-accent-ink underline">
                        دریافت API key از OpenRouter
                      </a>
                    </div>
                  )}

                  {config.mode === 'openai_api' && (
                    <div className="space-y-2">
                      <Input
                        label="OpenAI API Key"
                        labelHint="الزامی؛ دارای هزینه"
                        type="password"
                        value={config.openai_api_key || ''}
                        onChange={(event) => setConfig((current) => ({ ...current, openai_api_key: event.target.value }))}
                        placeholder="sk-..."
                        description="این حالت بر اساس مصرف هزینه دارد؛ فقط در صورت نیاز استفاده کنید."
                        dir="ltr"
                        className="text-start font-mono"
                        controlSize="lg"
                        autoComplete="off"
                        disabled={busy}
                      />
                      <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold text-accent-ink underline">
                        دریافت API key از OpenAI
                      </a>
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            <div className="flex justify-end">
              <Button type="submit" size="lg" loading={saving} disabled={connecting}>
                <Save className="h-4 w-4" aria-hidden="true" />
                ذخیره تنظیمات
              </Button>
            </div>
          </form>
        </>
      )}

      <ConfirmDialog
        open={disconnectOpen}
        title="قطع اتصال ChatGPT"
        message="آیا از قطع اتصال ChatGPT مطمئنید؟ برای اتصال مجدد باید دوباره وارد شوید."
        confirmLabel="قطع اتصال"
        onConfirm={handleDisconnectChatGpt}
        onCancel={cancelDisconnect}
        loading={connecting}
      />
    </div>
  );
}
