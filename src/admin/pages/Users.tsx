import React, { useCallback, useEffect, useState } from 'react';
import { admin } from '../api';
import { toPersianDigits } from '../../utils';
import { toUserError } from '../../lib/errors';
import { Save } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
} from '../../components/ui';

export default function AdminUsers({ can, isSuperadmin }: { can: (s: string) => boolean; isSuperadmin: boolean }) {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [editUser, setEditUser] = useState<any>(null);
  const [filterTenant, setFilterTenant] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [metadataError, setMetadataError] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await admin.users.list(filterTenant ? +filterTenant : undefined);
      setUsers(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      setError(toUserError(err));
    } finally {
      setLoading(false);
    }
  }, [filterTenant]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  useEffect(() => {
    if (can('admin.roles')) {
      admin.roles.list()
        .then(data => setRoles(Array.isArray(data) ? data : data.data || []))
        .catch(err => setMetadataError(toUserError(err)));
    }
    if (isSuperadmin) {
      admin.tenants.list()
        .then(data => setTenants(Array.isArray(data) ? data : data.data || []))
        .catch(err => setMetadataError(toUserError(err)));
    }
  }, []);

  const handleSave = async (user: any) => {
    setSaving(true);
    setSaveError('');
    try {
      await admin.users.update(user.id, {
        roles: user._roles || [],
        tenant_id: user._tenant_id,
        name: user.name,
      });
      setEditUser(null);
      await loadUsers();
    } catch (err) {
      setSaveError(toUserError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-text-strong">مدیریت کاربران</h2>
          <p className="mt-1 text-sm text-text-muted">مشاهده کاربران و مدیریت دسترسی و فروشگاه آن‌ها</p>
        </div>
        {isSuperadmin && (
          <Select
            label="فروشگاه"
            value={filterTenant}
            onChange={event => setFilterTenant(event.target.value)}
            wrapperClassName="w-full sm:w-56"
          >
            <option value="">همه فروشگاه‌ها</option>
            {tenants.map((tenant: any) => (
              <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
            ))}
          </Select>
        )}
      </div>

      {metadataError && (
        <p role="alert" className="rounded-card border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-ink">
          {metadataError}
        </p>
      )}

      {loading ? (
        <LoadingState label="در حال بارگذاری کاربران…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadUsers} />
      ) : users.length === 0 ? (
        <Card>
          <EmptyState
            title="کاربری پیدا نشد"
            description="برای فروشگاه انتخاب‌شده کاربری ثبت نشده است."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {users.map((user: any) => (
            <Card key={user.id} padding="none">
              {editUser?.id === user.id ? (
                <form
                  onSubmit={event => { event.preventDefault(); handleSave(editUser); }}
                  className="space-y-4 p-4"
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <Input
                      label="نام کاربر"
                      value={editUser.name}
                      onChange={event => setEditUser((current: any) => ({ ...current, name: event.target.value }))}
                      required
                    />
                    {isSuperadmin && (
                      <Select
                        label="فروشگاه"
                        value={editUser._tenant_id || ''}
                        onChange={event => setEditUser((current: any) => ({
                          ...current,
                          _tenant_id: event.target.value ? Number(event.target.value) : null,
                        }))}
                      >
                        <option value="">بدون فروشگاه</option>
                        {tenants.map((tenant: any) => (
                          <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
                        ))}
                      </Select>
                    )}
                  </div>

                  <fieldset>
                    <legend className="mb-2 text-2xs font-bold text-text">نقش‌ها</legend>
                    <div className="flex flex-wrap gap-2">
                      {roles.map((role: any) => {
                        const selected = (editUser._roles || []).includes(role.id);
                        return (
                          <Button
                            key={role.id}
                            type="button"
                            variant={selected ? 'soft' : 'secondary'}
                            size="sm"
                            aria-pressed={selected}
                            onClick={() => setEditUser((current: any) => ({
                              ...current,
                              _roles: selected
                                ? (current._roles || []).filter((id: number) => id !== role.id)
                                : [...(current._roles || []), role.id],
                            }))}
                          >
                            {role.name}
                          </Button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {saveError && (
                    <p role="alert" className="rounded-control border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-ink">
                      {saveError}
                    </p>
                  )}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-4">
                    <Button type="button" variant="secondary" onClick={() => { setEditUser(null); setSaveError(''); }}>
                      لغو
                    </Button>
                    <Button type="submit" variant="success" loading={saving}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      ذخیره تغییرات
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <Button
                    variant="ghost"
                    aria-label={`ویرایش کاربر ${user.name || user.phone}`}
                    onClick={() => {
                      setSaveError('');
                      setEditUser({
                        ...user,
                        _roles: user.roles?.map((role: any) => role.id) || [],
                        _tenant_id: user.tenant_id,
                      });
                    }}
                    className="h-auto min-h-11 w-full justify-start px-0 text-start lg:w-auto lg:px-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-text-strong">
                        {toPersianDigits(user.name || '—')}
                      </span>
                      <span className="mt-0.5 block text-2xs text-text-muted" dir="ltr">{user.phone}</span>
                    </span>
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    {user.tenant && <Badge tone="info" size="sm">{user.tenant.name}</Badge>}
                    {user.roles?.map((role: any) => (
                      <Badge key={role.id} tone="accent" size="sm">{role.name}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
