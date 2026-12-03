import React, { useState, useEffect } from 'react';
import { admin, apiErrorText } from '../api';
import { Bot, Plus, Copy, Trash2, Loader2, Upload, AlertCircle } from 'lucide-react';

interface AgentRow {
  key: string;
  name: string;
  title?: string | null;
  description?: string | null;
  soul?: string | null;
  color: string;
  mascot_expression?: string | null;
}

interface RoomRow {
  key: string;
  name: string;
  bulletin?: string | null;
  members: string[];
  membersText?: string;
  responder_kind: 'agent' | 'everyone' | 'mentions';
  responder_agent_key?: string | null;
}

interface Template {
  id: number;
  package_id: string;
  name: string;
  tagline: string;
  summary: string;
  category: string;
  release: string;
  status: 'draft' | 'published' | 'archived';
  leader_agent_key: string | null;
  agents: AgentRow[];
  rooms: RoomRow[];
}

// MAUS_COLOR_NAMES (shared/wire.ts:66 in OpenMausBot). "gold" is deliberately absent: the bot has no such colour.
// Re-check AgentTemplateController::COLORS in talana-backend when this list changes; it is the nearer authority.
const COLORS = ['green', 'blue', 'red', 'orange', 'purple', 'cyan', 'pink', 'yellow', 'teal', 'coral', 'silver', 'chrome'];

const statusLabels: Record<string, string> = { draft: 'پیش‌نویس', published: 'منتشر شده', archived: 'آرشیو' };
const statusColors: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  published: 'bg-emerald-50 text-emerald-700',
  archived: 'bg-rose-50 text-rose-600',
};

const emptyTemplate = (): Template => ({
  id: 0, package_id: '', name: '', tagline: '', summary: '', category: 'gold', release: '1.0.0',
  status: 'draft', leader_agent_key: null, agents: [], rooms: [],
});

export default function AdminAgentTemplates({ isSuperadmin = false, can }: { isSuperadmin?: boolean; can?: (slug: string) => boolean }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [draft, setDraft] = useState<Template | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Display only: the API authorises with assertSuperAdminOnly(), so this hides buttons and protects nothing.
  const editable = !can || can('agent_templates.manage');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await admin.agentTemplates.list();
      setTemplates(data.data || data || []);
    } catch (e: any) {
      setError(apiErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  // R76: same guard R71 put on the provisioning page. A store admin reaching this page deep-linked fired a request
  // the render path then disowned — `:80-92` returns the «دسترسی محدود» card without ever reading `error`, so the 403
  // answer went to a state nothing shows. `isSuperadmin` is a dep because the panel learns it from an async
  // permission fetch: with `[]` the page can mount as false and then never load at all.
  useEffect(() => { if (isSuperadmin) load(); }, [isSuperadmin]);

  if (!isSuperadmin) {
    return (
      <div className="p-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-900">دسترسی محدود</p>
            <p className="text-xs text-amber-700 mt-1">فقط سوپرادمین می‌تواند قالب تیم‌های هوش مصنوعی را ببیند.</p>
          </div>
        </div>
      </div>
    );
  }

  const patch = (changes: Partial<Template>) => setDraft((current) => ({ ...(current as Template), ...changes }));

  const patchAgent = (index: number, changes: Partial<AgentRow>) =>
    patch({ agents: (draft?.agents ?? []).map((agent, i) => (i === index ? { ...agent, ...changes } : agent)) });

  const patchRoom = (index: number, changes: Partial<RoomRow>) =>
    patch({ rooms: (draft?.rooms ?? []).map((room, i) => (i === index ? { ...room, ...changes } : room)) });

  const openDraft = (template: Template) => setDraft({
    ...template,
    rooms: template.rooms.map((room) => ({ ...room, membersText: room.members.join(', ') })),
  });

  // A room or a leader still pointing at a removed agent would survive until the server's cross-check rejects it.
  const removeAgent = (index: number) => {
    const removed = (draft?.agents ?? [])[index];
    if (!removed) return;
    patch({
      agents: (draft?.agents ?? []).filter((_, i) => i !== index),
      rooms: (draft?.rooms ?? []).map((room) => (
        room.responder_agent_key === removed.key ? { ...room, responder_agent_key: null } : room
      )),
      leader_agent_key: draft?.leader_agent_key === removed.key ? null : draft?.leader_agent_key,
    });
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    const payload = {
      ...draft,
      rooms: draft.rooms.map(({ membersText, ...room }) => ({
        ...room,
        members: (membersText ?? '').split(',').map((member) => member.trim()).filter(Boolean),
      })),
    };
    try {
      if (draft.id) await admin.agentTemplates.update(draft.id, payload);
      else await admin.agentTemplates.create(payload);
      setDraft(null);
      await load();
    } catch (e: any) {
      setError(apiErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const publish = async (template: Template) => {
    setError(null);
    try {
      await admin.agentTemplates.publish(template.id);
      await load();
    } catch (e: any) {
      setError(apiErrorText(e));
    }
  };

  const archive = async (template: Template) => {
    if (!confirm('آیا از آرشیو این قالب مطمئنید؟')) return;
    setError(null);
    try {
      await admin.agentTemplates.remove(template.id);
      await load();
    } catch (e: any) {
      setError(apiErrorText(e));
    }
  };

  const duplicate = async (template: Template) => {
    setError(null);
    try {
      await admin.agentTemplates.clone(template.id);
      await load();
    } catch (e: any) {
      setError(apiErrorText(e));
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
          <Bot className="w-6 h-6 text-purple-600" />
          قالب تیم‌های هوش مصنوعی
        </h1>
        {editable && !draft && (
          <button onClick={() => openDraft(emptyTemplate())} className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg text-sm font-bold">
            <Plus className="w-4 h-4" /> تیم جدید
          </button>
        )}
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg p-3 whitespace-pre-line">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
        </div>
      ) : templates.length === 0 && !draft ? (
        <div className="text-center py-16 text-slate-400 text-sm">هنوز قالبی ساخته نشده است.</div>
      ) : (
        !draft && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {templates.map((template) => (
              <div key={template.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-black text-slate-800">{template.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{template.package_id} · نسخه {template.release}</p>
                  </div>
                  <span className={`text-[11px] px-2 py-1 rounded-full font-bold ${statusColors[template.status]}`}>
                    {statusLabels[template.status]}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{template.tagline}</p>
                <p className="text-xs text-slate-500">
                  {template.agents.length} ایجنت · {template.rooms.length} اتاق
                </p>
                {editable && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {template.status !== 'archived' && (
                      <button onClick={() => openDraft(template)} className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold">ویرایش</button>
                    )}
                    {template.status !== 'published' && (
                      <button onClick={() => publish(template)} className="text-xs px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" /> انتشار
                      </button>
                    )}
                    <button onClick={() => duplicate(template)} className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center gap-1">
                      <Copy className="w-3.5 h-3.5" /> رونوشت
                    </button>
                    {template.status !== 'archived' && (
                      <button onClick={() => archive(template)} className="text-xs px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 font-bold flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> بایگانی
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {draft && (
        <div className="bg-white border border-purple-200 rounded-xl p-5 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="شناسه‌ی بسته (package_id)" hint="حروف کوچک و خط تیره؛ هویت تیم در سراسر نسخه‌ها.">
              <input
                className={latinInputClass}
                dir="ltr"
                value={draft.package_id}
                disabled={!!draft.id}
                onChange={(e) => patch({ package_id: e.target.value })}
              />
            </Field>
            <Field label="نام تیم" hint="تا ۱۰۰ نویسه؛ ربات تنها ۶۰ نویسه‌ی اول را به‌عنوان نام تیم نگه می‌دارد.">
              <input className={inputClass} value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
            </Field>
            <Field label="شعار کوتاه">
              <input className={inputClass} value={draft.tagline} onChange={(e) => patch({ tagline: e.target.value })} />
            </Field>
            <Field label="نسخه">
              <input className={latinInputClass} dir="ltr" value={draft.release} onChange={(e) => patch({ release: e.target.value })} />
            </Field>
            <div className="md:col-span-2">
              <Field label="توضیح کامل">
                <textarea className={inputClass} rows={3} value={draft.summary} onChange={(e) => patch({ summary: e.target.value })} />
              </Field>
            </div>
          </div>

          <Section title={`ایجنت‌ها (${draft.agents.length})`}>
            {draft.agents.map((agent, index) => (
              <div key={index} className="border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <input className={latinInputClass} dir="ltr" placeholder="key" value={agent.key} onChange={(e) => patchAgent(index, { key: e.target.value })} />
                  <input className={inputClass} placeholder="نام" value={agent.name} onChange={(e) => patchAgent(index, { name: e.target.value })} />
                  <input className={inputClass} placeholder="عنوان شغلی" value={agent.title ?? ''} onChange={(e) => patchAgent(index, { title: e.target.value })} />
                  <select className={inputClass} dir="ltr" value={agent.color} onChange={(e) => patchAgent(index, { color: e.target.value })}>
                    {COLORS.map((color) => <option key={color} value={color}>{color}</option>)}
                  </select>
                </div>
                <textarea
                  className={inputClass}
                  rows={4}
                  placeholder="دستورالعمل همیشگی (soul)"
                  value={agent.soul ?? ''}
                  onChange={(e) => patchAgent(index, { soul: e.target.value })}
                />
                <button
                  onClick={() => removeAgent(index)}
                  className="text-xs text-rose-600 font-bold"
                >
                  حذف این ایجنت
                </button>
              </div>
            ))}
            <button
              onClick={() => patch({ agents: [...draft.agents, { key: '', name: '', color: 'green', soul: '' }] })}
              className="text-xs px-3 py-2 rounded-lg bg-slate-100 font-bold"
            >
              + ایجنت
            </button>
          </Section>

          <Section title={`اتاق‌ها (${draft.rooms.length})`}>
            {draft.rooms.map((room, index) => (
              <div key={index} className="border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input className={latinInputClass} dir="ltr" placeholder="key" value={room.key} onChange={(e) => patchRoom(index, { key: e.target.value })} />
                  <input className={inputClass} placeholder="نام اتاق" value={room.name} onChange={(e) => patchRoom(index, { name: e.target.value })} />
                  <select
                    className={inputClass}
                    value={room.responder_kind}
                    onChange={(e) => patchRoom(index, { responder_kind: e.target.value as RoomRow['responder_kind'] })}
                  >
                    <option value="agent">یک ایجنت پاسخ می‌دهد</option>
                    <option value="mentions">فقط با نام‌بردن</option>
                    <option value="everyone">همه</option>
                  </select>
                </div>
                {/* The server wants `members` as a non-empty array of non-empty keys, so this raw text is parsed at save, not on every keystroke. */}
                <input
                  className={latinInputClass}
                  dir="ltr"
                  placeholder="عضوها، با کاما: gold-valuator, invoice-clerk"
                  value={room.membersText ?? ''}
                  onChange={(e) => patchRoom(index, { membersText: e.target.value })}
                />
                {room.responder_kind === 'agent' && (
                  <select
                    className={inputClass}
                    value={room.responder_agent_key ?? ''}
                    onChange={(e) => patchRoom(index, { responder_agent_key: e.target.value })}
                  >
                    <option value="">منتخب کنید</option>
                    {draft.agents.map((agent, agentIndex) => <option key={agentIndex} value={agent.key}>{agent.name}</option>)}
                  </select>
                )}
                <textarea
                  className={inputClass}
                  rows={2}
                  placeholder="تابلوی اتاق (bulletin)"
                  value={room.bulletin ?? ''}
                  onChange={(e) => patchRoom(index, { bulletin: e.target.value })}
                />
                <button
                  onClick={() => patch({ rooms: draft.rooms.filter((_, i) => i !== index) })}
                  className="text-xs text-rose-600 font-bold"
                >
                  حذف این اتاق
                </button>
              </div>
            ))}
            <button
              onClick={() => patch({ rooms: [...draft.rooms, { key: '', name: '', members: [], membersText: '', responder_kind: 'agent', responder_agent_key: null }] })}
              className="text-xs px-3 py-2 rounded-lg bg-slate-100 font-bold"
            >
              + اتاق
            </button>
          </Section>

          <Field label="رهبر تیم">
            <select className={inputClass} value={draft.leader_agent_key ?? ''} onChange={(e) => patch({ leader_agent_key: e.target.value || null })}>
              <option value="">بی‌رهبر</option>
              {draft.agents.map((agent, agentIndex) => <option key={agentIndex} value={agent.key}>{agent.name}</option>)}
            </select>
          </Field>

          <div className="flex gap-2">
            <button onClick={save} disabled={saving} className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} ذخیره
            </button>
            <button onClick={() => setDraft(null)} className="bg-slate-100 text-slate-700 px-4 py-2 rounded-lg text-sm font-bold">انصراف</button>
          </div>
        </div>
      )}
    </div>
  );
}

const inputClass = 'w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500';
// Latin identifiers are typed left-to-right even inside the RTL panel; see Tenants.tsx and Branches.tsx.
const latinInputClass = `${inputClass} font-mono text-left`;

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold text-slate-600">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-black text-slate-700">{title}</p>
      {children}
    </div>
  );
}
