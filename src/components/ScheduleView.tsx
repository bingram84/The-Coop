import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Download, Trash2 } from 'lucide-react';
import {
  todayIso,
  type Coop,
  type MaintenanceCategory,
  type MaintenanceTask,
  type MemberRole,
} from '../types';
import { exportMaintenanceCsv } from '../lib/exportUtils';

export function ScheduleView({
  coops,
  tasks,
  role,
  canExport,
  selectedCoopId,
  onCreateTask,
  onCompleteTask,
  onVerifyTask,
  onDeleteTask,
}: {
  coops: Coop[];
  tasks: MaintenanceTask[];
  role: MemberRole;
  canExport: boolean;
  selectedCoopId: string;
  onCreateTask: (input: {
    coopId: string;
    title: string;
    category: MaintenanceCategory;
    frequencyDays: number;
    withdrawalDays: number;
    nextDueDate: string;
    notes: string;
  }) => Promise<void>;
  onCompleteTask: (task: MaintenanceTask) => Promise<void>;
  onVerifyTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}) {
  const defaultCoop = selectedCoopId !== 'all' ? selectedCoopId : coops[0]?.id || '';
  const [coopId, setCoopId] = useState(defaultCoop);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>('cleaning');
  const [frequencyDays, setFrequencyDays] = useState(7);
  const [withdrawalDays, setWithdrawalDays] = useState(0);
  const [nextDueDate, setNextDueDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'all' | 'due' | 'upcoming'>('all');
  const [saving, setSaving] = useState(false);

  const today = todayIso();
  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);

  const visible = useMemo(() => {
    return tasks
      .filter((t) => {
        if (selectedCoopId !== 'all' && t.coopId !== selectedCoopId) return false;
        if (filter === 'due') return t.nextDueDate <= today;
        if (filter === 'upcoming') return t.nextDueDate > today;
        return true;
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [tasks, selectedCoopId, filter, today]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = coopId || defaultCoop;
    if (!title.trim() || !target) return;
    setSaving(true);
    try {
      await onCreateTask({
        coopId: target,
        title,
        category,
        frequencyDays,
        withdrawalDays,
        nextDueDate,
        notes,
      });
      setTitle('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Maintenance &amp; Health Schedules</h2>
          <p className="text-sm text-[#475569]">Recurring cleaning, water sanitization, biosecurity, and treatment withdrawal reminders.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#ECFDF5] rounded-lg">
            {([
              { id: 'all', label: 'All' },
              { id: 'due', label: 'Due / Overdue' },
              { id: 'upcoming', label: 'Upcoming' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  filter === tab.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => exportMaintenanceCsv(visible, coopNames)}
            disabled={!canExport || visible.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold font-display text-[#0F172A]">Add Recurring Task</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <label className="block space-y-1 text-xs font-medium text-[#0F172A] lg:col-span-2">
            Task Title
            <input
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Scrub waterers & replace bedding"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Coop
            <select
              value={coopId || defaultCoop}
              onChange={(e) => setCoopId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              {coops.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MaintenanceCategory)}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="cleaning">Cleaning</option>
              <option value="water">Water</option>
              <option value="health">Health / Vet</option>
              <option value="biosecurity">Biosecurity</option>
              <option value="feed">Feed Gear</option>
              <option value="repair">Repair</option>
            </select>
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Repeat (days)
            <input
              type="number"
              min={1}
              max={3650}
              value={frequencyDays}
              onChange={(e) => setFrequencyDays(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Next Due
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[#475569]">
            Withdrawal days:
            <input
              type="number"
              min={0}
              max={365}
              value={withdrawalDays}
              onChange={(e) => setWithdrawalDays(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 text-sm font-mono border border-[#E2E8F0] rounded-lg text-[#0F172A]"
            />
          </label>
          <input
            type="text"
            maxLength={400}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Supplies needed or instructions..."
            className="flex-1 min-w-[200px] px-3 py-1.5 text-sm border border-[#E2E8F0] rounded-lg"
          />
          <button
            type="submit"
            disabled={saving || coops.length === 0}
            className="px-4 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Adding...' : 'Add Schedule'}
          </button>
        </div>
      </form>

      {/* Task List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
        {visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#475569]">No maintenance tasks match this filter.</p>
        ) : (
          visible.map((t) => {
            const overdue = t.nextDueDate < today;
            const dueToday = t.nextDueDate === today;
            return (
              <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F8FAFC]">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-[#0F172A]">{t.title}</h4>
                    <span className="text-xs text-[#475569] capitalize">
                      · {t.category} · {coopNames[t.coopId] || 'Coop'}
                    </span>
                    {t.verificationStatus === 'pending' && (
                      <span className="text-xs font-medium text-[#D97706]">· Pending review</span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569] tabular-nums">
                    <span className={overdue ? 'text-[#B91C1C] font-medium' : dueToday ? 'text-[#D97706] font-medium' : ''}>
                      {overdue ? `Overdue (${t.nextDueDate})` : dueToday ? `Due today (${t.nextDueDate})` : `Due ${t.nextDueDate}`}
                    </span>
                    {' · '}Every {t.frequencyDays} days
                    {t.withdrawalDays > 0 ? ` · ${t.withdrawalDays}-day withdrawal` : ''}
                    {t.lastCompletedDate ? ` · Last done ${t.lastCompletedDate} by ${t.lastCompletedBy}` : ''}
                  </p>
                  {t.notes && <p className="text-xs text-[#475569]">{t.notes}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onCompleteTask(t)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#ECFDF5] text-[#006045] hover:bg-[#DCFCE7] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Done
                  </button>
                  {role === 'owner' && t.verificationStatus === 'pending' && (
                    <button
                      type="button"
                      onClick={() => onVerifyTask(t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#006045] text-white rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Verify
                    </button>
                  )}
                  {role === 'owner' && (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
