import { useState, type FormEvent, type ReactNode } from 'react';
import { Plus, Rabbit as RabbitIcon } from 'lucide-react';
import type { Hutch, MemberRole, Rabbit, RabbitLitter } from '../types';
import type { HutchInput, LitterInput, RabbitInput } from '../lib/rabbitService';
import { litterTargetDate } from '../lib/rabbitDates';

const fieldClass = 'w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]';
const buttonClass = 'rounded-lg bg-[#006045] px-3 py-2 text-sm font-medium text-white hover:bg-[#007A55] disabled:opacity-50';
const statusLabels: Record<Rabbit['breedingStatus'], string> = {
  not_breeding: 'Not breeding', breeding: 'Breeding', bred: 'Bred', has_litter: 'Has babies',
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1 text-xs font-medium text-[#475569]"><span>{label}</span>{children}</label>;
}

export function RabbitsView({
  hutches, rabbits, litters, role, uid, isGuest, onSaveHutch, onSaveRabbit, onSaveLitter, onDeleteHutch, onDeleteRecord, onVerify,
}: {
  hutches: Hutch[];
  rabbits: Rabbit[];
  litters: RabbitLitter[];
  role: MemberRole;
  uid: string;
  isGuest: boolean;
  onSaveHutch: (input: HutchInput, id?: string) => Promise<void>;
  onSaveRabbit: (input: RabbitInput, id?: string) => Promise<void>;
  onSaveLitter: (input: LitterInput, id?: string) => Promise<void>;
  onDeleteHutch: (id: string) => Promise<void>;
  onDeleteRecord: (type: 'rabbits' | 'rabbitLitters', id: string) => Promise<void>;
  onVerify: (type: 'rabbits' | 'rabbitLitters', id: string) => Promise<void>;
}) {
  const [formType, setFormType] = useState<'hutch' | 'rabbit' | 'litter' | null>(null);
  const [editing, setEditing] = useState<string | undefined>();
  const [hutch, setHutch] = useState<HutchInput>({ name: '', notes: '' });
  const [rabbit, setRabbit] = useState<RabbitInput>({ hutchId: '', name: '', breed: '', sex: 'unknown', breedingStatus: 'not_breeding', bredDate: '', notes: '' });
  const [litter, setLitter] = useState<Omit<LitterInput, 'kitCount' | 'targetAgeWeeks'> & { kitCount: string; targetAgeWeeks: string }>({
    hutchId: '', damId: '', sireId: '', birthDate: '', kitCount: '', targetAgeWeeks: '', notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const names = Object.fromEntries(hutches.map((item) => [item.id, item.name]));
  const rabbitNames = Object.fromEntries(rabbits.map((item) => [item.id, item.name]));
  const targetDate = litterTargetDate(litter.birthDate, Number(litter.targetAgeWeeks));
  const mayEdit = (record: Rabbit | RabbitLitter) =>
    role === 'owner' || (record.createdBy === uid && record.verificationStatus === 'pending');

  const openNew = (type: 'hutch' | 'rabbit' | 'litter') => {
    setError('');
    setEditing(undefined);
    if (type === 'hutch') setHutch({ name: '', notes: '' });
    if (type === 'rabbit') setRabbit({ hutchId: hutches[0]?.id || '', name: '', breed: '', sex: 'unknown', breedingStatus: 'not_breeding', bredDate: '', notes: '' });
    if (type === 'litter') setLitter({ hutchId: hutches[0]?.id || '', damId: '', sireId: '', birthDate: '', kitCount: '', targetAgeWeeks: '', notes: '' });
    setFormType(type);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (formType === 'hutch') await onSaveHutch(hutch, editing);
      if (formType === 'rabbit') await onSaveRabbit(rabbit, editing);
      if (formType === 'litter') await onSaveLitter({ ...litter, kitCount: Number(litter.kitCount), targetAgeWeeks: Number(litter.targetAgeWeeks) }, editing);
      setFormType(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this record.');
    } finally {
      setBusy(false);
    }
  };
  const act = async (operation: () => Promise<void>) => {
    setError('');
    try { await operation(); } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update this record.');
    }
  };
  const hutchOptions = (current: string) => <>
    <option value="">Select a hutch</option>
    {current && !names[current] && <option value={current}>Removed hutch ({current})</option>}
    {hutches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
  </>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-[#0F172A]"><RabbitIcon className="h-5 w-5 text-[#006045]" /> Rabbits &amp; Hutches</h2>
        <p className="text-sm text-[#475569]">Track rabbits, breeding, babies and their target dates alongside your flock.</p>
        {isGuest && <p className="mt-2 text-sm text-[#475569]">Sign in to add and manage rabbit records.</p>}
        {!isGuest && role === 'worker' && <p className="mt-2 text-xs text-[#475569]">New rabbits and litters are submitted for owner review.</p>}
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {formType && (
        <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-xl border border-[#CBD5E1] bg-white p-4">
          <h3 className="font-semibold">{editing ? 'Edit' : 'Add'} {formType === 'hutch' ? 'hutch' : formType === 'rabbit' ? 'rabbit' : 'litter'}</h3>
          {formType === 'hutch' && <>
            <Field label="Hutch name"><input className={fieldClass} required maxLength={64} value={hutch.name} onChange={(e) => setHutch({ ...hutch, name: e.target.value })} /></Field>
            <Field label="Notes"><textarea className={fieldClass} maxLength={500} value={hutch.notes} onChange={(e) => setHutch({ ...hutch, notes: e.target.value })} /></Field>
          </>}
          {formType === 'rabbit' && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input className={fieldClass} required maxLength={60} value={rabbit.name} onChange={(e) => setRabbit({ ...rabbit, name: e.target.value })} /></Field>
              <Field label="Breed (optional)"><input className={fieldClass} maxLength={64} value={rabbit.breed} onChange={(e) => setRabbit({ ...rabbit, breed: e.target.value })} /></Field>
              <Field label="Hutch"><select className={fieldClass} required value={rabbit.hutchId} onChange={(e) => setRabbit({ ...rabbit, hutchId: e.target.value })}>{hutchOptions(rabbit.hutchId)}</select></Field>
              <Field label="Sex"><select className={fieldClass} value={rabbit.sex} onChange={(e) => setRabbit({ ...rabbit, sex: e.target.value as RabbitInput['sex'] })}><option value="unknown">Unknown</option><option value="doe">Doe</option><option value="buck">Buck</option></select></Field>
              <Field label="Breeding status"><select className={fieldClass} value={rabbit.breedingStatus} onChange={(e) => setRabbit({ ...rabbit, breedingStatus: e.target.value as Rabbit['breedingStatus'] })}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Date bred (optional)"><input className={fieldClass} type="date" value={rabbit.bredDate} onChange={(e) => setRabbit({ ...rabbit, bredDate: e.target.value })} /></Field>
            </div>
            <p className="text-xs text-[#475569]">Breeding status is updated manually when circumstances change.</p>
            <Field label="Notes"><textarea className={fieldClass} maxLength={500} value={rabbit.notes} onChange={(e) => setRabbit({ ...rabbit, notes: e.target.value })} /></Field>
          </>}
          {formType === 'litter' && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Hutch"><select className={fieldClass} required value={litter.hutchId} onChange={(e) => setLitter({ ...litter, hutchId: e.target.value })}>{hutchOptions(litter.hutchId)}</select></Field>
              <Field label="Birth date"><input className={fieldClass} type="date" required value={litter.birthDate} onChange={(e) => setLitter({ ...litter, birthDate: e.target.value })} /></Field>
              <Field label="Mother (optional)"><select className={fieldClass} value={litter.damId} onChange={(e) => setLitter({ ...litter, damId: e.target.value })}><option value="">Unknown</option>{litter.damId && !rabbits.some((r) => r.id === litter.damId && r.sex === 'doe') && <option value={litter.damId}>{rabbitNames[litter.damId] ? `${rabbitNames[litter.damId]} (sex changed)` : 'Removed rabbit'}</option>}{rabbits.filter((r) => r.sex === 'doe').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
              <Field label="Father (optional)"><select className={fieldClass} value={litter.sireId} onChange={(e) => setLitter({ ...litter, sireId: e.target.value })}><option value="">Unknown</option>{litter.sireId && !rabbits.some((r) => r.id === litter.sireId && r.sex === 'buck') && <option value={litter.sireId}>{rabbitNames[litter.sireId] ? `${rabbitNames[litter.sireId]} (sex changed)` : 'Removed rabbit'}</option>}{rabbits.filter((r) => r.sex === 'buck').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
              <Field label="Number of babies"><input className={fieldClass} type="number" min="1" max="100" step="1" required value={litter.kitCount} onChange={(e) => setLitter({ ...litter, kitCount: e.target.value })} /></Field>
              <Field label="Target age (weeks)"><input className={fieldClass} type="number" min="1" max="104" step="1" required value={litter.targetAgeWeeks} onChange={(e) => setLitter({ ...litter, targetAgeWeeks: e.target.value })} /></Field>
            </div>
            <p className="text-sm text-[#006045]">Target slaughter date: {targetDate || 'Enter a birth date and target age'}</p>
            <Field label="Notes"><textarea className={fieldClass} maxLength={500} value={litter.notes} onChange={(e) => setLitter({ ...litter, notes: e.target.value })} /></Field>
          </>}
          <div className="flex gap-2"><button className={buttonClass} type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button><button type="button" className="px-3 text-sm underline" onClick={() => setFormType(null)}>Cancel</button></div>
        </form>
      )}
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Hutches</h3>{!isGuest && role === 'owner' && <button className={buttonClass} onClick={() => openNew('hutch')}><Plus className="mr-1 inline h-4 w-4" />Add hutch</button>}</div>
        {hutches.length === 0 && <p className="text-sm text-[#475569]">No hutches yet. A farm owner can add one to get started.</p>}
        <div className="grid gap-3 sm:grid-cols-2">{hutches.map((item) => <div key={item.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <h4 className="font-semibold">{item.name}</h4><p className="text-xs text-[#475569]">{rabbits.filter((r) => r.hutchId === item.id && r.verificationStatus === 'verified').length} rabbits · {litters.filter((l) => l.hutchId === item.id && l.verificationStatus === 'verified').length} litters</p>{item.notes && <p className="mt-2 text-sm">{item.notes}</p>}
          {!isGuest && role === 'owner' && <div className="mt-3 flex gap-4 text-xs"><button className="underline" onClick={() => { setHutch({ name: item.name, notes: item.notes }); setEditing(item.id); setFormType('hutch'); setError(''); }}>Edit</button><button className="text-red-700 underline" onClick={() => { if (window.confirm('Delete this hutch? Rabbit and litter records will remain and can be reassigned.')) void act(() => onDeleteHutch(item.id)); }}>Delete</button></div>}
        </div>)}</div>
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Rabbits</h3>{!isGuest && <button className={buttonClass} disabled={!hutches.length} onClick={() => openNew('rabbit')}>Add rabbit</button>}</div>
        {rabbits.length === 0 && <p className="text-sm text-[#475569]">No rabbits recorded yet.</p>}
        <div className="grid gap-3 sm:grid-cols-2">{rabbits.map((item) => <div key={item.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <h4 className="font-semibold">{item.name} {item.verificationStatus === 'pending' && <span className="text-xs text-amber-700">Pending review</span>}</h4>
          <p className="text-sm text-[#475569]">{item.breed || 'Breed not specified'} · {item.sex} · {names[item.hutchId] || 'Hutch removed'}</p>
          <p className="mt-1 text-sm">{statusLabels[item.breedingStatus]}{item.bredDate ? ` · Bred ${item.bredDate}` : ''}</p>
          {item.notes && <p className="mt-1 text-sm text-[#475569]">{item.notes}</p>}
          {litters.some((l) => l.damId === item.id && l.verificationStatus === 'verified') && (
            <p className="text-xs text-[#475569]">{litters.filter((l) => l.damId === item.id && l.verificationStatus === 'verified').length} recorded litters</p>
          )}
          {!isGuest && <div className="mt-3 flex flex-wrap gap-4 text-xs">{mayEdit(item) && <button className="underline" onClick={() => { const { hutchId, name, breed, sex, breedingStatus, bredDate, notes } = item; setRabbit({ hutchId, name, breed, sex, breedingStatus, bredDate, notes }); setEditing(item.id); setFormType('rabbit'); setError(''); }}>Edit</button>}{role === 'owner' && item.verificationStatus === 'pending' && <button className="text-[#006045] underline" onClick={() => void act(() => onVerify('rabbits', item.id))}>Verify</button>}{role === 'owner' && <button className="text-red-700 underline" onClick={() => { if (window.confirm('Delete this rabbit? Litter records will remain.')) void act(() => onDeleteRecord('rabbits', item.id)); }}>Delete</button>}</div>}
        </div>)}</div>
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Litters &amp; babies</h3>{!isGuest && <button className={buttonClass} disabled={!hutches.length} onClick={() => openNew('litter')}>Add litter</button>}</div>
        {litters.length === 0 && <p className="text-sm text-[#475569]">No litters recorded yet.</p>}
        <div className="grid gap-3 sm:grid-cols-2">{litters.map((item) => <div key={item.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <h4 className="font-semibold">{item.kitCount} {item.kitCount === 1 ? 'baby' : 'babies'} · born {item.birthDate} {item.verificationStatus === 'pending' && <span className="text-xs text-amber-700">Pending review</span>}</h4>
          <p className="text-sm text-[#475569]">{names[item.hutchId] || 'Hutch removed'} · Mother: {rabbitNames[item.damId] || 'Unknown'} · Father: {rabbitNames[item.sireId] || 'Unknown'}</p>
          <p className="mt-1 text-sm text-[#006045]">Target slaughter date: {litterTargetDate(item.birthDate, item.targetAgeWeeks) || 'Invalid date'} ({item.targetAgeWeeks} weeks)</p>
          {item.notes && <p className="mt-1 text-sm text-[#475569]">{item.notes}</p>}
          {!isGuest && <div className="mt-3 flex flex-wrap gap-4 text-xs">{mayEdit(item) && <button className="underline" onClick={() => { const { hutchId, damId, sireId, birthDate, kitCount, targetAgeWeeks, notes } = item; setLitter({ hutchId, damId, sireId, birthDate, kitCount: String(kitCount), targetAgeWeeks: String(targetAgeWeeks), notes }); setEditing(item.id); setFormType('litter'); setError(''); }}>Edit</button>}{role === 'owner' && item.verificationStatus === 'pending' && <button className="text-[#006045] underline" onClick={() => void act(() => onVerify('rabbitLitters', item.id))}>Verify</button>}{role === 'owner' && <button className="text-red-700 underline" onClick={() => { if (window.confirm('Delete this litter record?')) void act(() => onDeleteRecord('rabbitLitters', item.id)); }}>Delete</button>}</div>}
        </div>)}</div>
      </section>
    </div>
  );
}
