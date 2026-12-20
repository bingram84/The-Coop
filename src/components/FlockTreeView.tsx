import { useMemo, useState } from 'react';
import { Check, Download, Edit2, GitFork, Plus, Search, Trash2, X } from 'lucide-react';
import {
  PLAN_SPECS,
  daysUntilIso,
  formatSlaughterCountdown,
  todayIso,
  type Bird,
  type BirdPurpose,
  type BirdSex,
  type BirdStatus,
  type Coop,
  type Farm,
  type MemberRole,
} from '../types';
import type { BirdInput } from '../lib/farmService';
import { exportFlockCsv } from '../lib/exportUtils';

function TreeNode({
  label,
  bird,
  active,
  onClick,
}: {
  label: string;
  bird?: Bird;
  active?: boolean;
  onClick?: (id: string) => void;
}) {
  if (!bird) {
    return (
      <div className="border border-dashed border-[#CBD5E1] rounded-lg px-3 py-2.5 bg-[#F8FAFC] min-w-[136px] text-center">
        <p className="text-[11px] text-[#475569]">{label}</p>
        <p className="text-xs text-[#8A9790] mt-0.5">Unknown</p>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onClick?.(bird.id)}
      className={`rounded-lg px-3.5 py-2.5 text-left min-w-[144px] border transition-colors cursor-pointer ${
        active
          ? 'border-[#006045] bg-[#ECFDF5]'
          : 'border-[#E2E8F0] bg-white hover:border-[#006045]/50'
      }`}
    >
      <p className="text-[11px] text-[#475569]">
        {label} · <span className="capitalize">{bird.sex}</span>
      </p>
      <p className="text-sm font-semibold font-display text-[#0F172A] truncate">{bird.name}</p>
      <p className="text-[11px] text-[#475569] truncate">
        {bird.breed}{bird.tagId ? ` · ${bird.tagId}` : ''}
      </p>
    </button>
  );
}

export function FlockTreeView({
  farm,
  coops,
  birds,
  role,
  canExport,
  selectedCoopId,
  onCreateBird,
  onUpdateBird,
  onVerifyBird,
  onDeleteBird,
  onOpenPlans,
}: {
  farm: Farm;
  coops: Coop[];
  birds: Bird[];
  role: MemberRole;
  canExport: boolean;
  selectedCoopId: string;
  onCreateBird: (input: BirdInput) => Promise<void>;
  onUpdateBird: (birdId: string, input: BirdInput) => Promise<void>;
  onVerifyBird: (birdId: string) => void;
  onDeleteBird: (birdId: string) => void;
  onOpenPlans: () => void;
}) {
  const [viewMode, setViewMode] = useState<'roster' | 'tree'>('tree');
  const [search, setSearch] = useState('');
  const [focusId, setFocusId] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [limitError, setLimitError] = useState('');

  const defaultForm: BirdInput = {
    coopId: selectedCoopId !== 'all' ? selectedCoopId : coops[0]?.id || '',
    name: '',
    tagId: '',
    breed: 'Rhode Island Red',
    sex: 'hen',
    purpose: 'layer',
    status: 'active',
    hatchDate: todayIso(),
    slaughterDate: '',
    weightLbs: 5.0,
    sireId: '',
    damId: '',
    notes: '',
  };
  const [form, setForm] = useState<BirdInput>(defaultForm);

  const planSpec = PLAN_SPECS[farm.plan];
  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);
  const meatCoopIds = useMemo(
    () => new Set(coops.filter((c) => c.purpose === 'meat').map((c) => c.id)),
    [coops]
  );
  const birdMap = useMemo(() => Object.fromEntries(birds.map((b) => [b.id, b])), [birds]);

  const activeTotal = birds.filter((b) => b.status === 'active' || b.status === 'broody' || b.status === 'quarantined').length;
  const atBirdLimit = activeTotal >= planSpec.birdLimit;

  const filteredBirds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return birds.filter((b) => {
      if (selectedCoopId !== 'all' && b.coopId !== selectedCoopId) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.breed.toLowerCase().includes(q) ||
        b.tagId.toLowerCase().includes(q)
      );
    });
  }, [birds, selectedCoopId, search]);

  // Pick a default focus bird with rich lineage if possible
  const activeFocusBird = useMemo(() => {
    if (focusId && birdMap[focusId]) return birdMap[focusId];
    const withParents = birds.find((b) => b.sireId || b.damId);
    return withParents || birds[0];
  }, [focusId, birdMap, birds]);

  const sire = activeFocusBird?.sireId ? birdMap[activeFocusBird.sireId] : undefined;
  const dam = activeFocusBird?.damId ? birdMap[activeFocusBird.damId] : undefined;
  const patGrandSire = sire?.sireId ? birdMap[sire.sireId] : undefined;
  const patGrandDam = sire?.damId ? birdMap[sire.damId] : undefined;
  const matGrandSire = dam?.sireId ? birdMap[dam.sireId] : undefined;
  const matGrandDam = dam?.damId ? birdMap[dam.damId] : undefined;
  const progeny = activeFocusBird
    ? birds.filter((b) => b.sireId === activeFocusBird.id || b.damId === activeFocusBird.id)
    : [];

  const males = birds.filter((b) => b.sex === 'rooster' || b.sex === 'cockerel');
  const females = birds.filter((b) => b.sex === 'hen' || b.sex === 'pullet');

  const openAdd = () => {
    setLimitError('');
    if (atBirdLimit) {
      setLimitError(`Your ${planSpec.name} plan allows up to ${planSpec.birdLimitLabel}. Paid plans are not available yet.`);
      return;
    }
    setEditingId(null);
    setForm({ ...defaultForm, coopId: selectedCoopId !== 'all' ? selectedCoopId : coops[0]?.id || '' });
    setModalOpen(true);
  };

  const openEdit = (b: Bird) => {
    setLimitError('');
    setEditingId(b.id);
    setForm({
      coopId: b.coopId,
      name: b.name,
      tagId: b.tagId,
      breed: b.breed,
      sex: b.sex,
      purpose: b.purpose,
      status: b.status,
      hatchDate: b.hatchDate,
      slaughterDate: b.slaughterDate || '',
      weightLbs: b.weightLbs,
      sireId: b.sireId,
      damId: b.damId,
      notes: b.notes,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.coopId) return;
    setSaving(true);
    try {
      if (editingId) {
        await onUpdateBird(editingId, form);
      } else {
        await onCreateBird(form);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-[#0F172A]">Flock &amp; Family Tree</h2>
          <p className="text-sm text-[#475569]">
            <span className="font-mono tabular-nums">{activeTotal}</span> / {planSpec.birdLimitLabel} active birds · Track names, band IDs, sires, dams &amp; progeny.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#ECFDF5] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'tree' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              Pedigree Tree
            </button>
            <button
              type="button"
              onClick={() => setViewMode('roster')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'roster' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              Roster Table
            </button>
          </div>
          <button
            type="button"
            onClick={() => exportFlockCsv(birds, coopNames)}
            disabled={!canExport || birds.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            disabled={coops.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Bird
          </button>
        </div>
      </div>

      {limitError && (
        <div className="bg-[#FFFBEB] border border-[#F5D0A9] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#78350F]">
          <span>{limitError}</span>
          <button
            type="button"
            onClick={onOpenPlans}
            className="px-3 py-1.5 text-xs font-medium bg-[#D97706] text-white rounded-md cursor-pointer"
          >
            Upgrade Plan
          </button>
        </div>
      )}

      {birds.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-medium text-[#0F172A]">No birds registered yet</p>
          <p className="text-sm text-[#475569]">Add named hens, roosters, broilers, or chicks and link their parents to build your pedigree tree.</p>
        </div>
      ) : viewMode === 'tree' && activeFocusBird ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs text-[#475569]">Selected lineage focus</p>
              <h3 className="text-lg font-bold font-display text-[#0F172A]">
                {activeFocusBird.name} · <span className="font-normal text-[#475569]">{activeFocusBird.breed}</span>
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={activeFocusBird.id}
                onChange={(e) => setFocusId(e.target.value)}
                className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
              >
                {birds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.sex})
                  </option>
                ))}
              </select>
              {role === 'owner' && (
                <button
                  type="button"
                  onClick={() => openEdit(activeFocusBird)}
                  className="px-3 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Edit Parents
                </button>
              )}
            </div>
          </div>

          {/* 3-Generation Pedigree Tree */}
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[680px] space-y-6">
              {/* Grandparents row */}
              <div>
                <p className="text-[11px] font-medium text-[#475569] mb-2">Grandparents (Generation I)</p>
                <div className="grid grid-cols-4 gap-3">
                  <TreeNode label="Paternal Grandsire" bird={patGrandSire} onClick={setFocusId} />
                  <TreeNode label="Paternal Granddam" bird={patGrandDam} onClick={setFocusId} />
                  <TreeNode label="Maternal Grandsire" bird={matGrandSire} onClick={setFocusId} />
                  <TreeNode label="Maternal Granddam" bird={matGrandDam} onClick={setFocusId} />
                </div>
              </div>

              {/* Parents row */}
              <div>
                <p className="text-[11px] font-medium text-[#475569] mb-2">Parents (Generation II)</p>
                <div className="grid grid-cols-2 gap-6 max-w-2xl mx-auto">
                  <TreeNode label="Sire (Father)" bird={sire} onClick={setFocusId} />
                  <TreeNode label="Dam (Mother)" bird={dam} onClick={setFocusId} />
                </div>
              </div>

              {/* Subject Bird */}
              <div className="flex flex-col items-center">
                <p className="text-[11px] font-medium text-[#006045] mb-2">Selected Bird</p>
                <div className="max-w-sm w-full border-2 border-[#006045] bg-[#ECFDF5] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-lg font-bold font-display text-[#0F172A]">{activeFocusBird.name}</p>
                    <span className="font-mono text-xs text-[#006045]">{activeFocusBird.tagId || 'No Band'}</span>
                  </div>
                  <p className="text-xs text-[#475569] capitalize">
                    {activeFocusBird.breed} · {activeFocusBird.sex} · {activeFocusBird.purpose} · {activeFocusBird.status}
                  </p>
                  <p className="text-xs text-[#475569] tabular-nums">
                    Coop: {coopNames[activeFocusBird.coopId] || '—'} · Hatched: {activeFocusBird.hatchDate || '—'} · Weight: {activeFocusBird.weightLbs} lbs
                  </p>
                  {activeFocusBird.slaughterDate && (
                    <p className={`text-xs font-mono tabular-nums ${
                      (daysUntilIso(activeFocusBird.slaughterDate) ?? 99) < 0
                        ? 'text-[#B91C1C] font-medium'
                        : (daysUntilIso(activeFocusBird.slaughterDate) ?? 99) <= 7
                          ? 'text-[#D97706] font-medium'
                          : 'text-[#006045] font-medium'
                    }`}>
                      Target slaughter: {activeFocusBird.slaughterDate} ({formatSlaughterCountdown(activeFocusBird.slaughterDate)})
                    </p>
                  )}
                  {activeFocusBird.notes && (
                    <p className="text-xs text-[#0F172A] pt-1 border-t border-[#006045]/15">{activeFocusBird.notes}</p>
                  )}
                </div>
              </div>

              {/* Progeny Row */}
              <div>
                <p className="text-[11px] font-medium text-[#475569] mb-2">
                  Direct Progeny &amp; Chicks ({progeny.length})
                </p>
                {progeny.length === 0 ? (
                  <div className="border border-dashed border-[#CBD5E1] rounded-lg p-4 text-xs text-[#475569] text-center">
                    No offspring linked to {activeFocusBird.name} yet. Set Sire or Dam when adding a chick to see them here.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {progeny.map((kid) => (
                      <TreeNode key={kid.id} label="Progeny" bird={kid} onClick={setFocusId} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, breed, or leg band..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg"
            />
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#475569]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Name / Band</th>
                    <th className="py-2.5 px-4 font-medium">Coop</th>
                    <th className="py-2.5 px-4 font-medium">Breed &amp; Sex</th>
                    <th className="py-2.5 px-4 font-medium">Parents (Sire / Dam)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Weight</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredBirds.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => {
                            setFocusId(b.id);
                            setViewMode('tree');
                          }}
                          className="font-semibold text-[#006045] hover:underline cursor-pointer text-left"
                        >
                          {b.name}
                        </button>
                        {b.tagId && <span className="block font-mono text-[11px] text-[#475569]">{b.tagId}</span>}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#475569]">{coopNames[b.coopId] || 'Coop'}</td>
                      <td className="py-2.5 px-4 text-xs capitalize">
                        {b.breed} · {b.sex} · {b.purpose}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#475569]">
                        {(b.sireId && birdMap[b.sireId]?.name) || '—'} / {(b.damId && birdMap[b.damId]?.name) || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">{b.weightLbs} lb</td>
                      <td className="py-2.5 px-4 text-xs capitalize">
                        <span className={b.verificationStatus === 'pending' ? 'text-[#D97706] font-medium' : 'text-[#007A55]'}>
                          {b.status}{b.verificationStatus === 'pending' ? ' (Pending)' : ''}
                        </span>
                        {b.slaughterDate && (
                          <span className={`block font-mono text-[11px] tabular-nums ${
                            (daysUntilIso(b.slaughterDate) ?? 99) < 0
                              ? 'text-[#B91C1C]'
                              : (daysUntilIso(b.slaughterDate) ?? 99) <= 7
                                ? 'text-[#D97706]'
                                : 'text-[#475569]'
                          }`}>
                            Process: {b.slaughterDate} ({formatSlaughterCountdown(b.slaughterDate)})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {role === 'owner' && b.verificationStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onVerifyBird(b.id)}
                              className="p-1 text-[#006045] hover:bg-[#ECFDF5] rounded cursor-pointer"
                              aria-label="Verify bird"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {role === 'owner' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(b)}
                                className="p-1 text-[#475569] hover:bg-[#F8FAFC] rounded cursor-pointer"
                                aria-label="Edit bird"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteBird(b.id)}
                                className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                                aria-label="Delete bird"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bird Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-lg w-full bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold font-display text-[#0F172A]">
                {editingId ? 'Edit Bird Record' : 'Register Named Bird'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#475569] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Bird Name
                  <input
                    required
                    maxLength={60}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Clover"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Leg Band / Tag ID
                  <input
                    maxLength={32}
                    value={form.tagId}
                    onChange={(e) => setForm({ ...form, tagId: e.target.value })}
                    placeholder="LY-024"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Coop
                  <select
                    value={form.coopId}
                    onChange={(e) => setForm({ ...form, coopId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    {coops.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Breed
                  <input
                    required
                    maxLength={64}
                    value={form.breed}
                    onChange={(e) => setForm({ ...form, breed: e.target.value })}
                    placeholder="Barred Rock"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Sex
                  <select
                    value={form.sex}
                    onChange={(e) => setForm({ ...form, sex: e.target.value as BirdSex })}
                    className="w-full px-2.5 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="hen">Hen</option>
                    <option value="rooster">Rooster</option>
                    <option value="pullet">Pullet</option>
                    <option value="cockerel">Cockerel</option>
                    <option value="chick">Chick</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Purpose
                  <select
                    value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value as BirdPurpose })}
                    className="w-full px-2.5 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="layer">Layer</option>
                    <option value="meat">Meat</option>
                    <option value="dual">Dual</option>
                    <option value="breeding">Breeding</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Status
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as BirdStatus })}
                    className="w-full px-2.5 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="broody">Broody</option>
                    <option value="quarantined">Quarantined</option>
                    <option value="harvested">Harvested</option>
                    <option value="sold">Sold</option>
                    <option value="deceased">Deceased</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Hatch Date
                  <input
                    type="date"
                    value={form.hatchDate}
                    onChange={(e) => setForm({ ...form, hatchDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Weight (lbs)
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    value={form.weightLbs}
                    onChange={(e) => setForm({ ...form, weightLbs: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
                  />
                </label>
              </div>

              {(form.purpose === 'meat' || meatCoopIds.has(form.coopId) || Boolean(form.slaughterDate)) && (
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Target Slaughter Date
                  <input
                    type="date"
                    value={form.slaughterDate || ''}
                    onChange={(e) => setForm({ ...form, slaughterDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg"
                  />
                  <span className="block text-[11px] font-normal text-[#475569]">
                    Scheduled processing date for broiler house / meat birds.
                  </span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Sire (Father)
                  <select
                    value={form.sireId}
                    onChange={(e) => setForm({ ...form, sireId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="">Unknown / Foundation</option>
                    {males
                      .filter((m) => m.id !== editingId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>{m.name} ({m.breed})</option>
                      ))}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                  Dam (Mother)
                  <select
                    value={form.damId}
                    onChange={(e) => setForm({ ...form, damId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="">Unknown / Foundation</option>
                    {females
                      .filter((f) => f.id !== editingId)
                      .map((f) => (
                        <option key={f.id} value={f.id}>{f.name} ({f.breed})</option>
                      ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-[#0F172A]">
                Notes
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Egg shell color, temperament, breeding traits..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-[#475569] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Bird' : role === 'worker' ? 'Submit for Approval' : 'Add Bird'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
