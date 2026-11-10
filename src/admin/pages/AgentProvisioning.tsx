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
  `${r.detached ? 'از این فروشگاه خارج شد' : 'هیچ عضویتی قطع نشد'} · ${(r.revoked ?? 0).toLocaleString('fa-IR')} نشست باطل شد`;

/** The operator-facing answer for a removal: text plus `cut` on success, a prepared error on a half-state. `cut` is
 *  only ever answered on the success arm, which is the one arm with nothing left to retry. */
const removalNotice = async (tenantId: number, userId: number) => {
  try {
    const answer = await admin.agentTeams.revokePerson(tenantId, userId);
    return { text: removalText(answer), cut: answer.detached === true };
  } catch (e: any) {
    const half = e?.body;
    // R65: only a body that actually carries a session claim may state a count or ask for a retry. The 422 bad-slug
    // arm (`{message, detached: false}`) carries neither, because `BotAddress::forTenant()` threw before the bot was
    // ever called; promising «۰ نشست باطل شد» and a re-run there is the same false direction R45 removed.
    if (half && (typeof half.revoked === 'number' || Array.isArray(half.session_ids))) {
      // R73: the prepared sentence rides out as an `Error` because `run()` reports through `apiErrorText`, which
      // returns `e.message` verbatim whenever the body carries no `errors` map (`api.ts:61-70`). Drop that
      // fallthrough and this message is silently replaced by the server's single line.
      throw new Error(`${apiErrorText(e)}\n\n${removalText(half)}\nهمین کار را دوباره بزنید.`);
    }
    if (half && half.detached === false) throw new Error(`${apiErrorText(e)}\nهیچ عضویتی قطع نشد`);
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
  const [people, setPeople] = useState<{ tenant: TenantRow; team: TeamRow; users: UserRow[]; total: number; truncated: boolean } | null>(null);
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

  // R71: the guard below already decides that a non-superadmin sees only «دسترسی محدود», so the load must not run
  // first and answer 403 in an alert ahead of that card. `isSuperadmin` is in the deps because the panel learns it
  // from an async permission fetch: with `[]` the page can mount as false and then never load at all.
  useEffect(() => { if (isSuperadmin) load(); }, [isSuperadmin]);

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
      // R75: clear only if this call still owns the slot. `busy` is one slot for the whole page and R69 put a chain of
      // up to five round trips behind it, so a build started while that chain runs overlaps it; an unconditional
      // `setBusy(null)` from whichever finished first would drop the double-click guard while the other was still in
      // flight. The slot can still name only one in-flight key, so an overlapped spinner can hide — what it can no
      // longer do is unlock a live action.
      setBusy((prev) => (prev === key ? null : prev));
    }
  };

  const teamsOf = (tenantId: number) => teams.filter((team) => team.tenant_id === tenantId);
  const readyTeam = (tenantId: number) => teamsOf(tenantId).find((team) => team.status === 'ready') || null;

  // R48: pairing answers 409 unless the row is `ready`, because a code mints a person *of this store* —
  // `BotAddress::forTenant()` composes `u<id>@t-<slug>` and no package is in it. So the first ready row is enough to
  // prove the store really exists on the bot, which is why this modal hangs off `readyTeam()` rather than the tenant.
  // R69: through `run()`, so the chain that can be five round trips long owns the button and the spinner; unguarded,
  // a slow chain for one store could land its people list after the operator had opened another store's modal.
  const openPeople = (tenant: TenantRow) => run(`people:${tenant.id}`, async () => {
    const team = readyTeam(tenant.id);
    if (!team) {
      alert('برای این فروشگاه تیم آماده‌ای نیست.');
      return;
    }
    // R44: `UserController::index` ends in `paginate(20)` and honours no `per_page`, so one response is only the
    // first 20 people. Follow `?page=` while the rows collected are fewer than the server says exist, bounded at
    // five pages, and say so when the list stops short — the person an operator most needs to revoke can be 21.
    // The store the list belongs to is settled server-side (Task 16a): on a platform request that names a store,
    // `?tenant_id=` wins over the panel's `X-Tenant` viewing context, so no client-side workaround is needed here.
    const first: any = await admin.users.list(tenant.id);
    const users: UserRow[] = first.data || first || [];
    // R64: `LengthAwarePaginator::toArray()` emits `total`/`last_page` at the TOP level — there is no `meta` key in
    // this answer, and reading only `meta` made the loop below never run. `meta` stays as a tolerance for a wrapped
    // payload, never as the primary path; the flat keys are what `TaxDashboard.tsx` already reads from Laravel.
    const total = first.total ?? first.meta?.total ?? users.length;
    const lastPage = first.last_page ?? first.meta?.last_page ?? 1;
    // R68: the list is ordered by `latest()` — `created_at desc` with no unique tiebreaker — so people created in one
    // batch share a timestamp and rows straddling the 20-row boundary can come back twice. `id` is both the React
    // key and the identity a removal targets, so a repeat would be one person listed twice and removed once.
    const seen = new Set(users.map((user) => user.id));
    for (let page = 2; users.length < total && page <= Math.min(lastPage, 5); page += 1) {
      const next: any = await admin.users.list(tenant.id, page);
      const more: UserRow[] = next.data || next || [];
      if (!more.length) break;
      for (const user of more) {
        if (seen.has(user.id)) continue;
        seen.add(user.id);
        users.push(user);
      }
    }
    setPeople({ tenant, team, users, total, truncated: users.length < total });
  });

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
        می‌سازد. خارج کردن تیم، رکورد آن را می‌بندد و دامنه را تنها وقتی از فهرست ورود بات برمی‌دارد که تیم خارج‌نشده‌ی
        دیگری از همان فروشگاه باقی نمانده باشد. نشست‌های باز را باطل نمی‌کند؛ برای آن، نفر را خارج کنید.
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
            // R67: a build that just succeeded takes its template off `selectable`, so the stored pick can name an
            // option that no longer exists — the select then renders a blank box while `choice`, the value POSTed and
            // the `!choice` gate, still points at it and «ساخت تیم» stays live. Validate the pick against the shelf
            // rather than trusting it, so the option the box shows and the package_id the button sends are one
            // expression and cannot disagree.
            const sel = picked[tenant.id];
            const choice = sel && selectable.some((template) => template.package_id === sel) ? sel : (selectable[0]?.package_id || '');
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
                      onChange={(e) => setPicked((prev) => ({ ...prev, [tenant.id]: e.target.value }))}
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
                    {/* R69: every people chain shares this one block, not just its own store's — two stores fetching at
                        once would let the slower chain land its list inside the other store's modal. */}
                    {readyTeam(tenant.id) && (
                      <button
                        onClick={() => openPeople(tenant)}
                        disabled={!!busy && busy.startsWith('people:')}
                        className="bg-slate-100 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                      >
                        {busy === `people:${tenant.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />} <KeyRound className="w-3.5 h-3.5" /> دسترسی نفرات
                      </button>
                    )}
                    {own.filter((team) => team.status !== 'offboarded').map((team) => (
                      <button
                        key={`off-${team.id}`}
                        onClick={() => run(`offboard:${team.id}`, async () => {
                          // R50: a row stranded in `provisioning` is un-stranded only through this button, so it stays
                          // offered. R66: offboard() rebuilds the list from `stillNeeded()`, which re-adds this store's
                          // entry for every other non-offboarded row of it — so only the closed row is certain here,
                          // and a second team of the same store keeps its domain admitted.
                          if (!confirm(`تیم «${team.template_name || team.package_id}» از این فروشگاه خارج شود؟ رکورد این تیم بسته می‌شود و دیگر از پنل قابل استفاده نیست؛ دامنه‌ی فروشگاه تنها وقتی از فهرست ورود بات حذف می‌شود که تیمِ خارج‌نشده‌ی دیگری از همین فروشگاه باقی نمانده باشد.`)) return;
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
                      // R72: the arm that completed drops its row, so the list does not go on showing a person the
                      // answer just said is out. A half-state throws instead and the row stays — the retry that
                      // sentence asks for needs the button under it.
                      // R75: the same patch moves `total`, because the cut is real there. Every row in this modal came
                      // from a `where('tenant_id', $this-store)` list, so `revokePerson`'s nulling branch fires
                      // (ProvisionTenantTeam.php:216-218) and the server counts one fewer person for this store.
                      // Left alone, the two numbers would drift apart by one per removal and claim a hidden extra
                      // stranger; the unread tail itself does not shrink, which is what `total - 1` keeps true.
                      const answer = await removalNotice(people.tenant.id, user.id);
                      alert(answer.text);
                      if (answer.cut) setPeople((prev) => (prev ? { ...prev, users: prev.users.filter((u) => u.id !== user.id), total: prev.total - 1 } : prev));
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
              // R74: the cap is a bound, not a promise. `Math.min(lastPage, 5)` stops the chain early and R68's dedupe
              // can leave fewer rows than pages fetched, so «۱۰۰ نفر اول» would state a number this list does not have.
              // The two counts the operator can act on are what was read and what the server says exists.
              // R75: no direction clause here. Users.tsx:20 calls `admin.users.list()` with no page argument, so the
              // «کاربران» page shows the same first 20 rows this modal already had — sending the operator there for the
              // tail is the false-actionable class R45 exists to kill.
              <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg p-2 leading-5">
                {`فهرست کامل نیست: ${people.users.length.toLocaleString('fa-IR')} از ${people.total.toLocaleString('fa-IR')} نفر خوانده شد`}
              </p>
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
      {/* R92: a centred flex item taller than the viewport overflows both ends and there is no scroll container on
          that path, so the head of a long people list sat above the fold where nothing could reach it. The card caps
          itself and scrolls, which is how the other admin dialogs in this app already do it (Roles.tsx:200,
          PaymentAccounts.tsx:199, Branches.tsx:112); the overlay and its centring stay untouched, so short content —
          the pairing dialog — lays out exactly as before. */}
      <div className="bg-white rounded-2xl p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-black text-slate-800">{title}</p>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
