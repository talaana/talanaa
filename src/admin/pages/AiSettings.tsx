import { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toUserError } from '../../lib/errors';
import { AlertCircle, CheckCircle, ExternalLink, Save, Sparkles, Store, XCircle } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
} from '../../components/ui';

interface TenantAiSettings {
  id: number;
  name: string;
  slug: string;
  chatgpt_connected: boolean;
  ai_settings: {
    mode: string;
    enabled: boolean;
    openrouter_api_key?: string;
    openai_api_key?: string;
  };
}

interface AiFormData {
  mode: string;
  enabled: boolean;
  openrouter_api_key: string;
  openai_api_key: string;
}

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

const modeDescriptions: Record<string, string> = {
  chatgpt_oauth: 'استفاده از اشتراک ChatGPT کاربر؛ رایگان و بدون API key.',
  openrouter_free: 'رایگان با محدودیت روزانه؛ نیاز به API key رایگان.',
  openai_api: 'نیاز به API key؛ کیفیت بالاتر و دارای هزینه.',
  claude_cli: 'استفاده از Claude CLI محلی، در صورت نصب بودن.',
};

export default function AiSettings({ isSuperadmin }: { isSuperadmin?: boolean }) {
  const [tenants, setTenants] = useState<TenantAiSettings[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedTenant, setSelectedTenant] = useState<TenantAiSettings | null>(null);
  const [formData, setFormData] = useState<AiFormData>({
    mode: 'openrouter_free',
    enabled: true,
    openrouter_api_key: '',
    openai_api_key: '',
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Feedback | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.hash.split('?')[1]);
    const oauthSuccess = urlParams.get('oauth_success');
    const oauthError = urlParams.get('oauth_error');

    if (oauthSuccess) {
      setMessage({ type: 'success', text: 'ChatGPT با موفقیت متصل شد.' });
      window.location.hash = '#/admin/ai-settings';
    } else if (oauthError) {
      setMessage({ type: 'error', text: `خطا در اتصال ChatGPT: ${decodeURIComponent(oauthError)}` });
      window.location.hash = '#/admin/ai-settings';
    }
  }, []);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.aiSettings.list();
      const nextTenants = Array.isArray(data) ? data : data?.data || [];
      setTenants(nextTenants);
      return nextTenants as TenantAiSettings[];
    } catch (error) {
      setLoadError(toUserError(error, 'خطا در دریافت تنظیمات فروشگاه‌ها'));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperadmin) loadTenants();
  }, [isSuperadmin, loadTenants]);

  const handleSelectTenant = (tenant: TenantAiSettings) => {
    setSelectedTenant(tenant);
    setFormData({
      mode: tenant.ai_settings.mode || 'openrouter_free',
      enabled: tenant.ai_settings.enabled ?? true,
      openrouter_api_key: tenant.ai_settings.openrouter_api_key || '',
      openai_api_key: tenant.ai_settings.openai_api_key || '',
    });
    setMessage(null);
  };

  const handleSave = async () => {
    if (!selectedTenant) return;

    setSaving(true);
    setMessage(null);
    try {
      await admin.aiSettings.update(selectedTenant.id, formData);
      setMessage({ type: 'success', text: 'تنظیمات با موفقیت ذخیره شد.' });
      await loadTenants();
    } catch (error) {
      setMessage({ type: 'error', text: toUserError(error, 'خطا در ذخیره تنظیمات') });
    } finally {
      setSaving(false);
    }
  };

  const handleConnectChatGpt = async () => {
    if (!selectedTenant) return;

    setConnecting(true);
    setMessage(null);
    try {
      const result = await admin.aiSettings.connectChatGpt(selectedTenant.id);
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
    if (!selectedTenant) return;

    setConnecting(true);
    setMessage(null);
    try {
      await admin.aiSettings.disconnectChatGpt(selectedTenant.id);
      const nextTenants = await loadTenants();
      const refreshedTenant = nextTenants.find((tenant) => tenant.id === selectedTenant.id);
      if (refreshedTenant) handleSelectTenant(refreshedTenant);
      else setSelectedTenant((current) => current ? { ...current, chatgpt_connected: false } : current);
      setDisconnectOpen(false);
      setMessage({ type: 'success', text: 'اتصال ChatGPT قطع شد.' });
    } catch (error) {
      setMessage({ type: 'error', text: toUserError(error, 'خطا در قطع اتصال ChatGPT') });
      setDisconnectOpen(false);
    } finally {
      setConnecting(false);
    }
  };

  if (!isSuperadmin) {
    return (
      <Card padding="lg" className="border-warning-line bg-warning-soft" role="note">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warning-ink" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-warning-ink">دسترسی محدود</p>
            <p className="mt-1 text-xs leading-relaxed text-warning-ink">فقط سوپرادمین می‌تواند تنظیمات هوش مصنوعی فروشگاه‌ها را مشاهده و تغییر دهد.</p>
          </div>
        </div>
      </Card>
    );
  }

  const chatgptConnected = Boolean(selectedTenant?.chatgpt_connected);
  const busy = saving || connecting;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-text-strong lg:text-2xl">
          <Sparkles className="h-6 w-6 text-accent-ink" aria-hidden="true" />
          تنظیمات هوش مصنوعی
        </h1>
        <p className="mt-1 text-sm text-text-muted">مدیریت نحوه استفاده از AI برای تولید قالب فاکتور در هر فروشگاه</p>
      </div>

      {message?.type === 'error' && <ErrorState title="خطا در تنظیمات هوش مصنوعی" message={message.text} />}
      {message?.type === 'success' && (
        <Card padding="sm" className="border-success-line bg-success-soft" role="status">
          <p className="flex items-center gap-2 text-sm font-bold text-success-ink">
            <CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {message.text}
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 lg:gap-6">
        <Card elevation="raised" padding="none" className="overflow-hidden">
          <CardHeader title="فروشگاه‌ها" description="یک فروشگاه را برای تنظیم انتخاب کنید" />
          {loading ? (
            <LoadingState label="در حال دریافت فروشگاه‌ها…" />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={loadTenants} className="m-3" />
          ) : tenants.length === 0 ? (
            <EmptyState icon={<Store className="h-6 w-6" aria-hidden="true" />} title="فروشگاهی یافت نشد" description="هنوز فروشگاهی برای تنظیم وجود ندارد." />
          ) : (
            <div className="max-h-[36rem] divide-y divide-line-soft overflow-y-auto">
              {tenants.map((tenant) => {
                const selected = selectedTenant?.id === tenant.id;
                return (
                  <Button
                    key={tenant.id}
                    variant={selected ? 'soft' : 'ghost'}
                    size="lg"
                    block
                    aria-pressed={selected}
                    onClick={() => handleSelectTenant(tenant)}
                    className="h-auto min-h-11 justify-start whitespace-normal rounded-none px-4 py-3 text-start"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-text-strong">{tenant.name}</span>
                      <span className="mt-0.5 block truncate text-2xs text-text-muted" dir="ltr">{tenant.slug}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusPill label={tenant.ai_settings.enabled ? 'فعال' : 'غیرفعال'} tone={tenant.ai_settings.enabled ? 'success' : 'neutral'} />
                        {tenant.chatgpt_connected && <Badge tone="info">ChatGPT متصل</Badge>}
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </Card>

        <div className="lg:col-span-2">
          {selectedTenant ? (
            <Card elevation="raised">
              <CardHeader title={`تنظیمات AI برای «${selectedTenant.name}»`} description="کلیدهای API فقط برای همین فروشگاه ذخیره می‌شوند." />
              <CardBody>
                <form
                  className="space-y-6"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void handleSave();
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-text-strong">فعال‌سازی AI</p>
                      <p id="ai-enabled-description" className="mt-1 text-xs text-text-muted">آیا این فروشگاه می‌تواند از هوش مصنوعی استفاده کند؟</p>
                    </div>
                    <Checkbox
                      label="فعال"
                      checked={formData.enabled}
                      onChange={(event) => setFormData((current) => ({ ...current, enabled: event.target.checked }))}
                      aria-describedby="ai-enabled-description"
                      disabled={busy}
                      className="min-h-11 shrink-0"
                    />
                  </div>

                  <Select
                    label="حالت هوش مصنوعی"
                    value={formData.mode}
                    onChange={(event) => setFormData((current) => ({ ...current, mode: event.target.value }))}
                    description={modeDescriptions[formData.mode]}
                    controlSize="lg"
                    disabled={busy}
                  >
                    <option value="chatgpt_oauth">ChatGPT OAuth (رایگان؛ پیشنهادی)</option>
                    <option value="openrouter_free">OpenRouter رایگان</option>
                    <option value="openai_api">OpenAI API (پولی)</option>
                    <option value="claude_cli">Claude CLI (محلی)</option>
                  </Select>

                  {formData.mode === 'chatgpt_oauth' && (
                    <Card padding="md" className="border-info-line bg-info-soft">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <h3 className="flex items-center gap-2 text-sm font-bold text-info-ink">
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                            اتصال به ChatGPT
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-info-ink">با اتصال به ChatGPT از اشتراک موجود کاربر استفاده می‌شود.</p>
                          <div className="mt-3 flex items-center gap-2 text-sm font-bold">
                            {chatgptConnected ? (
                              <><CheckCircle className="h-4 w-4 text-success" aria-hidden="true" /><span className="text-success-ink">متصل شده</span></>
                            ) : (
                              <><XCircle className="h-4 w-4 text-warning" aria-hidden="true" /><span className="text-warning-ink">متصل نشده</span></>
                            )}
                          </div>
                        </div>
                        {chatgptConnected ? (
                          <Button variant="danger" size="lg" loading={connecting} onClick={() => setDisconnectOpen(true)}>
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            قطع اتصال
                          </Button>
                        ) : (
                          <Button variant="success" size="lg" loading={connecting} onClick={handleConnectChatGpt}>
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            اتصال به ChatGPT
                          </Button>
                        )}
                      </div>
                      <p className="mt-4 border-t border-info-line pt-3 text-2xs leading-relaxed text-info-ink">کاربر یک بار وارد می‌شود؛ توکن‌ها ذخیره و به‌صورت خودکار تازه می‌شوند.</p>
                    </Card>
                  )}

                  {formData.mode === 'openrouter_free' && (
                    <Input
                      label="OpenRouter API Key"
                      type="password"
                      value={formData.openrouter_api_key}
                      onChange={(event) => setFormData((current) => ({ ...current, openrouter_api_key: event.target.value }))}
                      placeholder="sk-or-v1-..."
                      description={(
                        <>
                          برای دریافت کلید رایگان به{' '}
                          <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="font-bold text-accent-ink underline">openrouter.ai/keys</a>{' '}
                          مراجعه کنید.
                        </>
                      )}
                      dir="ltr"
                      className="text-start font-mono"
                      controlSize="lg"
                      autoComplete="off"
                      disabled={busy}
                    />
                  )}

                  {formData.mode === 'openai_api' && (
                    <Input
                      label="OpenAI API Key"
                      type="password"
                      value={formData.openai_api_key}
                      onChange={(event) => setFormData((current) => ({ ...current, openai_api_key: event.target.value }))}
                      placeholder="sk-..."
                      dir="ltr"
                      className="text-start font-mono"
                      controlSize="lg"
                      autoComplete="off"
                      disabled={busy}
                    />
                  )}

                  <div className="flex justify-end border-t border-line-soft pt-4">
                    <Button type="submit" size="lg" loading={saving} disabled={connecting}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      ذخیره تنظیمات
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : (
            <Card elevation="raised">
              <EmptyState
                icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
                title="یک فروشگاه انتخاب کنید"
                description="تنظیمات هوش مصنوعی فروشگاه موردنظر در این بخش نمایش داده می‌شود."
              />
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={disconnectOpen}
        title="قطع اتصال ChatGPT"
        message="آیا از قطع اتصال ChatGPT این فروشگاه مطمئنید؟ برای اتصال مجدد باید دوباره وارد شوید."
        confirmLabel="قطع اتصال"
        onConfirm={handleDisconnectChatGpt}
        onCancel={cancelDisconnect}
        loading={connecting}
      />
    </div>
  );
}
