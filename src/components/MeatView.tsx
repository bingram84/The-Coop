import { useMemo, useState } from 'react';
import { Calendar, Check, Download, Trash2 } from 'lucide-react';
import {
  daysUntilIso,
  formatSlaughterCountdown,
  todayIso,
  type Bird,
  type Coop,
  type MeatLog,
  type MemberRole,
} from '../types';
import { exportMeatLogsCsv } from '../lib/exportUtils';

export function MeatView({
  coops,
  birds,
  logs,
  role,
  canExport,
  selectedCoopId,
  onLogMeat,
  onUpdateSlaughterDate,
  onVerify,
  onDelete,
}: {
  coops: Coop[];
  birds: Bird[];
  logs: MeatLog[];
  role: MemberRole;
  canExport: boolean;
  selectedCoopId: string;
  onLogMeat: (input: {
    coopId: string;
    birdId: string;
    birdName: string;
    entryType: 'harvest' | 'weight_check';
    quantity: number;
    liveWeightLbs: number;
    dressedWeightLbs: number;
    withdrawalCleared: boolean;
    date: string;
    notes: string;
  }) => Promise<void>;
  onUpdateSlaughterDate: (birdId: string, slaughterDate: string) => Promise<void>;
  onVerify: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const defaultCoop =
    selectedCoopId !== 'all'
      ? selectedCoopId
      : coops.find((c) => c.purpose === 'meat')?.id || coops[0]?.id || '';

  const [coopId, setCoopId] = useState(defaultCoop);
  const [entryType, setEntryType] = useState<'harvest' | 'weight_check'>('harvest');
  const [birdId, setBirdId] = useState('');
  const [birdName, setBirdName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [liveWeightLbs, setLiveWeightLbs] = useState(7.5);
  const [dressedWeightLbs, setDressedWeightLbs] = useState(5.4);
  const [withdrawalCleared, setWithdrawalCleared] = useState(true);
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingDateBirdId, setSavingDateBirdId] = useState<string | null>(null);

  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);
  const meatCoopIds = useMemo(
    () => new Set(coops.filter((c) => c.purpose === 'meat').map((c) => c.id)),
    [coops]
  );

  const broilerBirds = useMemo(() => {
    return birds
      .filter((b) => {
        if (b.verificationStatus !== 'verified' || b.status === 'harvested' || b.status === 'sold' || b.status === 'deceased') return false;
        const isBroiler = b.purpose === 'meat' || meatCoopIds.has(b.coopId);
        if (!isBroiler) return false;
        if (selectedCoopId !== 'all' && b.coopId !== selectedCoopId) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.slaughterDate && b.slaughterDate) return a.slaughterDate.localeCompare(b.slaughterDate);
        if (a.slaughterDate) return -1;
        if (b.slaughterDate) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [birds, meatCoopIds, selectedCoopId]);

  const visible = (selectedCoopId === 'all' ? logs : logs.filter((l) => l.coopId === selectedCoopId))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const harvestLogs = visible.filter((l) => l.entryType === 'harvest' && l.verificationStatus === 'verified');
  const totalBirdsProcessed = harvestLogs.reduce((s, l) => s + l.quantity, 0);
  const totalLive = harvestLogs.reduce((s, l) => s + l.liveWeightLbs, 0);
  const totalDressed = harvestLogs.reduce((s, l) => s + l.dressedWeightLbs, 0);
  const avgYieldPct = totalLive > 0 ? Math.round((totalDressed / totalLive) * 100) : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCoop = coopId || defaultCoop;
    if (!targetCoop) return;
    const matchedBird = birds.find((b) => b.id === birdId);
    setSaving(true);
    try {
      await onLogMeat({
        coopId: targetCoop,
        birdId: matchedBird?.id || '',
        birdName: matchedBird?.name || birdName.trim() || (entryType === 'harvest' ? 'Broiler Batch' : 'Weight Check'),
        entryType,
        quantity,
        liveWeightLbs,
        dressedWeightLbs: entryType === 'harvest' ? dressedWeightLbs : 0,
        withdrawalCleared,
        date,
        notes,
      });
      setBirdName('');
      setBirdId('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Meat Production</h2>
          <p className="text-sm text-[#475569]">Track broiler weigh-ins, harvest batches, dressed yield %, and withdrawal clearance.</p>
        </div>
        <button
          type="button"
          onClick={() => exportMeatLogsCsv(visible, coopNames)}
          disabled={!canExport || visible.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Meat Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#475569]">Birds Harvested</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">{totalBirdsProcessed}</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#475569]">Live Weight Total</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {totalLive.toFixed(1)} <span className="text-sm font-normal text-[#475569]">lbs</span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#475569]">Dressed Yield Total</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {totalDressed.toFixed(1)} <span className="text-sm font-normal text-[#475569]">lbs</span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#475569]">Average Dressing %</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#006045] mt-1">{avgYieldPct}%</p>
        </div>
      </div>

      {/* Broiler House Slaughter Schedule */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#006045]" />
            <div>
              <h3 className="text-sm font-semibold font-display text-[#0F172A]">Broiler House Slaughter Schedule</h3>
              <p className="text-xs text-[#475569]">Target processing dates for active meat-purpose birds and broiler pens.</p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#475569]">
            {broilerBirds.length} bird{broilerBirds.length === 1 ? '' : 's'}
          </span>
        </div>

        {broilerBirds.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[#475569] text-center">
            No active broiler or meat birds found. Add birds with purpose &quot;Meat&quot; or assign them to a meat coop to schedule slaughter dates.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {broilerBirds.map((b) => {
              const days = daysUntilIso(b.slaughterDate);
              const countdown = formatSlaughterCountdown(b.slaughterDate);
              const countdownClass =
                days === null
                  ? 'text-[#475569]'
                  : days < 0
                    ? 'text-[#B91C1C] font-medium'
                    : days <= 7
                      ? 'text-[#D97706] font-medium'
                      : 'text-[#007A55] font-medium';
              return (
                <div
                  key={b.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {b.name}
                      {b.tagId && <span className="ml-2 font-mono text-xs font-normal text-[#475569]">{b.tagId}</span>}
                    </p>
                    <p className="text-xs text-[#475569] tabular-nums">
                      {coopNames[b.coopId] || 'Coop'} · {b.breed} · {b.weightLbs} lb
                      {b.hatchDate ? ` · Hatched ${b.hatchDate}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {countdown && (
                      <span className={`text-xs font-mono tabular-nums ${countdownClass}`}>{countdown}</span>
                    )}
                    <label className="sr-only" htmlFor={`slaughter-${b.id}`}>
                      Target slaughter date for {b.name}
                    </label>
                    <input
                      id={`slaughter-${b.id}`}
                      type="date"
                      value={b.slaughterDate || ''}
                      disabled={savingDateBirdId === b.id || role !== 'owner'}
                      onChange={async (e) => {
                        setSavingDateBirdId(b.id);
                        try {
                          await onUpdateSlaughterDate(b.id, e.target.value);
                        } finally {
                          setSavingDateBirdId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white disabled:opacity-60"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Form */}
      <form onSubmit={submit} className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold font-display text-[#0F172A]">New Meat Record</h3>
          <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg">
            {([
              { id: 'harvest', label: 'Harvest' },
              { id: 'weight_check', label: 'Weight Check' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntryType(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  entryType === tab.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
            Select Bird (Optional)
            <select
              value={birdId}
              onChange={(e) => {
                setBirdId(e.target.value);
                const found = birds.find((b) => b.id === e.target.value);
                if (found) setBirdName(found.name);
              }}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
            >
              <option value="">Batch / Unlisted bird</option>
              {birds.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.breed})</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Bird or Batch Label
            <input
              type="text"
              maxLength={80}
              value={birdName}
              onChange={(e) => setBirdName(e.target.value)}
              placeholder="Autumn Broiler Batch"
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Quantity (birds)
            <input
              type="number"
              min={1}
              max={5000}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
            Total Live Weight (lbs)
            <input
              type="number"
              min={0}
              step="0.1"
              value={liveWeightLbs}
              onChange={(e) => setLiveWeightLbs(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
            />
          </label>
          {entryType === 'harvest' && (
            <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
              Dressed Weight (lbs)
              <input
                type="number"
                min={0}
                step="0.1"
                value={dressedWeightLbs}
                onChange={(e) => setDressedWeightLbs(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
              />
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={withdrawalCleared}
              onChange={(e) => setWithdrawalCleared(e.target.checked)}
              className="rounded border-[#E2E8F0] accent-[#006045]"
            />
            Medication withdrawal period cleared for food safety
          </label>
          <button
            type="submit"
            disabled={saving || coops.length === 0}
            className="px-5 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Meat Log'}
          </button>
        </div>

        <input
          type="text"
          maxLength={300}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Processing notes, feed conversion notes, packaging..."
          className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
        />
      </form>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium">Bird / Batch</th>
                <th className="py-2.5 px-4 font-medium">Coop</th>
                <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                <th className="py-2.5 px-4 font-medium text-right">Live</th>
                <th className="py-2.5 px-4 font-medium text-right">Dressed</th>
                <th className="py-2.5 px-4 font-medium text-right">Yield</th>
                <th className="py-2.5 px-4 font-medium">Safety</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                {role === 'owner' && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={role === 'owner' ? 11 : 10} className="py-8 text-center text-[#475569]">
                    No meat harvests or weight checks logged yet.
                  </td>
                </tr>
              ) : (
                visible.map((l) => {
                  const pct = l.liveWeightLbs > 0 && l.entryType === 'harvest' ? Math.round((l.dressedWeightLbs / l.liveWeightLbs) * 100) : null;
                  return (
                    <tr key={l.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums">{l.date}</td>
                      <td className="py-2.5 px-4 text-xs capitalize text-[#475569]">{l.entryType.replace('_', ' ')}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0F172A]">{l.birdName}</td>
                      <td className="py-2.5 px-4 text-xs text-[#475569]">{coopNames[l.coopId] || 'Coop'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{l.quantity}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{l.liveWeightLbs.toFixed(1)} lb</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {l.entryType === 'harvest' ? `${l.dressedWeightLbs.toFixed(1)} lb` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#006045]">
                        {pct !== null ? `${pct}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span className={l.withdrawalCleared ? 'text-[#007A55]' : 'text-[#B91C1C] font-medium'}>
                          {l.withdrawalCleared ? 'Cleared' : 'Hold'}
                        </span>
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
                              aria-label="Delete meat log"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
