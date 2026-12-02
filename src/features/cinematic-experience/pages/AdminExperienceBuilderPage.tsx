import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Check, Copy, Download, ExternalLink, Play, Plus, Save, Trash2, Upload } from 'lucide-react';
import type { Campaign } from '../types/sequenceGraph';
import { CampaignStorage } from '../services/CampaignStorage';
import { BuilderStore } from '../builder/store/builderStore';
import StudioCanvas from '../builder/StudioCanvas';
import NodeInspector from '../builder/nodes/NodeInspector';
import ExperiencePlayer from '../components/ExperiencePlayer';
import { toUserError } from '../../../lib/errors';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
} from '../../../components/ui';

export default function AdminExperienceBuilderPage() {
  const [initialSnapshot] = useState(() => {
    try {
      return { campaigns: CampaignStorage.list(), error: '' };
    } catch (error) {
      return { campaigns: [] as Campaign[], error: toUserError(error, 'خطا در دریافت کمپین‌ها') };
    }
  });
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialSnapshot.campaigns);
  const [activeId, setActiveId] = useState(initialSnapshot.campaigns[0]?.id ?? '');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [storageError, setStorageError] = useState(initialSnapshot.error);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);
  const importInputRef = useRef<HTMLInputElement>(null);

  const active = campaigns.find((campaign) => campaign.id === activeId) ?? null;

  const refresh = useCallback(() => {
    try {
      const nextCampaigns = CampaignStorage.list();
      setCampaigns(nextCampaigns);
      setStorageError('');
      return nextCampaigns;
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در دریافت کمپین‌ها'));
      return null;
    }
  }, []);

  useEffect(() => {
    if (active) BuilderStore.load(active.graph);
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const flash = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  const saveActive = () => {
    if (!active) return false;
    try {
      const graph = BuilderStore.getState().graph;
      CampaignStorage.save({ ...active, graph });
      refresh();
      flash('ذخیره شد.');
      return true;
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در ذخیره کمپین'));
      return false;
    }
  };

  const createCampaign = () => {
    try {
      const campaign = CampaignStorage.create('کمپین جدید', 'campaign-' + Date.now().toString(36), {
        entryNodeId: null,
        nodes: [],
        edges: [],
      });
      const nextCampaigns = refresh();
      if (nextCampaigns) setActiveId(campaign.id);
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در ساخت کمپین'));
    }
  };

  const duplicateActive = () => {
    if (!active) return;
    try {
      const copy = CampaignStorage.duplicate(active.id);
      const nextCampaigns = refresh();
      if (copy && nextCampaigns) {
        setActiveId(copy.id);
        flash('کپی شد.');
      }
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در کپی کمپین'));
    }
  };

  const cancelDelete = useCallback(() => {
    if (!deleting) {
      setDeleteOpen(false);
      setDeleteError('');
    }
  }, [deleting]);

  const removeActive = async () => {
    if (!active) return;
    setDeleting(true);
    setDeleteError('');
    try {
      CampaignStorage.remove(active.id);
      const rest = CampaignStorage.list();
      setCampaigns(rest);
      setStorageError('');
      setActiveId(rest[0]?.id ?? '');
      setDeleteOpen(false);
    } catch (error) {
      setDeleteError(toUserError(error, 'خطا در حذف کمپین'));
    } finally {
      setDeleting(false);
    }
  };

  const togglePublish = () => {
    if (!active) return;
    try {
      CampaignStorage.setPublished(active.id, !active.published);
      refresh();
      flash(active.published ? 'لغو انتشار شد.' : 'منتشر شد.');
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در تغییر وضعیت انتشار'));
    }
  };

  const updateField = (patch: Partial<Campaign>) => {
    if (!active) return;
    try {
      CampaignStorage.save({ ...active, ...patch });
      refresh();
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در ذخیره اطلاعات کمپین'));
    }
  };

  const exportJson = () => {
    if (!active) return;
    try {
      const blob = new Blob([CampaignStorage.export(active)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${active.slug}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setStorageError(toUserError(error, 'خطا در تهیه فایل JSON'));
    }
  };

  const importJson = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = CampaignStorage.import(String(reader.result));
        const nextCampaigns = refresh();
        if (imported && nextCampaigns) {
          setActiveId(imported.id);
          flash('ایمپورت شد.');
        } else if (!imported) {
          setStorageError('فایل JSON نامعتبر است.');
        }
      } catch (error) {
        setStorageError(toUserError(error, 'خطا در ایمپورت کمپین'));
      } finally {
        event.target.value = '';
      }
    };
    reader.onerror = () => {
      setStorageError('خواندن فایل JSON ممکن نشد.');
      event.target.value = '';
    };
    reader.onabort = () => {
      setStorageError('خواندن فایل JSON لغو شد.');
      event.target.value = '';
    };
    reader.readAsText(file);
  };

  const closePreview = useCallback(() => setPreviewOpen(false), []);
  const openPreview = () => {
    if (saveActive()) setPreviewOpen(true);
  };
  const retryStorage = () => {
    const nextCampaigns = refresh();
    if (nextCampaigns && !nextCampaigns.some((campaign) => campaign.id === activeId)) {
      setActiveId(nextCampaigns[0]?.id ?? '');
    }
  };

  if (!active) {
    return (
      <div dir="rtl" className="mx-auto max-w-xl py-6">
        {storageError ? (
          <ErrorState message={storageError} onRetry={retryStorage} />
        ) : (
          <Card elevation="raised">
            <EmptyState
              title="هنوز کمپینی وجود ندارد"
              description="برای شروع، اولین تجربه سینمایی خود را بسازید."
              action={<Button size="lg" onClick={createCampaign}><Plus className="h-4 w-4" aria-hidden="true" />ساخت اولین کمپین</Button>}
            />
          </Card>
        )}
      </div>
    );
  }

  return (
    <div dir="rtl" className="flex min-h-[32rem] flex-col font-sans text-text lg:h-[calc(100vh-140px)] lg:min-h-[480px]">
      {storageError && <ErrorState className="m-3" title="خطا در ذخیره‌سازی کمپین" message={storageError} onRetry={retryStorage} />}

      <div className="flex flex-wrap items-end gap-2 border-b border-line bg-surface p-3">
        <Select label="کمپین" value={activeId} onChange={(event) => { if (saveActive()) setActiveId(event.target.value); }} wrapperClassName="w-full sm:w-52" controlSize="lg">
          {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
        </Select>
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="lg" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="کمپین جدید" onClick={createCampaign}><Plus className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="lg" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="کپی کمپین" onClick={duplicateActive}><Copy className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="lg" className="h-11 w-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:h-9 sm:w-9" aria-label="حذف کمپین" onClick={() => { setDeleteError(''); setDeleteOpen(true); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-2 sm:ms-auto">
          <Button size="lg" onClick={saveActive}><Save className="h-4 w-4" aria-hidden="true" />ذخیره</Button>
          <Button variant="secondary" size="lg" onClick={openPreview}><Play className="h-4 w-4" aria-hidden="true" />پیش‌نمایش</Button>
          <Button variant={active.published ? 'success' : 'secondary'} size="lg" aria-pressed={active.published} onClick={togglePublish}>
            <Check className="h-4 w-4" aria-hidden="true" />
            {active.published ? 'منتشر شده' : 'انتشار'}
          </Button>
          <Button variant="ghost" size="lg" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="خروجی JSON" onClick={exportJson}><Download className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="lg" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="ورودی JSON" onClick={() => importInputRef.current?.click()}><Upload className="h-4 w-4" aria-hidden="true" /></Button>
          <input ref={importInputRef} type="file" accept="application/json" className="hidden" onChange={importJson} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 border-b border-line bg-surface-subtle px-3 py-3 sm:grid-cols-2 lg:grid-cols-[10rem_10rem_minmax(12rem,1fr)_auto] lg:items-end">
        <Input label="نام" value={active.name} onChange={(event) => updateField({ name: event.target.value })} controlSize="sm" />
        <Input label="اسلاگ" value={active.slug} onChange={(event) => updateField({ slug: event.target.value })} dir="ltr" className="text-start font-mono" controlSize="sm" />
        <Input label="عنوان SEO" value={active.seo.title} onChange={(event) => updateField({ seo: { ...active.seo, title: event.target.value } })} controlSize="sm" />
        <p className="truncate pb-2 text-2xs text-text-muted" dir="ltr">/experience/{active.slug}</p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-[24rem] min-w-0 flex-1 lg:min-h-0">
          <StudioCanvas />
        </div>
        <aside className="max-h-80 shrink-0 overflow-y-auto border-t border-line bg-surface lg:max-h-none lg:w-72 lg:border-s lg:border-t-0" aria-label="ویژگی‌های نود">
          <div className="border-b border-line-soft px-4 py-3 text-2xs font-bold text-text-muted">ویژگی‌های نود</div>
          <NodeInspector />
        </aside>
      </div>

      <Dialog
        open={previewOpen}
        onClose={closePreview}
        title="پیش‌نمایش کمپین"
        description={active.name}
        size="xl"
        tone="ink"
        footer={(
          <a href={`/experience/${active.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white underline">
            باز کردن در صفحه جدید
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      >
        <div className="h-[65vh] min-h-[20rem]">
          <ExperiencePreview graph={active.graph} />
        </div>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        title="حذف کمپین"
        message={deleteError || 'آیا از حذف این کمپین مطمئنید؟ این عمل قابل بازگشت نیست.'}
        confirmLabel="حذف کمپین"
        onConfirm={removeActive}
        onCancel={cancelDelete}
        loading={deleting}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4" role="status">
          <Card elevation="float" padding="sm" className="border-info-line bg-surface-ink text-white">
            <p className="whitespace-nowrap text-sm font-bold">{toast}</p>
          </Card>
        </div>
      )}
    </div>
  );
}

function ExperiencePreview({ graph }: { graph: Campaign['graph'] }) {
  return (
    <div className="h-full">
      <ExperiencePlayer
        graph={graph}
        rawGoldPerGramToman={8650000}
        onDirectPurchase={() => undefined}
      />
    </div>
  );
}
