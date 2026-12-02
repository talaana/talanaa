import React, { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import { Shield, Plus, Copy, Trash2, Edit2, Users } from 'lucide-react';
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
  Textarea,
} from '../../components/ui';

interface Permission {
  id: number;
  name: string;
  slug: string;
  group: string;
}

interface Role {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  is_system: boolean;
  tenant_id: number | null;
  branch_id: number | null;
  permissions: Permission[];
  users_count: number;
}

type PermissionGroups = Record<string, Permission[]>;

const groupLabels: Record<string, string> = {
  admin: 'پنل ادمین',
  products: 'محصولات',
  orders: 'سفارشات',
  finance: 'مالی',
  operations: 'عملیات',
  system: 'سیستم',
};

const keepOpen = () => {};

export default function AdminRoles({ isSuperadmin = false, can }: { isSuperadmin?: boolean; can?: (slug: string) => boolean }) {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<PermissionGroups>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [cloningRole, setCloningRole] = useState<Role | null>(null);
  const [assignRole, setAssignRole] = useState<{ role: Role; userId: number } | null>(null);
  const [deleteRole, setDeleteRole] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rolesData, permsData] = await Promise.all([
        admin.roles.list(),
        admin.roles.permissions(),
      ]);
      setRoles(rolesData || []);
      setPermissions(permsData || {});
    } catch (err) {
      setError(toUserError(err, 'خطا در دریافت رول‌ها و دسترسی‌ها'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const closeCreate = useCallback(() => setShowCreate(false), []);
  const closeEdit = useCallback(() => setEditingRole(null), []);
  const closeClone = useCallback(() => setCloningRole(null), []);
  const closeAssign = useCallback(() => setAssignRole(null), []);
  const cancelDelete = useCallback(() => setDeleteRole(null), []);

  const confirmDelete = async () => {
    if (!deleteRole) return;
    setDeleting(true);
    setActionError('');
    try {
      await admin.roles.remove(deleteRole.id);
      setDeleteRole(null);
      await load();
    } catch (err) {
      setActionError(toUserError(err, 'خطا در حذف رول'));
      setDeleteRole(null);
    } finally {
      setDeleting(false);
    }
  };

  const systemRoles = roles.filter((role) => role.tenant_id === null);
  const customRoles = roles.filter((role) => role.tenant_id !== null);

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong lg:text-2xl">رول‌ها و دسترسی‌ها</h2>
          <p className="mt-1 text-sm text-text-muted">مدیریت رول‌های سیستمی و شخصی‌سازی شده</p>
        </div>
        <Button size="lg" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" aria-hidden="true" /> رول جدید</Button>
      </div>

      {notice && <Card className="border-success-line bg-success-soft p-3" role="status"><p className="text-sm font-bold text-success-ink">{notice}</p></Card>}
      {actionError && <ErrorState title="خطا در حذف رول" message={actionError} />}

      {loading ? (
        <LoadingState label="در حال بارگذاری رول‌ها و دسترسی‌ها…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <section className="space-y-3" aria-labelledby="system-roles-title">
            <h3 id="system-roles-title" className="text-lg font-bold text-text-strong">رول‌های سیستمی</h3>
            {systemRoles.length === 0 ? (
              <EmptyState icon={<Shield className="h-6 w-6" aria-hidden="true" />} title="رول سیستمی‌ای یافت نشد" description="رول‌های پیش‌فرض دسترسی در این فهرست نمایش داده می‌شوند." />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {systemRoles.map((role) => (
                  <RoleCard key={role.id} role={role} onClone={() => setCloningRole(role)} onAssign={(userId) => setAssignRole({ role, userId })} />
                ))}
              </div>
            )}
          </section>

          {customRoles.length > 0 && (
            <section className="space-y-3" aria-labelledby="custom-roles-title">
              <h3 id="custom-roles-title" className="text-lg font-bold text-text-strong">رول‌های شخصی‌سازی شده</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {customRoles.map((role) => (
                  <RoleCard
                    key={role.id}
                    role={role}
                    onEdit={() => setEditingRole(role)}
                    onClone={() => setCloningRole(role)}
                    onDelete={() => { setActionError(''); setDeleteRole(role); }}
                    onAssign={(userId) => setAssignRole({ role, userId })}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {showCreate && <RoleFormModal onClose={closeCreate} onCreated={() => { setShowCreate(false); load(); }} permissions={permissions} />}
      {editingRole && <RoleFormModal role={editingRole} onClose={closeEdit} onSaved={() => { setEditingRole(null); load(); }} permissions={permissions} />}
      {cloningRole && <CloneModal role={cloningRole} onClose={closeClone} onCloned={() => { setCloningRole(null); load(); }} />}
      {assignRole && <AssignModal role={assignRole.role} userId={assignRole.userId} onClose={closeAssign} onAssigned={() => { setAssignRole(null); setNotice(`رول «${assignRole.role.name}» تخصیص داده شد.`); }} />}

      <ConfirmDialog
        open={deleteRole !== null}
        title="حذف رول"
        message={`آیا از حذف رول «${deleteRole?.name || ''}» مطمئنید؟`}
        confirmLabel="حذف رول"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
        loading={deleting}
      />
    </div>
  );
}

interface RoleCardProps {
  role: Role;
  onEdit?: () => void;
  onClone?: () => void;
  onDelete?: () => void;
  onAssign: (userId: number) => void;
}

const RoleCard: React.FC<RoleCardProps> = ({ role, onEdit, onClone, onDelete, onAssign }) => {
  const isSystem = role.tenant_id === null;

  return (
    <Card as="article" elevation="raised" className={`flex h-full flex-col gap-4 ${isSystem ? '' : 'border-accent-soft'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-control ${isSystem ? 'bg-surface-sunken text-text-muted' : 'bg-accent-softer text-accent-ink'}`}>
            <Shield className="h-5 w-5" aria-hidden="true" />
          </span>
          <h4 className="min-w-0 truncate text-base font-bold text-text-strong">{role.name}</h4>
        </div>
        {isSystem && <Badge size="sm">سیستمی</Badge>}
      </div>

      {role.description && <p className="text-sm leading-relaxed text-text-muted">{role.description}</p>}

      <div className="flex flex-wrap items-center gap-2 text-2xs text-text-muted">
        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" /> {toPersianDigits(role.users_count)} کاربر</span>
        <span aria-hidden="true">•</span>
        <span>{toPersianDigits(role.permissions.length)} دسترسی</span>
      </div>

      <div className="flex flex-wrap gap-1">
        {role.permissions.slice(0, 3).map((permission) => <Badge key={permission.id} size="sm">{permission.name}</Badge>)}
        {role.permissions.length > 3 && <Badge size="sm">+{toPersianDigits(role.permissions.length - 3)}</Badge>}
      </div>

      <div className="mt-auto flex flex-wrap gap-2">
        {!isSystem && onEdit && <Button variant="secondary" size="sm" className="min-h-11 sm:min-h-8" onClick={onEdit}><Edit2 className="h-3.5 w-3.5" aria-hidden="true" /> ویرایش</Button>}
        {onClone && <Button variant="secondary" size="sm" className="min-h-11 sm:min-h-8" onClick={onClone}><Copy className="h-3.5 w-3.5" aria-hidden="true" /> کپی</Button>}
        {!isSystem && onDelete && <Button variant="ghost" size="sm" className="h-11 w-11 text-danger hover:bg-danger-soft hover:text-danger-ink sm:h-8 sm:w-8" aria-label={`حذف رول ${role.name}`} onClick={onDelete}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>}
      </div>
    </Card>
  );
};

function PermissionsPicker({ permissions, selected, onToggle }: { permissions: PermissionGroups; selected: number[]; onToggle: (id: number) => void }) {
  const groups = Object.entries(permissions);
  return (
    <fieldset className="rounded-card border border-line bg-surface-subtle p-3">
      <legend className="px-1 text-sm font-bold text-text">دسترسی‌ها ({toPersianDigits(selected.length)} انتخاب شده)</legend>
      {groups.length === 0 ? (
        <p className="py-3 text-sm text-text-muted">دسترسی‌ای برای انتخاب وجود ندارد.</p>
      ) : (
        <div className="max-h-60 space-y-4 overflow-y-auto pe-1">
          {groups.map(([group, groupPermissions]) => (
            <div key={group} className="space-y-2">
              <h4 className="text-2xs font-bold text-text-muted">{groupLabels[group] || group}</h4>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {groupPermissions.map((permission) => (
                  <Checkbox key={permission.id} label={permission.name} checked={selected.includes(permission.id)} onChange={() => onToggle(permission.id)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function RoleFormModal({ role, onClose, onCreated, onSaved, permissions }: {
  role?: Role;
  onClose: () => void;
  onCreated?: () => void;
  onSaved?: () => void;
  permissions: PermissionGroups;
}) {
  const [name, setName] = useState(role?.name || '');
  const [slug, setSlug] = useState(role?.slug || '');
  const [description, setDescription] = useState(role?.description || '');
  const [selectedPerms, setSelectedPerms] = useState<number[]>(role?.permissions.map((permission) => permission.id) || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const togglePerm = (id: number) => {
    setSelectedPerms((current) => current.includes(id) ? current.filter((permissionId) => permissionId !== id) : [...current, id]);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || (!role && !slug.trim())) {
      setError('نام و شناسه رول را وارد کنید.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (role) {
        await admin.roles.update(role.id, { name, description, permissions: selectedPerms });
        onSaved?.();
      } else {
        await admin.roles.create({ name, slug, description, permissions: selectedPerms });
        onCreated?.();
      }
    } catch (err) {
      setError(toUserError(err, 'خطا در ذخیره رول'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={loading ? keepOpen : onClose}
      dismissable={!loading}
      title={role ? `ویرایش رول: ${role.name}` : 'رول جدید'}
      description="نام و دسترسی‌های این رول را مشخص کنید."
      size="lg"
      presentation="sheet"
      footer={(
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button type="submit" form="role-form" size="lg" loading={loading}>{role ? 'ذخیره تغییرات' : 'ساخت رول'}</Button>
        </>
      )}
    >
      <form id="role-form" onSubmit={handleSubmit} className="space-y-4">
        <Input label="نام رول" required value={name} onChange={(event) => setName(event.target.value)} data-autofocus />
        {!role && <Input label="شناسه (slug)" required value={slug} onChange={(event) => setSlug(event.target.value)} dir="ltr" className="text-start font-mono" placeholder="manager_sales" />}
        <Textarea label="توضیحات" value={description} onChange={(event) => setDescription(event.target.value)} rows={2} />
        <PermissionsPicker permissions={permissions} selected={selectedPerms} onToggle={togglePerm} />
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{error}</p>}
      </form>
    </Dialog>
  );
}

function CloneModal({ role, onClose, onCloned }: { role: Role; onClose: () => void; onCloned: () => void }) {
  const [name, setName] = useState(role.name + ' (کپی)');
  const [slug, setSlug] = useState(role.slug + '_copy_' + Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !slug.trim()) {
      setError('نام و شناسه رول را وارد کنید.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await admin.roles.clone(role.id, { name, slug });
      onCloned();
    } catch (err) {
      setError(toUserError(err, 'خطا در کپی رول'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={loading ? keepOpen : onClose}
      dismissable={!loading}
      title={`کپی رول: ${role.name}`}
      description="یک رول جدید با همان دسترسی‌ها ساخته می‌شود."
      footer={(
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button type="submit" form="clone-role-form" size="lg" loading={loading}>کپی رول</Button>
        </>
      )}
    >
      <form id="clone-role-form" onSubmit={handleSubmit} className="space-y-4">
        <Card padding="sm" className="bg-accent-softer">
          <p className="flex items-center gap-2 text-sm font-bold text-text-strong"><Copy className="h-4 w-4 text-accent-ink" aria-hidden="true" /> {role.name}</p>
          <p className="mt-1 text-2xs text-text-muted">{toPersianDigits(role.permissions.length)} دسترسی کپی خواهد شد</p>
        </Card>
        <Input label="نام رول جدید" required value={name} onChange={(event) => setName(event.target.value)} data-autofocus />
        <Input label="شناسه (slug)" required value={slug} onChange={(event) => setSlug(event.target.value)} dir="ltr" className="text-start font-mono" />
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{error}</p>}
      </form>
    </Dialog>
  );
}

function AssignModal({ role, userId, onClose, onAssigned }: { role: Role; userId: number; onClose: () => void; onAssigned: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAssign = async () => {
    setLoading(true);
    setError('');
    try {
      await admin.roles.assignToUser(userId, { role_id: role.id });
      onAssigned();
    } catch (err) {
      setError(toUserError(err, 'خطا در تخصیص رول'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={loading ? keepOpen : onClose}
      dismissable={!loading}
      title="تخصیص رول"
      description="این رول به کاربر انتخاب‌شده تخصیص داده می‌شود."
      footer={(
        <>
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>انصراف</Button>
          <Button size="lg" loading={loading} onClick={handleAssign}>تخصیص رول</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <Card padding="sm" className="bg-accent-softer">
          <p className="flex items-center gap-2 text-sm font-bold text-text-strong"><Shield className="h-4 w-4 text-accent-ink" aria-hidden="true" /> {role.name}</p>
          <p className="mt-1 text-2xs text-text-muted">{toPersianDigits(role.permissions.length)} دسترسی</p>
        </Card>
        <p className="text-sm leading-relaxed text-text">آیا از تخصیص این رول به کاربر مطمئنید؟</p>
        {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{error}</p>}
      </div>
    </Dialog>
  );
}
