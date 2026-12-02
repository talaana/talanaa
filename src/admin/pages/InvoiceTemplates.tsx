import React, { useState, useEffect } from 'react';
import { admin } from '../api';
import { FileText, Plus, Copy, Star, Eye, Trash2, Edit2, Check } from 'lucide-react';
import { toUserError } from '../../lib/errors';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  StatusPill,
  type BadgeTone,
} from '../../components/ui';
import InvoiceRenderer from '../components/InvoiceRenderer';
import InvoiceTemplateEditor from '../components/InvoiceTemplateEditor';

interface Block {
  id: string;
  type: string;
  visible: boolean;
  props: Record<string, any>;
}

interface Template {
  id: number;
  tenant_id: number | null;
  name: string;
  slug: string;
  type: 'system' | 'custom';
  status: 'draft' | 'published' | 'archived';
  schema_version: number;
  blocks: Block[];
  styles: Record<string, any> | null;
  preview_metadata: Record<string, any> | null;
  is_default: boolean;
  created_by: number | null;
  created_at: string;
}

const statusLabels: Record<string, string> = {
  draft: 'پیش‌نویس',
  published: 'منتشر شده',
  archived: 'آرشیو',
};

const statusTones: Record<string, BadgeTone> = {
  draft: 'neutral',
  published: 'success',
  archived: 'danger',
};

const TEMPLATE_FORM_ID = 'admin-invoice-template-form';

export default function AdminInvoiceTemplates({ isSuperadmin = false, can }: { isSuperadmin?: boolean; can?: (slug: string) => boolean }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cloningId, setCloningId] = useState<number | null>(null);
  const [defaultingId, setDefaultingId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Template | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [showPreview, setShowPreview] = useState<Template | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await admin.invoiceTemplates.list();
      setTemplates(data.data || data || []);
    } catch (error) {
      setLoadError(toUserError(error, 'بارگذاری قالب‌های فاکتور انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleClone = async (id: number) => {
    setCloningId(id);
    setActionError('');
    try {
      await admin.invoiceTemplates.clone(id);
      load();
    } catch (error) {
      setActionError(toUserError(error, 'کپی قالب انجام نشد.'));
    } finally {
      setCloningId(null);
    }
  };

  const handleSetDefault = async (id: number) => {
    setDefaultingId(id);
    setActionError('');
    try {
      await admin.invoiceTemplates.setDefault(id);
      load();
    } catch (error) {
      setActionError(toUserError(error, 'تنظیم قالب پیش‌فرض انجام نشد.'));
    } finally {
      setDefaultingId(null);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    setActionError('');
    try {
      await admin.invoiceTemplates.remove(archiveTarget.id);
      setArchiveTarget(null);
      load();
    } catch (error) {
      setActionError(toUserError(error, 'آرشیو قالب انجام نشد.'));
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  const handleEditorSave = async (data: { name: string; blocks: Block[]; styles: any }) => {
    if (!editingTemplate) return;
    try {
      await admin.invoiceTemplates.update(editingTemplate.id, data);
      load();
    } catch (error) {
      const message = toUserError(error, 'ذخیره قالب انجام نشد.');
      setActionError(message);
      throw new Error(message);
    }
  };

  const systemTemplates = templates.filter(template => template.type === 'system');
  const customTemplates = templates.filter(template => template.type === 'custom');

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong">
            {isSuperadmin ? 'قالب‌های سیستمی فاکتور' : 'قالب‌های فاکتور'}
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            {isSuperadmin ? 'مدیریت قالب‌های گلوبال برای همه فروشگاه‌ها' : 'مدیریت و سفارشی‌سازی ظاهر فاکتورها'}
          </p>
        </div>
        <Button size="lg" onClick={() => setShowCreate(true)} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" aria-hidden="true" />
          قالب جدید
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
        <LoadingState label="در حال بارگذاری قالب‌های فاکتور…" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <>
          {systemTemplates.length > 0 && (
            <section className="space-y-3 no-print" aria-labelledby="system-invoice-templates">
              <h3 id="system-invoice-templates" className="text-base font-extrabold text-text-strong">قالب‌های سیستمی</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {systemTemplates.map(template => (
                  <React.Fragment key={template.id}>
                    <TemplateCard
                      template={template}
                      cloning={cloningId === template.id}
                      defaulting={defaultingId === template.id}
                      onPreview={() => setShowPreview(template)}
                      onClone={() => handleClone(template.id)}
                      onEdit={isSuperadmin ? () => setEditingTemplate(template) : undefined}
                      onArchive={isSuperadmin && !template.is_default ? () => setArchiveTarget(template) : undefined}
                      onSetDefault={isSuperadmin && !template.is_default ? () => handleSetDefault(template.id) : undefined}
                    />
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}

          {!isSuperadmin && customTemplates.length > 0 && (
            <section className="space-y-3 no-print" aria-labelledby="custom-invoice-templates">
              <h3 id="custom-invoice-templates" className="text-base font-extrabold text-text-strong">قالب‌های شما</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {customTemplates.map(template => (
                  <React.Fragment key={template.id}>
                    <TemplateCard
                      template={template}
                      cloning={cloningId === template.id}
                      defaulting={defaultingId === template.id}
                      onPreview={() => setShowPreview(template)}
                      onClone={() => handleClone(template.id)}
                      onSetDefault={can?.('invoice_templates.manage_default') && !template.is_default ? () => handleSetDefault(template.id) : undefined}
                      onArchive={!template.is_default ? () => setArchiveTarget(template) : undefined}
                      onEdit={() => setEditingTemplate(template)}
                    />
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}

          {!isSuperadmin && customTemplates.length === 0 && systemTemplates.length > 0 && (
            <Card className="no-print">
              <EmptyState
                icon={<FileText className="h-6 w-6" aria-hidden="true" />}
                title="هنوز قالب سفارشی نساخته‌اید"
                description="از قالب‌های سیستمی کپی بگیرید یا از صفر شروع کنید."
                action={<Button size="lg" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" aria-hidden="true" />ساخت قالب</Button>}
              />
            </Card>
          )}

          {(isSuperadmin ? systemTemplates.length === 0 : templates.length === 0) && (
            <Card className="no-print">
              <EmptyState
                icon={<FileText className="h-6 w-6" aria-hidden="true" />}
                title={isSuperadmin ? 'هنوز قالب سیستمی وجود ندارد' : 'قالبی ثبت نشده'}
                description={isSuperadmin ? 'اولین قالب سیستمی را بسازید.' : 'اولین قالب فاکتور خود را بسازید.'}
                action={<Button size="lg" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" aria-hidden="true" />قالب جدید</Button>}
              />
            </Card>
          )}
        </>
      )}

      {showPreview && (
        <Dialog
          open
          onClose={() => setShowPreview(null)}
          title={`پیش‌نمایش: ${showPreview.name}`}
          presentation="sheet"
          size="xl"
        >
          <div className="overflow-x-auto py-2">
            <div style={{ transform: 'scale(0.75)', transformOrigin: 'top center' }}>
              <InvoiceRenderer blocks={showPreview.blocks} styles={showPreview.styles || undefined} invoice={{} as any} preview />
            </div>
          </div>
        </Dialog>
      )}

      {showCreate && (
        <CreateModal onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); load(); }} templates={templates} />
      )}

      {editingTemplate && (
        <InvoiceTemplateEditor
          templateId={editingTemplate.id}
          initialBlocks={editingTemplate.blocks}
          initialStyles={editingTemplate.styles || undefined}
          templateName={editingTemplate.name}
          onSave={handleEditorSave}
          onClose={() => setEditingTemplate(null)}
        />
      )}

      <div className="[&_button]:min-h-11 sm:[&_button]:min-h-0">
        <ConfirmDialog
          open={archiveTarget !== null}
          title="آرشیو قالب"
          message={`آیا از آرشیو قالب «${archiveTarget?.name || ''}» مطمئنید؟`}
          confirmLabel="آرشیو قالب"
          loading={archiving}
          onConfirm={handleArchive}
          onCancel={() => setArchiveTarget(null)}
        />
      </div>
    </div>
  );
}

function TemplateCard({ template, cloning, defaulting, onPreview, onClone, onSetDefault, onArchive, onEdit }: {
  template: Template;
  cloning: boolean;
  defaulting: boolean;
  onPreview: () => void;
  onClone: () => void;
  onSetDefault?: () => void;
  onArchive?: () => void;
  onEdit?: () => void;
}) {
  return (
    <Card
      as="article"
      padding="none"
      elevation={template.is_default ? 'raised' : 'flat'}
      className={template.is_default ? 'border-accent-soft' : ''}
    >
      <div className="relative grid h-32 place-items-center overflow-hidden bg-surface-subtle" aria-hidden="true">
        <div className="pointer-events-none" style={{ transform: 'scale(0.25)', transformOrigin: 'center' }}>
          <InvoiceRenderer blocks={template.blocks} styles={template.styles || undefined} invoice={{} as any} preview />
        </div>
        {template.is_default && (
          <Badge tone="accent" size="sm" className="absolute end-2 top-2">
            <Star className="h-3 w-3" aria-hidden="true" />
            پیش‌فرض
          </Badge>
        )}
        {template.type === 'system' && (
          <Badge tone="info" size="sm" className="absolute start-2 top-2">سیستمی</Badge>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h4 className="min-w-0 text-sm font-extrabold text-text-strong">{template.name}</h4>
          <StatusPill label={statusLabels[template.status]} tone={statusTones[template.status] || 'neutral'} />
        </div>
        {template.preview_metadata?.description && (
          <p className="ellipsis-2 text-2xs leading-relaxed text-text-muted">{template.preview_metadata.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
          <Button variant="secondary" size="sm" onClick={onPreview} className="min-h-11 flex-1 sm:min-h-0">
            <Eye className="h-4 w-4" aria-hidden="true" />
            پیش‌نمایش
          </Button>
          <Button variant="soft" size="sm" loading={cloning} onClick={onClone} className="min-h-11 sm:min-h-0">
            <Copy className="h-4 w-4" aria-hidden="true" />
            کپی
          </Button>
          {onEdit && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`ویرایش قالب ${template.name}`}
              onClick={onEdit}
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              <Edit2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          {onSetDefault && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`تنظیم قالب ${template.name} به عنوان پیش‌فرض`}
              loading={defaulting}
              onClick={onSetDefault}
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              <Star className="h-4 w-4 text-success" aria-hidden="true" />
            </Button>
          )}
          {onArchive && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`آرشیو قالب ${template.name}`}
              onClick={onArchive}
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function CreateModal({ onClose, onCreated, templates }: { onClose: () => void; onCreated: () => void; templates: Template[] }) {
  const [mode, setMode] = useState<'blank' | 'clone'>('blank');
  const [cloneFrom, setCloneFrom] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [nameError, setNameError] = useState('');
  const [error, setError] = useState('');

  const defaultBlocks: Block[] = [
    { id: 'header', type: 'header', visible: true, props: {} },
    { id: 'seller_info', type: 'seller_info', visible: true, props: {} },
    { id: 'buyer_info', type: 'buyer_info', visible: true, props: {} },
    { id: 'invoice_meta', type: 'invoice_meta', visible: true, props: {} },
    { id: 'items_table', type: 'items_table', visible: true, props: {} },
    { id: 'totals', type: 'totals', visible: true, props: {} },
    { id: 'notes', type: 'notes', visible: true, props: {} },
    { id: 'signature', type: 'signature', visible: true, props: {} },
    { id: 'footer', type: 'footer', visible: true, props: {} },
  ];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setNameError('نام قالب را وارد کنید.'); setError(''); return; }
    setNameError('');
    setLoading(true);
    setError('');
    try {
      if (mode === 'clone' && cloneFrom) {
        await admin.invoiceTemplates.clone(parseInt(cloneFrom), { name });
      } else {
        await admin.invoiceTemplates.create({ name, blocks: defaultBlocks });
      }
      onCreated();
    } catch (submitError) {
      setError(toUserError(submitError, 'ساخت قالب انجام نشد.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={loading ? () => {} : onClose}
      title="قالب جدید"
      description="قالب را از صفر بسازید یا از یک قالب موجود کپی بگیرید."
      presentation="sheet"
      dismissable={!loading}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button type="submit" form={TEMPLATE_FORM_ID} size="lg" loading={loading}>
            <Check className="h-4 w-4" aria-hidden="true" />
            ساخت قالب
          </Button>
        </>
      }
    >
      <form id={TEMPLATE_FORM_ID} onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="نام قالب"
          value={name}
          onChange={event => { setName(event.target.value); if (nameError) setNameError(''); }}
          placeholder="مثال: قالب رسمی"
          error={nameError || undefined}
          controlSize="lg"
          data-autofocus
        />

        <fieldset>
          <legend className="mb-2 text-2xs font-bold text-text">نوع قالب</legend>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={mode === 'blank' ? 'soft' : 'secondary'} aria-pressed={mode === 'blank'} onClick={() => setMode('blank')} className="min-h-11">
              از صفر
            </Button>
            <Button type="button" variant={mode === 'clone' ? 'soft' : 'secondary'} aria-pressed={mode === 'clone'} onClick={() => setMode('clone')} className="min-h-11">
              کپی از موجود
            </Button>
          </div>
        </fieldset>

        {mode === 'clone' && (
          <Select label="کپی از" value={cloneFrom} onChange={event => setCloneFrom(event.target.value)} controlSize="lg">
            <option value="">انتخاب کنید...</option>
            {templates.map(template => <option key={template.id} value={template.id}>{template.name} ({template.type === 'system' ? 'سیستمی' : 'سفارشی'})</option>)}
          </Select>
        )}

        {error && <ErrorState title="ساخت قالب انجام نشد" message={error} />}
      </form>
    </Dialog>
  );
}
