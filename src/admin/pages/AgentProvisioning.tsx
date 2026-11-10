import React, { useState, useEffect } from 'react';
import { admin, apiErrorText } from '../api';
import { Bot, Loader2, AlertCircle, KeyRound, UserMinus, X } from 'lucide-react';

interface TeamRow {
  id: number;
  tenant_id: number;
  tenant_slug: string;
  tenant_name: string;
  package_id: string;
  template_name: string | null;
  status: 'provisioning' | 'ready' | 'failed' | 'offboarded';
  bots: number;
  last_error: string | null;
  updated_at: string | null;
}

interface TemplateRow { id: number; package_id: string; name: string; tagline: string | null }
interface TenantRow { id: number; name: string; slug: string; type: string | null; users_count?: number }
interface UserRow { id: number; name: string; phone: string | null; email: string | null }
interface Pairing { address: string; code: string; inviteUrl: string | null; expiresAt: number }

const statusLabels: Record<string, string> = {
  provisioning: 'در حال ساخت',
  ready: 'آماده',
  failed: 'ناموفق',
  offboarded: 'خارج شده',
};

const statusColors: Record<string, string> = {
  provisioning: 'bg-slate-100 text-slate-600',
  ready: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-rose-50 text-rose-600',
  offboarded: 'bg-slate-100 text-slate-400',
};

// BotAddress::tenantDomain is the authority (Task 10); this mirror exists only to say why a store is greyed out
// before the operator presses a button that would answer 422. Deliberately not stricter than the bot's ENTRY rule:
// an underscore slug is a real customer's slug and must stay provisionable.
// R46: the unsafe class is PCRE's `[\s...]` read without `/u`, which in PHP is the six ASCII whitespace characters —
// JavaScript's `\s` also matches U+00A0 and the other Unicode spaces, so mirroring it with `\s` greys out a slug the
// server accepts. The 320-unit cap is not mirrored either: `tenants.slug` is varchar(255), so the longest composed
// entry is 271 units and the arm could never fire. The cap that can bite is the one `pairingFor()` measures on
// `u<id>@t-<slug>`, and that stays the server's 422 with its Persian sentence — which is why pairing stays enabled.
const ENTRY_UNSAFE = /[ \t\n\r\f\v@,;<>"]|[\x00-\x1f]/;
const usableSlug = (slug: string) => {
  const label = `t-${(slug || '').trim().toLowerCase()}`;
  return label !== 't-' && !ENTRY_UNSAFE.test(label);
};

// R47: `revokePerson` answers its half-states in the body and `apiFetch` throws on every non-2xx, so the two counts
// have to be read off `e.body` instead of dropped under a bare error message. `revoked: 0` alone would be the
// sentence that reads as "signed out of everything" when the truth is "membership cut, sessions still alive".
const removalText = (r: { detached?: boolean; revoked?: number }) =>
  `${r.detached ? 'از این فروشگاه خارج شد' : 'هیچ عضویتی قطع نشد'} · ${r.revoked ?? 0} نشست باطل شد`;

/** The operator-facing answer for both arms of a removal: text on success, a prepared error carrying the half-state. */
const removalNotice = async (tenantId: number, userId: number) => {
  try {
    return removalText(await admin.agentTeams.revokePerson(tenantId, userId));
  } catch (e: any) {
    const half = e?.body;
    if (half && typeof half.detached === 'boolean') {
      throw new Error(`${apiErrorText(e)}\n\n${removalText(half)}\nهمین کار را دوباره بزنید.`);
    }
    throw e;
  }
};

export default function AdminAgentProvisioning({ isSuperadmin = false, can }: { isSuperadmin?: boolean; can?: (slug: string) => boolean }) {
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [people, setPeople] = useState<{ tenant: TenantRow; team: TeamRow; users: UserRow[]; truncated: boolean } | null>(null);
  const [loading, setLoading] = useState(true);

  const allowed = !can || can('agent_templates.manage');

  const load = async () => {
    setLoading(true);
    try {
      const [tenantData, teamData] = await Promise.all([admin.tenants.list(), admin.agentTeams.list()]);
      setTenants(tenantData.data || tenantData || []);
      setTeams(teamData.teams || []);
      setTemplates(teamData.templates || []);
    } catch (e: any) {
      alert(apiErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e: any) {
      // Task 11 answers 422 for a store whose slug cannot become an address, 502 when the bot refused and 503
      // when it was unreachable; `apiErrorText` surfaces the server's Persian sentence for all three, so the
      // operator's next move is written where the failure happened rather than in a log. `busy` is the double-click
      // guard (R37) — a fresh idempotency key per attempt dedupes nothing — and it is cleared here either way.
      alert(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const teamsOf = (tenantId: number) => teams.filter((team) => team.tenant_id === tenantId);
  const readyTeam = (tenantId: number) => teamsOf(tenantId).find((team) => team.status === 'ready') || null;

  // R48: pairing answers 409 unless the row is `ready`, because a code mints a person *of this store* —
  // `BotAddress::forTenant()` composes `u<id>@t-<slug>` and no package is in it. So the first ready row is enough to
  // prove the store really exists on the bot, which is why this modal hangs off `readyTeam()` rather than the tenant.
  const openPeople = async (tenant: TenantRow) => {
    const team = readyTeam(tenant.id);
    if (!team) return alert('برای این فروشگاه تیم آماده‌ای نیست.');
    try {
      // R44: `UserController::index` ends in `paginate(20)` and honours no `per_page`, so one response is only the
      // first 20 people. Follow `?page=` while the rows collected are fewer than `meta.total`, bounded at five
      // pages, and say so when the list stops short — the person an operator most needs to revoke can be number 21.
      // The store the list belongs to is settled server-side (Task 16a): on a platform request that names a store,
      // `?tenant_id=` wins over the panel's `X-Tenant` viewing context, so no client-side workaround is needed here.
      const first: any = await admin.users.list(tenant.id);
      const users: UserRow[] = first.data || first || [];
      const total = first.meta?.total ?? users.length;
      const lastPage = first.meta?.last_page ?? 1;
      for (let page = 2; users.length < total && page <= Math.min(lastPage, 5); page += 1) {
        const next: any = await admin.users.list(tenant.id, page);
        const more: UserRow[] = next.data || next || [];
        if (!more.length) break;
        users.push(...more);
      }
      setPeople({ tenant, team, users, truncated: users.length < total });
    } catch (e: any) {
      alert(apiErrorText(e));
    }
  };

  if (!isSuperadmin) {
    return (
      <div className="p-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-900">دسترسی محدود</p>
            <p className="text-xs text-amber-700 mt-1">فقط سوپرادمین می‌تواند تیم‌های ایجنت را مدیریت کند.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
          <Bot className="w-6 h-6 text-purple-600" /> تیم ایجنت فروشگاه‌ها
        </h1>
        <button onClick={load} className="text-xs px-3 py-2 rounded-lg bg-slate-100 font-bold">نوسازی</button>
      </div>

      <p className="text-xs text-slate-500 max-w-3xl leading-6">
        ساخت تیم، دامنه‌ی این فروشگاه را به فهرست ورود بات اضافه می‌کند و ایجنت‌ها را فقط برای people همین فروشگاه
        می‌سازد. خارج کردن فروشگاه همان دامنه را از فهرست حذف می‌کند و نشست‌های باقی‌مانده‌اش را باطل می‌کند.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> در حال بارگذاری…</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* R49: the store list is unfiltered on purpose. `TenantController::index` returns every tenant, and an
              inactive one still holds its allowlist entry and its agents until somebody offboards it — hiding it here
              would strand exactly the churned customers the removal path exists for. */}
          {tenants.map((tenant) => {
            const own = teamsOf(tenant.id);
            // A failed row is retryable — provision() reuses it through firstOrNew (Task 11) — so only a ready
            // or in-flight team takes the template off the shelf. Offboarded and failed both leave the door open.
            const selectable = templates.filter((template) => !own.some((team) => team.package_id === template.package_id && (team.status === 'ready' || team.status === 'provisioning')));
            const choice = picked[tenant.id] || selectable[0]?.package_id || '';
            return (
              <div key={tenant.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-800">{tenant.name}</p>
                    <p className="text-[11px] text-slate-400 font-mono" dir="ltr">{tenant.slug}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {own.map((team) => (
                      <span key={team.id} className={`text-[10px] px-2 py-1 rounded-full font-bold ${statusColors[team.status]}`}>
                        {team.template_name || team.package_id}: {statusLabels[team.status]}
                      </span>
                    ))}
                  </div>
                </div>

                {own.filter((team) => team.status === 'failed').map((team) => (
                  <p key={`err-${team.id}`} className="text-[11px] text-rose-600 bg-rose-50 rounded-lg p-2 leading-5 whitespace-pre-line" dir="auto">
                    {team.last_error || 'ساخت تیم ناموفق بود.'}
                  </p>
                ))}

                {!usableSlug(tenant.slug) && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg p-2 leading-5">
                    اسلاگ این فروشگاه نشانی ایجنت نمی‌سازد: خالی است یا نویسه‌ی غیرمجاز دارد.
                    اسلاگ فروشگاه از پنل قابل ویرایش نیست؛ باید بیرون از پنل درست شود. زیرخط و خط تیره هر دو مجازند.
                  </p>
                )}

                {allowed && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="border border-slate-200 rounded-lg px-2 py-2 text-xs font-bold min-w-40"
                      value={choice}
                      onChange={(e) => setPicked({ ...picked, [tenant.id]: e.target.value })}
                      disabled={!selectable.length || busy === `provision:${tenant.id}`}
                    >
                      {selectable.length ? selectable.map((template) => (
                        <option key={template.package_id} value={template.package_id}>{template.name}</option>
                      )) : <option value="">قالب آماده‌ای نیست</option>}
                    </select>
                    <button
                      onClick={() => run(`provision:${tenant.id}`, async () => { await admin.agentTeams.provision(tenant.id, choice); await load(); })}
                      disabled={!choice || !usableSlug(tenant.slug) || busy === `provision:${tenant.id}`}
                      className="bg-purple-600 text-white px-3 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {busy === `provision:${tenant.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />} ساخت تیم
                    </button>
                    {readyTeam(tenant.id) && (
                      <button onClick={() => openPeople(tenant)} className="bg-slate-100 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" /> دسترسی نفرات
                      </button>
                    )}
                    {own.filter((team) => team.status !== 'offboarded').map((team) => (
                      <button
                        key={`off-${team.id}`}
                        onClick={() => run(`offboard:${team.id}`, async () => {
                          // R50: a row stranded in `provisioning` is un-stranded only through this button, so it stays
                          // offered — and the confirm promises just what offboard() certainly does.
                          if (!confirm(`تیم «${team.template_name || team.package_id}» از این فروشگاه خارج شود؟ دامنه‌ی این فروشگاه از فهرست ورود بات حذف می‌شود و رکورد تیم بسته می‌شود.`)) return;
                          await admin.agentTeams.offboard(tenant.id, team.package_id);
                          await load();
                        })}
                        disabled={busy === `offboard:${team.id}`}
                        className="text-xs px-3 py-2 rounded-lg bg-rose-50 text-rose-700 font-bold"
                      >
                        خارج کردن
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {people && (
        <Modal title={`دسترسی نفرات «${people.tenant.name}»`} onClose={() => setPeople(null)}>
          <p className="text-[11px] text-slate-500 leading-6">
            کد جفت‌شدن فقط برای همین نفر و همین فروشگاه کار می‌کند و ده دقیقه عمر دارد. خروج نفر همعضویت او را از
            فروشگاه قطع می‌کند و نشست‌های بازِ همان نشانی را باطل می‌کند.
          </p>
          <div className="space-y-2">
            {people.users.map((user) => (
              <div key={user.id} className="flex items-center justify-between gap-2 border border-slate-200 rounded-xl p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{user.name}</p>
                  <p className="text-[11px] text-slate-400" dir="ltr">{user.phone || user.email || `u${user.id}`}</p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button
                    onClick={() => run(`pair:${user.id}`, async () => {
                      setPairing(await admin.agentTeams.pairing(people.tenant.id, { package_id: people.team.package_id, user_id: user.id }));
                    })}
                    disabled={busy === `pair:${user.id}`}
                    className="text-xs px-3 py-2 rounded-lg bg-purple-600 text-white font-bold"
                  >
                    کد جفت‌شدن
                  </button>
                  <button
                    onClick={() => run(`revoke:${user.id}`, async () => {
                      if (!confirm(`«${user.name}» از این فروشگاه خارج شود؟`)) return;
                      // R47: one renderer for both arms, and a 502/503 half-state keeps its counts because
                      // `removalNotice` moves them out of `e.body` before the generic alert sees the error.
                      alert(await removalNotice(people.tenant.id, user.id));
                      await load();
                    })}
                    disabled={busy === `revoke:${user.id}`}
                    className="text-xs px-3 py-2 rounded-lg bg-rose-50 text-rose-700 font-bold flex items-center gap-1"
                  >
                    <UserMinus className="w-3.5 h-3.5" /> خارج کردن
                  </button>
                </div>
              </div>
            ))}
            {people.truncated && (
              <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg p-2 leading-5">فقط ۱۰۰ نفر اول نمایش داده می‌شود؛ برای باقی، شماره صفحه را در فهرست «کاربران» ببینید.</p>
            )}
            {!people.users.length && <p className="text-xs text-slate-400">کاربری برای این فروشگاه نیست.</p>}
          </div>
        </Modal>
      )}

      {pairing && (
        <Modal title="کد جفت‌شدن" onClose={() => setPairing(null)}>
          <p className="text-3xl font-black tracking-widest text-center py-4 bg-slate-50 rounded-xl" dir="ltr">{pairing.code}</p>
          <p className="text-[11px] text-slate-500 mt-3 leading-6" dir="ltr">{pairing.address}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            معتبر تا: {new Date(pairing.expiresAt).toLocaleString('fa-IR')}
          </p>
          {pairing.inviteUrl && (
            <p className="text-[11px] text-slate-400 mt-2 break-all font-mono" dir="ltr">{pairing.inviteUrl}</p>
          )}
          <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg p-2 mt-3 leading-6">
            این کد را فقط به همان نفر بدهید؛ نشانی فروشگاه داخل آن پنهان است و با یک نشانی دیگر کار نمی‌کند.
            نشانی دعوت خودش یک رمز ورود است؛ به همان نفر بدهید و در هیچ گفت‌وگو، ایمیل یا یادداشتی که باقی می‌ماند جای‌گذاری نکنید.
          </p>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl p-5 w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-black text-slate-800">{title}</p>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
