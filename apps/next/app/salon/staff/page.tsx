'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Plus, Search, UserCheck, Users } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminBranchesResponse, AdminStaffResponse } from '@/lib/engine/types';
import { cn, todayIso } from '@/lib/utils';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoading,
  Segmented,
  Sheet,
  StatCard,
  Switch,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

type StaffRow = AdminStaffResponse['staff'][number] & {
  attendance?: { date: string; status: string }[];
};
type BranchRow = AdminBranchesResponse['branches'][number];
type StatusFilter = 'all' | 'active' | 'inactive';
type AttendanceStatus = 'present' | 'half_day' | 'leave' | 'absent';

const ATTENDANCE_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'half_day', label: 'Half day' },
  { value: 'leave', label: 'Leave' },
  { value: 'absent', label: 'Absent' },
];

const ROLE_OPTIONS = [
  { value: 'salon_staff', label: 'Stylist' },
  { value: 'receptionist', label: 'Front desk' },
  { value: 'branch_manager', label: 'Branch manager' },
  { value: 'salon_owner', label: 'Salon owner' },
];

const fieldSelectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-50';

function attendanceOn(member: StaffRow, date: string): string | null {
  return member.attendance?.find((entry) => entry.date === date)?.status ?? null;
}

function attendanceLabel(value: string | null): string {
  return ATTENDANCE_OPTIONS.find((option) => option.value === value)?.label ?? 'Not marked';
}

export default function SalonStaffPage() {
  const today = todayIso();
  const staff = useApi<AdminStaffResponse>(['admin.staff'], () => adminApi.staff());
  const branches = useApi<AdminBranchesResponse>(['admin.branches'], () => adminApi.branches());
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const rows = useMemo(() => staff.data?.staff ?? [], [staff.data]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((member) => {
      if (status !== 'all' && member.status !== status) return false;
      if (!q) return true;
      return [member.name, member.phone, member.designation, member.branchName ?? ''].some((value) =>
        value.toLowerCase().includes(q),
      );
    });
  }, [rows, query, status]);

  const activeCount = rows.filter((member) => member.status === 'active').length;
  const presentToday = rows.filter((member) => ['present', 'half_day'].includes(attendanceOn(member, today) ?? '')).length;
  const awayToday = rows.filter((member) => ['leave', 'absent'].includes(attendanceOn(member, today) ?? '')).length;

  const markAttendance = async (member: StaffRow, next: AttendanceStatus) => {
    setBusyId(member.id);
    setMessage(null);
    try {
      await adminApi.markAttendance(member.id, { date: today, status: next });
      setMessage({ tone: 'success', text: `${member.name} marked ${attendanceLabel(next).toLowerCase()} for today.` });
      await staff.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  };

  if (staff.loading && !staff.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Team"
        title="Staff"
        subtitle="Everyone on the floor, with role, branch and today’s attendance."
        actions={
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add staff
          </Button>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}
      {staff.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {staff.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void staff.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Team size" value={String(rows.length)} sub={`${activeCount} active`} icon={<Users className="h-4 w-4" />} />
        <StatCard
          label="In today"
          value={String(presentToday)}
          sub="Present or half day"
          icon={<UserCheck className="h-4 w-4" />}
          tone="sage"
        />
        <StatCard
          label="Away today"
          value={String(awayToday)}
          sub="Leave or absent"
          icon={<CalendarCheck className="h-4 w-4" />}
          tone="amber"
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented<StatusFilter>
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, role or phone"
            className="pl-9"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={rows.length === 0 ? 'No staff yet' : 'No team member matches'}
          message={
            rows.length === 0
              ? 'Add the stylists and front desk team so you can assign visits and track attendance.'
              : 'Try a different search or filter.'
          }
          action={
            rows.length === 0 ? (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add staff
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          {filtered.map((member, index) => {
            const current = attendanceOn(member, today);
            return (
              <div
                key={member.id}
                className={cn(
                  'flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5',
                  index > 0 && 'border-t border-border',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={member.name} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground">{member.name}</p>
                      <Badge tone={member.status === 'active' ? 'sage' : 'neutral'}>
                        {member.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                      {current ? <Badge tone="outline">Today: {attendanceLabel(current)}</Badge> : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {member.designation}
                      {member.branchName ? ` · ${member.branchName}` : ''}
                      {member.phone ? ` · ${member.phone}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <label className="sr-only" htmlFor={`attendance-${member.id}`}>
                    Attendance for {member.name}
                  </label>
                  <select
                    id={`attendance-${member.id}`}
                    value={current ?? ''}
                    disabled={busyId === member.id}
                    onChange={(e) => {
                      if (e.target.value) void markAttendance(member, e.target.value as AttendanceStatus);
                    }}
                    className="h-9 w-36 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-50"
                  >
                    <option value="">Mark attendance</option>
                    {ATTENDANCE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Button variant="outline" size="sm" onClick={() => setEditing(member)}>
                    Edit
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <AddStaffSheet
        open={addOpen}
        branches={branches.data?.branches ?? []}
        onClose={() => setAddOpen(false)}
        onCreated={async (text) => {
          setMessage({ tone: 'success', text });
          await staff.reload();
        }}
      />

      <EditStaffSheet
        member={editing}
        branches={branches.data?.branches ?? []}
        onClose={() => setEditing(null)}
        onSaved={async (text) => {
          setMessage({ tone: 'success', text });
          await staff.reload();
        }}
      />
    </div>
  );
}

function AddStaffSheet({
  open,
  branches,
  onClose,
  onCreated,
}: {
  open: boolean;
  branches: BranchRow[];
  onClose: () => void;
  onCreated: (message: string) => Promise<void> | void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('salon_staff');
  const [designation, setDesignation] = useState('');
  const [branchId, setBranchId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setRole('salon_staff');
    setDesignation('');
    setError(null);
    setBusy(false);
    setBranchId(branches.find((branch) => branch.status === 'active')?.id ?? branches[0]?.id ?? '');
  }, [open, branches]);

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Enter the staff member’s name.');
      return;
    }
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setError('Enter a 10 digit mobile number.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.createStaff({
        name: name.trim(),
        phone: digits,
        role,
        designation: designation.trim() || 'Stylist',
        branchId: branchId || undefined,
      });
      await onCreated(`${name.trim()} was added to the team.`);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add staff"
      description="Add a stylist, front desk or manager to the team. They can be assigned to visits straight away."
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            <Plus className="h-4 w-4" /> Add to team
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Full name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Meera Nair" />
        </Field>
        <Field label="Mobile number" hint="Used to match an existing account or create a new one.">
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            inputMode="numeric"
            placeholder="10 digit number"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value)} className={fieldSelectClass}>
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Designation">
            <Input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Senior Stylist" />
          </Field>
        </div>
        {branches.length > 0 ? (
          <Field label="Branch">
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={fieldSelectClass}>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>
    </Sheet>
  );
}

function EditStaffSheet({
  member,
  branches,
  onClose,
  onSaved,
}: {
  member: StaffRow | null;
  branches: BranchRow[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}) {
  const [designation, setDesignation] = useState('');
  const [branchId, setBranchId] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!member) return;
    setDesignation(member.designation);
    setBranchId(member.branchId);
    setActive(member.status === 'active');
    setError(null);
    setBusy(false);
  }, [member]);

  if (!member) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminApi.updateStaff(member.id, {
        designation: designation.trim() || member.designation,
        branchId: branchId || member.branchId,
        status: active ? 'active' : 'inactive',
      });
      await onSaved(`${member.name} was updated.`);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={member !== null}
      onClose={onClose}
      title={member.name}
      description={`${member.phone || 'No phone'}${member.email ? ` · ${member.email}` : ''}`}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Designation">
          <Input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Senior Stylist" />
        </Field>
        {branches.length > 0 ? (
          <Field label="Branch">
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={fieldSelectClass}>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">Active on the floor</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Inactive members stay in visit history but are not assigned new bookings.
            </p>
          </div>
          <Switch checked={active} onChange={setActive} label="Active on the floor" />
        </div>
      </div>
    </Sheet>
  );
}
