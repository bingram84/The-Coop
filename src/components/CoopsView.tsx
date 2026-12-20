import { useState } from 'react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import {
  daysRemainingFeed,
  feedPct,
  isLowFeed,
  type Bird,
  type Coop,
  type CoopPurpose,
  type MemberRole,
} from '../types';
import type { CoopInput } from '../lib/farmService';

const EMPTY_COOP: CoopInput = {
  name: '',
  purpose: 'layer',
  capacity: 20,
  feedStockLbs: 40,
  feedCapacityLbs: 80,
  dailyFeedBurnLbs: 4,
  lowFeedThresholdPct: 25,
  notes: '',
};

export function CoopsView({
  coops,
  birds,
  role,
  onCreate,
  onUpdate,
  onDelete,
  onSelectCoop,
}: {
  coops: Coop[];
  birds: Bird[];
  role: MemberRole;
  onCreate: (input: CoopInput) => Promise<void>;
  onUpdate: (coopId: string, input: CoopInput, originalFeedStockLbs: number) => Promise<void>;
  onDelete: (coopId: string) => Promise<void>;
  onSelectCoop: (coopId: string) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CoopInput>(EMPTY_COOP);
  const [saving, setSaving] = useState(false);
  const [originalFeedStockLbs, setOriginalFeedStockLbs] = useState(0);
  const [saveError, setSaveError] = useState('');

  const openAdd = () => {
    setEditingId(null);
    setSaveError('');
    setForm(EMPTY_COOP);
    setModalOpen(true);
  };

  const openEdit = (c: Coop) => {
    setEditingId(c.id);
    setOriginalFeedStockLbs(c.feedStockLbs);
    setSaveError('');
    setForm({
      name: c.name,
      purpose: c.purpose,
      capacity: c.capacity,
      feedStockLbs: c.feedStockLbs,
      feedCapacityLbs: c.feedCapacityLbs,
      dailyFeedBurnLbs: c.dailyFeedBurnLbs,
      lowFeedThresholdPct: c.lowFeedThresholdPct,
      notes: c.notes,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setSaveError('');
    try {
      if (editingId) {
        await onUpdate(editingId, form, originalFeedStockLbs);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save this coop.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Coops &amp; Pens</h2>
          <p className="text-sm text-[#475569]">Keep layers, broilers, breeding pairs, and chicks separated by housing unit.</p>
        </div>
        {role === 'owner' && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Coop
          </button>
        )}
      </div>

      {coops.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-medium text-[#0F172A]">No coops created yet</p>
          <p className="text-sm text-[#475569]">
            {role === 'owner'
              ? 'Create your first coop to start assigning birds, feed silos, and schedules.'
              : 'Ask the farm owner to add coops so you can log eggs and chores.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {coops.map((c) => {
            const count = birds.filter((b) => b.verificationStatus === 'verified' && b.coopId === c.id && b.status !== 'harvested' && b.status !== 'sold' && b.status !== 'deceased').length;
            const pct = feedPct(c);
            const low = isLowFeed(c);
            const daysLeft = daysRemainingFeed(c);
            return (
              <div key={c.id} className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#475569] capitalize">{c.purpose} pen</p>
                      <h3 className="text-lg font-semibold font-display text-[#0F172A] truncate">{c.name}</h3>
                    </div>
                    {role === 'owner' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md cursor-pointer"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete "${c.name}"? Birds and logs referencing it will remain listed.`)) {
                              void onDelete(c.id);
                            }
                          }}
                          className="p-1.5 text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#475569]">Feed silo</span>
                      <span className={`font-mono tabular-nums font-medium ${low ? 'text-[#D97706]' : 'text-[#007A55]'}`}>
                        {c.feedStockLbs} / {c.feedCapacityLbs} lbs ({pct}%{low ? ' Low' : ''})
                      </span>
                    </div>
                    <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${low ? 'bg-[#D97706]' : 'bg-[#006045]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#475569] tabular-nums">
                      Alert below {c.lowFeedThresholdPct}%{daysLeft !== null ? ` · ~${daysLeft} days left at ${c.dailyFeedBurnLbs} lbs/day` : ''}
                    </p>
                  </div>

                  {c.notes && <p className="text-xs text-[#475569] leading-relaxed">{c.notes}</p>}
                </div>

                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs">
                  <span className="text-[#475569] tabular-nums">
                    Occupancy: <strong className="text-[#0F172A]">{count}</strong> / {c.capacity} birds
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectCoop(c.id)}
                    className="font-medium text-[#006045] hover:underline cursor-pointer"
                  >
                    Filter dashboard
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold font-display text-[#0F172A]">
                {editingId ? 'Edit Coop' : 'New Coop'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {saveError && <p role="alert" className="text-sm text-[#B91C1C]">{saveError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Coop Name
                  <input
                    required
                    maxLength={64}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Layer Tractor"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Purpose
                  <select
                    value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value as CoopPurpose })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white focus:outline-none focus:border-[#006045]"
                  >
                    <option value="layer">Egg Layers</option>
                    <option value="meat">Meat / Broilers</option>
                    <option value="dual">Dual Purpose</option>
                    <option value="breeding">Breeding / Pedigree</option>
                    <option value="brooder">Brooder / Chicks</option>
                  </select>
                </label>
              </div>
              {editingId && (
                <p className="text-xs text-[#475569]">
                  Feed stock edits adjust the balance shown when this form opened; later feed logs are preserved.
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Bird Cap
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Feed (lbs)
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.feedStockLbs}
                    onChange={(e) => setForm({ ...form, feedStockLbs: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Silo Cap
                  <input
                    type="number"
                    min={1}
                    value={form.feedCapacityLbs}
                    onChange={(e) => setForm({ ...form, feedCapacityLbs: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Burn / Day
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.dailyFeedBurnLbs}
                    onChange={(e) => setForm({ ...form, dailyFeedBurnLbs: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                Low-Feed Alert Threshold (%)
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={form.lowFeedThresholdPct}
                  onChange={(e) => setForm({ ...form, lowFeedThresholdPct: Number(e.target.value) })}
                  className="w-32 px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                Notes
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Bedding type, pasture rotation, biosecurity note..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#006045]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Coop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
