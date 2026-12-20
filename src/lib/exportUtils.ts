import type { Bird, Coop, EggLog, Farm, FeedLog, Hutch, MaintenanceTask, MeatLog, Rabbit, RabbitLitter } from '../types';
import { litterTargetDate } from './rabbitDates';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv<T extends Record<string, unknown>>(
  filename: string,
  headers: Array<{ key: keyof T; label: string }>,
  rows: T[]
): void {
  const headerRow = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const dataRows = rows.map((row) => headers.map((h) => escapeCsvCell(row[h.key])).join(','));
  const csv = [headerRow, ...dataRows].join('\r\n');
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;');
}

export function exportJson(filename: string, data: unknown): void {
  triggerDownload(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8;');
}

export function exportEggLogsCsv(logs: EggLog[], coopNames: Record<string, string>): void {
  exportCsv(
    `coop-egg-logs-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'date', label: 'Date' },
      { key: 'coop', label: 'Coop' },
      { key: 'count', label: 'Eggs Collected' },
      { key: 'crackedCount', label: 'Cracked' },
      { key: 'createdByName', label: 'Logged By' },
      { key: 'verificationStatus', label: 'Verification' },
      { key: 'notes', label: 'Notes' },
    ],
    logs.map((l) => ({
      date: l.date,
      coop: coopNames[l.coopId] || l.coopId,
      count: l.count,
      crackedCount: l.crackedCount,
      createdByName: l.createdByName,
      verificationStatus: l.verificationStatus,
      notes: l.notes,
    }))
  );
}

export function exportFeedLogsCsv(logs: FeedLog[], coopNames: Record<string, string>): void {
  exportCsv(
    `coop-feed-logs-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'date', label: 'Date' },
      { key: 'coop', label: 'Coop' },
      { key: 'type', label: 'Type' },
      { key: 'amountLbs', label: 'Amount (lbs)' },
      { key: 'feedBrand', label: 'Brand' },
      { key: 'costUsd', label: 'Cost (USD)' },
      { key: 'createdByName', label: 'Logged By' },
      { key: 'verificationStatus', label: 'Verification' },
      { key: 'notes', label: 'Notes' },
    ],
    logs.map((l) => ({
      date: l.date,
      coop: coopNames[l.coopId] || l.coopId,
      type: l.type,
      amountLbs: l.amountLbs,
      feedBrand: l.feedBrand,
      costUsd: l.costUsd,
      createdByName: l.createdByName,
      verificationStatus: l.verificationStatus,
      notes: l.notes,
    }))
  );
}

export function exportMeatLogsCsv(logs: MeatLog[], coopNames: Record<string, string>): void {
  exportCsv(
    `coop-meat-logs-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'date', label: 'Date' },
      { key: 'coop', label: 'Coop' },
      { key: 'entryType', label: 'Entry Type' },
      { key: 'birdName', label: 'Bird / Batch' },
      { key: 'quantity', label: 'Quantity' },
      { key: 'liveWeightLbs', label: 'Live Weight (lbs)' },
      { key: 'dressedWeightLbs', label: 'Dressed Weight (lbs)' },
      { key: 'yieldPct', label: 'Yield %' },
      { key: 'withdrawalCleared', label: 'Withdrawal Cleared' },
      { key: 'createdByName', label: 'Logged By' },
      { key: 'verificationStatus', label: 'Verification' },
      { key: 'notes', label: 'Notes' },
    ],
    logs.map((l) => ({
      date: l.date,
      coop: coopNames[l.coopId] || l.coopId,
      entryType: l.entryType,
      birdName: l.birdName,
      quantity: l.quantity,
      liveWeightLbs: l.liveWeightLbs,
      dressedWeightLbs: l.dressedWeightLbs,
      yieldPct: l.liveWeightLbs > 0 ? Math.round((l.dressedWeightLbs / l.liveWeightLbs) * 100) : 0,
      withdrawalCleared: l.withdrawalCleared ? 'Yes' : 'No',
      createdByName: l.createdByName,
      verificationStatus: l.verificationStatus,
      notes: l.notes,
    }))
  );
}

export function exportFlockCsv(birds: Bird[], coopNames: Record<string, string>): void {
  const byId = Object.fromEntries(birds.map((b) => [b.id, b.name]));
  exportCsv(
    `coop-flock-lineage-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'name', label: 'Name' },
      { key: 'tagId', label: 'Band ID' },
      { key: 'coop', label: 'Coop' },
      { key: 'breed', label: 'Breed' },
      { key: 'sex', label: 'Sex' },
      { key: 'purpose', label: 'Purpose' },
      { key: 'status', label: 'Status' },
      { key: 'hatchDate', label: 'Hatch Date' },
      { key: 'slaughterDate', label: 'Target Slaughter Date' },
      { key: 'weightLbs', label: 'Weight (lbs)' },
      { key: 'sire', label: 'Sire' },
      { key: 'dam', label: 'Dam' },
      { key: 'verificationStatus', label: 'Verification' },
      { key: 'notes', label: 'Notes' },
    ],
    birds.map((b) => ({
      name: b.name,
      tagId: b.tagId,
      coop: coopNames[b.coopId] || b.coopId,
      breed: b.breed,
      sex: b.sex,
      purpose: b.purpose,
      status: b.status,
      hatchDate: b.hatchDate,
      slaughterDate: b.slaughterDate || '',
      weightLbs: b.weightLbs,
      sire: b.sireId ? byId[b.sireId] || b.sireId : '',
      dam: b.damId ? byId[b.damId] || b.damId : '',
      verificationStatus: b.verificationStatus,
      notes: b.notes,
    }))
  );
}

export function exportMaintenanceCsv(tasks: MaintenanceTask[], coopNames: Record<string, string>): void {
  exportCsv(
    `coop-maintenance-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'title', label: 'Task' },
      { key: 'coop', label: 'Coop' },
      { key: 'category', label: 'Category' },
      { key: 'frequencyDays', label: 'Frequency (Days)' },
      { key: 'withdrawalDays', label: 'Withdrawal (Days)' },
      { key: 'nextDueDate', label: 'Next Due' },
      { key: 'lastCompletedDate', label: 'Last Completed' },
      { key: 'lastCompletedBy', label: 'Completed By' },
      { key: 'verificationStatus', label: 'Verification' },
      { key: 'notes', label: 'Notes' },
    ],
    tasks.map((t) => ({
      title: t.title,
      coop: coopNames[t.coopId] || t.coopId,
      category: t.category,
      frequencyDays: t.frequencyDays,
      withdrawalDays: t.withdrawalDays,
      nextDueDate: t.nextDueDate,
      lastCompletedDate: t.lastCompletedDate,
      lastCompletedBy: t.lastCompletedBy,
      verificationStatus: t.verificationStatus,
      notes: t.notes,
    }))
  );
}

export function exportRabbitsCsv(rabbits: Rabbit[], hutches: Hutch[]): void {
  const names = Object.fromEntries(hutches.map((h) => [h.id, h.name]));
  exportCsv(`rabbits-${new Date().toISOString().slice(0, 10)}.csv`, [
    { key: 'name', label: 'Name' }, { key: 'breed', label: 'Breed' }, { key: 'sex', label: 'Sex' },
    { key: 'hutch', label: 'Hutch' }, { key: 'breedingStatus', label: 'Breeding Status' },
    { key: 'bredDate', label: 'Date Bred' }, { key: 'verificationStatus', label: 'Verification' },
    { key: 'notes', label: 'Notes' },
  ], rabbits.map((rabbit) => ({ ...rabbit, hutch: names[rabbit.hutchId] || rabbit.hutchId })));
}

export function exportLittersCsv(litters: RabbitLitter[], hutches: Hutch[], rabbits: Rabbit[]): void {
  const hutchNames = Object.fromEntries(hutches.map((h) => [h.id, h.name]));
  const rabbitNames = Object.fromEntries(rabbits.map((rabbit) => [rabbit.id, rabbit.name]));
  exportCsv(`rabbit-litters-${new Date().toISOString().slice(0, 10)}.csv`, [
    { key: 'birthDate', label: 'Birth Date' }, { key: 'kitCount', label: 'Babies' },
    { key: 'hutch', label: 'Hutch' }, { key: 'dam', label: 'Mother' }, { key: 'sire', label: 'Father' },
    { key: 'targetAgeWeeks', label: 'Target Age (Weeks)' }, { key: 'targetDate', label: 'Target Slaughter Date' },
    { key: 'verificationStatus', label: 'Verification' }, { key: 'notes', label: 'Notes' },
  ], litters.map((litter) => ({
    ...litter, hutch: hutchNames[litter.hutchId] || litter.hutchId,
    dam: rabbitNames[litter.damId] || litter.damId, sire: rabbitNames[litter.sireId] || litter.sireId,
    targetDate: litterTargetDate(litter.birthDate, litter.targetAgeWeeks) || '',
  })));
}

export function exportFarmRecordsJson(payload: {
  farm: Farm;
  coops: Coop[];
  birds: Bird[];
  hutches: Hutch[];
  rabbits: Rabbit[];
  rabbitLitters: RabbitLitter[];
  eggLogs: EggLog[];
  feedLogs: FeedLog[];
  meatLogs: MeatLog[];
  maintenance: MaintenanceTask[];
}): void {
  exportJson(`coop-farm-records-${new Date().toISOString().slice(0, 10)}.json`, {
    exportedAt: new Date().toISOString(),
    ...payload,
  });
}
