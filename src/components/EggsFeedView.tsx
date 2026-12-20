import { useMemo, useState } from 'react';
import { Bell, Check, Download, Trash2 } from 'lucide-react';
import {
  feedPct,
  isLowFeed,
  todayIso,
  type Coop,
  type EggLog,
  type FeedLog,
  type MemberRole,
} from '../types';
import { exportEggLogsCsv, exportFeedLogsCsv } from '../lib/exportUtils';
import type { NotificationStatus } from '../lib/notifications';

export function EggsView({
  coops,
  logs,
  role,
  canExport,
  selectedCoopId,
  onLogEggs,
  onVerify,
  onDelete,
}: {
  coops: Coop[];
  logs: EggLog[];
  role: MemberRole;
  canExport: boolean;
  selectedCoopId: string;
  onLogEggs: (input: { coopId: string; count: number; crackedCount: number; date: string; notes: string }) => Promise<void>;
  onVerify: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const defaultCoop = selectedCoopId !== 'all' ? selectedCoopId : coops[0]?.id || '';
  const [coopId, setCoopId] = useState(defaultCoop);
  const [count, setCount] = useState(12);
  const [crackedCount, setCrackedCount] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);
  const visible = (selectedCoopId === 'all' ? logs : logs.filter((l) => l.coopId === selectedCoopId))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const submit = async (overrideCount?: number) => {
    const targetCoop = coopId || coops[0]?.id;
    if (!targetCoop) return;
    setSaving(true);
    try {
      await onLogEggs({
        coopId: targetCoop,
        count: overrideCount ?? count,
        crackedCount: overrideCount ? 0 : crackedCount,
        date,
        notes: overrideCount ? 'Quick tap entry' : notes,
      });
      if (!overrideCount) setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Egg Production</h2>
          <p className="text-sm text-[#475569]">
            {role === 'owner'
              ? 'Entries are saved immediately as verified records.'
              : 'Worker entries save as pending until the farm owner verifies them.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportEggLogsCsv(visible, coopNames)}
          disabled={!canExport || visible.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Logger Form */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold font-display text-[#0F172A]">Log Egg Basket</h3>
          <div className="grid grid-cols-4 sm:flex items-center gap-2 w-full sm:w-auto">
            {[1, 6, 12, 18].map((n) => (
              <button
                key={n}
                type="button"
                disabled={saving || coops.length === 0}
                onClick={() => void submit(n)}
                className="min-h-[44px] min-w-[48px] px-3 py-2 text-sm font-mono font-semibold bg-[#ECFDF5] text-[#006045] hover:bg-[#DCFCE7] active:scale-[0.96] rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap transition-transform"
              >
                +{n}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <label className="block space-y-1 text-xs font-medium text-[#0F172A] lg:col-span-2">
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
            Eggs
            <input
              type="number"
              min={0}
              max={10000}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Cracked
            <input
              type="number"
              min={0}
              max={10000}
              value={crackedCount}
              onChange={(e) => setCrackedCount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <button
            type="submit"
            disabled={saving || coops.length === 0}
            className="w-full py-2 px-4 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Eggs'}
          </button>
        </form>
        <input
          type="text"
          maxLength={300}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note (shell color, double yolks, collection time...)"
          className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
        />
      </div>

      {/* History Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Coop</th>
                <th className="py-2.5 px-4 font-medium text-right">Eggs</th>
                <th className="py-2.5 px-4 font-medium text-right">Cracked</th>
                <th className="py-2.5 px-4 font-medium">Logged By</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                {role === 'owner' && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={role === 'owner' ? 7 : 6} className="py-8 text-center text-[#475569]">
                    No egg logs yet. Tap +12 above to log your first basket.
                  </td>
                </tr>
              ) : (
                visible.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-[#0F172A]">{l.date}</td>
                    <td className="py-2.5 px-4 text-[#0F172A]">{coopNames[l.coopId] || 'Coop'}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-[#0F172A]">{l.count}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#475569]">{l.crackedCount}</td>
                    <td className="py-2.5 px-4 text-xs text-[#475569]">{l.createdByName}</td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className={l.verificationStatus === 'verified' ? 'text-[#007A55] font-medium' : 'text-[#D97706] font-medium'}>
                        {l.verificationStatus === 'verified' ? 'Verified' : 'Pending review'}
                      </span>
                    </td>
                    {role === 'owner' && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {l.verificationStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onVerify(l.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-[#006045] text-white rounded cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Verify
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(l.id)}
                            className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                            aria-label="Delete egg log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function FeedView({
  coops,
  logs,
  role,
  canExport,
  selectedCoopId,
  notifStatus,
  onEnablePush,
  onLogFeed,
  onVerifyFeed,
  onDelete,
}: {
  coops: Coop[];
  logs: FeedLog[];
  role: MemberRole;
  canExport: boolean;
  selectedCoopId: string;
  notifStatus: NotificationStatus;
  onEnablePush: () => void;
  onLogFeed: (coop: Coop, input: { type: 'refill' | 'usage'; amountLbs: number; feedBrand: string; costUsd: number; date: string; notes: string }) => Promise<void>;
  onVerifyFeed: (log: FeedLog) => void;
  onDelete: (id: string) => void;
}) {
  const defaultCoop = selectedCoopId !== 'all' ? selectedCoopId : coops[0]?.id || '';
  const [coopId, setCoopId] = useState(defaultCoop);
  const [type, setType] = useState<'refill' | 'usage'>('refill');
  const [amountLbs, setAmountLbs] = useState(50);
  const [feedBrand, setFeedBrand] = useState('');
  const [costUsd, setCostUsd] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);
  const visible = (selectedCoopId === 'all' ? logs : logs.filter((l) => l.coopId === selectedCoopId))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = coops.find((c) => c.id === (coopId || defaultCoop));
    if (!target || amountLbs <= 0) return;
    setSaving(true);
    setSaveError('');
    try {
      await onLogFeed(target, { type, amountLbs, feedBrand, costUsd, date, notes });
      setNotes('');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save this feed entry on this device.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Feed Inventory &amp; Alerts</h2>
          <p className="text-sm text-[#475569]">Track refills and daily burn per coop. Browser alerts work while the app is open.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEnablePush}
            disabled={notifStatus === 'unsupported'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            {notifStatus === 'granted' ? 'Browser Alerts Enabled' : notifStatus === 'denied' ? 'Alerts Blocked in Browser' : 'Enable Browser Alerts'}
          </button>
          <button
            type="button"
            onClick={() => exportFeedLogsCsv(visible, coopNames)}
            disabled={!canExport || visible.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Silo Levels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {coops.map((c) => {
          const pct = feedPct(c);
          const low = isLowFeed(c);
          return (
            <div key={c.id} className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#0F172A] truncate">{c.name}</span>
                <span className={`font-mono text-xs tabular-nums font-medium ${low ? 'text-[#D97706]' : 'text-[#007A55]'}`}>
                  {pct}% {low ? '(Low)' : ''}
                </span>
              </div>
              <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${low ? 'bg-[#D97706]' : 'bg-[#006045]'}`} style={{ width: `${pct}%` }} />
              </div>
              <p className="text-xs text-[#475569] tabular-nums">
                {c.feedStockLbs} / {c.feedCapacityLbs} lbs · Alert below {c.lowFeedThresholdPct}%
              </p>
            </div>
          );
        })}
      </div>

      {/* Entry Form */}
      <form onSubmit={submit} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        {saveError && <p role="alert" className="text-sm text-[#B91C1C]">{saveError}</p>}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold font-display text-[#0F172A]">Record Feed Change</h3>
          <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg">
            {(['refill', 'usage'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  type === t ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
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
            Amount (lbs)
            <input
              type="number"
              min={0.1}
              step="0.1"
              value={amountLbs}
              onChange={(e) => setAmountLbs(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Brand / Ration
            <input
              type="text"
              maxLength={80}
              value={feedBrand}
              onChange={(e) => setFeedBrand(e.target.value)}
              placeholder="Layer 16%"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Cost ($)
            <input
              type="number"
              min={0}
              step="0.01"
              value={costUsd}
              onChange={(e) => setCostUsd(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note..."
            className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
          />
          <button
            type="submit"
            disabled={saving || coops.length === 0}
            className="px-5 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Saving...' : `Log ${type === 'refill' ? 'Refill' : 'Usage'}`}
          </button>
        </div>
      </form>

      {/* Feed Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Coop</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                <th className="py-2.5 px-4 font-medium">Brand</th>
                <th className="py-2.5 px-4 font-medium text-right">Cost</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                {role === 'owner' && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={role === 'owner' ? 8 : 7} className="py-8 text-center text-[#475569]">
                    No feed logs recorded yet.
                  </td>
                </tr>
              ) : (
                visible.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums">{l.date}</td>
                    <td className="py-2.5 px-4">{coopNames[l.coopId] || 'Coop'}</td>
                    <td className={`py-2.5 px-4 capitalize text-xs font-medium ${l.type === 'refill' ? 'text-[#007A55]' : 'text-[#475569]'}`}>
                      {l.type}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                      {l.type === 'refill' ? '+' : '-'}{l.amountLbs} lbs
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#475569]">{l.feedBrand || '—'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[#475569]">
                      {l.costUsd > 0 ? `$${l.costUsd.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className={l.verificationStatus === 'verified' ? 'text-[#007A55] font-medium' : 'text-[#D97706] font-medium'}>
                        {l.verificationStatus === 'verified' ? 'Verified' : 'Pending'}
                      </span>
                    </td>
                    {role === 'owner' && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {l.verificationStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onVerifyFeed(l)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-[#006045] text-white rounded cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Verify
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(l.id)}
                            className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                            aria-label="Delete feed log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
