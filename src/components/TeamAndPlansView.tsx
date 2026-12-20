import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, Copy, Download, RefreshCw, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  PLAN_SPECS,
  type Bird,
  type Coop,
  type EggLog,
  type Farm,
  type FarmMember,
  type Hutch,
  type FeedLog,
  type JoinRequest,
  type MaintenanceTask,
  type MeatLog,
  type MemberRole,
  type PlanTier,
  type Rabbit,
  type RabbitLitter,
} from '../types';
import {
  exportEggLogsCsv,
  exportFeedLogsCsv,
  exportFlockCsv,
  exportFarmRecordsJson,
  exportMaintenanceCsv,
  exportMeatLogsCsv,
  exportRabbitsCsv,
  exportLittersCsv,
} from '../lib/exportUtils';

export function TeamAndPlansView({
  farm,
  role,
  members,
  joinRequests,
  coops,
  birds,
  hutches,
  rabbits,
  litters,
  eggLogs,
  feedLogs,
  meatLogs,
  tasks,
  canExport,
  onRenameFarm,
  onRotateInvite,
  onJoinByCode,
  onApproveRequest,
  onRejectRequest,
  onToggleMemberStatus,
  onRemoveMember,
  onSelectPlan,
  onVerifyItem,
  onDeleteItem,
  onRequestAccountDeletion,
}: {
  farm: Farm;
  role: MemberRole;
  members: FarmMember[];
  joinRequests: JoinRequest[];
  coops: Coop[];
  birds: Bird[];
  hutches: Hutch[];
  rabbits: Rabbit[];
  litters: RabbitLitter[];
  eggLogs: EggLog[];
  feedLogs: FeedLog[];
  meatLogs: MeatLog[];
  tasks: MaintenanceTask[];
  canExport: boolean;
  onRenameFarm: (name: string) => Promise<void>;
  onRotateInvite: () => Promise<void>;
  onJoinByCode: (code: string) => Promise<string>;
  onApproveRequest: (req: JoinRequest) => Promise<void>;
  onRejectRequest: (reqUid: string) => Promise<void>;
  onToggleMemberStatus: (memberUid: string, next: 'active' | 'revoked') => Promise<void>;
  onRemoveMember: (memberUid: string) => Promise<void>;
  onSelectPlan: (plan: PlanTier) => Promise<void>;
  onVerifyItem: (type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters', id: string) => void;
  onDeleteItem: (type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters', id: string) => void;
  onRequestAccountDeletion?: () => Promise<void>;
}) {
  const [farmNameInput, setFarmNameInput] = useState(farm.name);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [busyPlan, setBusyPlan] = useState<PlanTier | null>(null);
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');

  const planSpec = PLAN_SPECS[farm.plan];
  const activeWorkers = members.filter((m) => m.status === 'active').length;
  const workerLimitReached = activeWorkers >= planSpec.workerLimit;
  const pendingRequests = joinRequests.filter((r) => r.status === 'pending');
  const coopNames = Object.fromEntries(coops.map((c) => [c.id, c.name]));

  const pendingEntries: Array<{
    id: string;
    type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters';
    label: string;
    by: string;
    date: string;
  }> = [
    ...eggLogs.filter((l) => l.verificationStatus === 'pending').map((l) => ({
      id: l.id, type: 'eggLogs' as const, label: `${l.count} eggs · ${coopNames[l.coopId] || 'Coop'}`, by: l.createdByName, date: l.date,
    })),
    ...feedLogs.filter((l) => l.verificationStatus === 'pending').map((l) => ({
      id: l.id, type: 'feedLogs' as const, label: `Feed ${l.type === 'refill' ? '+' : '-'}${l.amountLbs} lb · ${coopNames[l.coopId] || 'Coop'}`, by: l.createdByName, date: l.date,
    })),
    ...meatLogs.filter((l) => l.verificationStatus === 'pending').map((l) => ({
      id: l.id, type: 'meatLogs' as const, label: `Meat: ${l.birdName}`, by: l.createdByName, date: l.date,
    })),
    ...birds.filter((b) => b.verificationStatus === 'pending').map((b) => ({
      id: b.id, type: 'birds' as const, label: `Bird: ${b.name} (${b.breed})`, by: b.createdByName, date: b.hatchDate,
    })),
    ...rabbits.filter((r) => r.verificationStatus === 'pending').map((r) => ({
      id: r.id, type: 'rabbits' as const, label: `Rabbit: ${r.name}`, by: r.createdByName, date: r.bredDate,
    })),
    ...litters.filter((l) => l.verificationStatus === 'pending').map((l) => ({
      id: l.id, type: 'rabbitLitters' as const, label: `Litter: ${l.kitCount} babies`, by: l.createdByName, date: l.birthDate,
    })),
    ...tasks.filter((t) => t.verificationStatus === 'pending').map((t) => ({
      id: t.id, type: 'maintenance' as const, label: `Task: ${t.title}`, by: t.lastCompletedBy || 'Worker', date: t.lastCompletedDate || t.nextDueDate,
    })),
  ];

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(farm.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-8">
      {/* Farm & Access Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold font-display text-[#0F172A]">Coop Workers &amp; Family Access</h2>
              <p className="text-xs text-[#475569]">
                Workers can log eggs, feed, meat, birds &amp; completed chores. Only the owner can verify changes permanent or delete records.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#0F172A] shrink-0">
              {activeWorkers} / {planSpec.workerLimit >= 9999 ? '∞' : planSpec.workerLimit} workers
            </span>
          </div>

          {role === 'owner' ? (
            <>
              <div className="flex flex-wrap items-center gap-3 p-3.5 bg-[#F8FAFC] rounded-lg">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#475569]">Family Invite Code</p>
                  <p className="text-lg font-mono font-bold tracking-widest text-[#0F172A]">{farm.inviteCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#007A55]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => void onRotateInvite()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Rotate
                </button>
              </div>

              {pendingRequests.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">Pending Join Requests</h3>
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                    {pendingRequests.map((req) => (
                      <div key={req.id} className="p-3 flex items-center justify-between gap-3">
                        <div className="text-sm">
                          <p className="font-medium text-[#0F172A]">{req.displayName}</p>
                          <p className="text-xs text-[#475569]">Used code {req.inviteCode}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={workerLimitReached}
                            onClick={() => void onApproveRequest(req)}
                            className="px-3 py-1 text-xs font-medium bg-[#006045] text-white rounded-md disabled:opacity-40 cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRejectRequest(req.uid)}
                            className="px-2.5 py-1 text-xs text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {workerLimitReached && (
                    <p className="text-xs text-[#D97706]">
                      Your plan's worker limit is reached. Paid plans are not available yet.
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">Active &amp; Revoked Workers</h3>
                {members.length === 0 ? (
                  <p className="text-xs text-[#475569]">No workers added yet. Share your invite code with a family member.</p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                    {members.map((m) => (
                      <div key={m.id} className="p-3 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-[#0F172A]">{m.displayName}</p>
                          <p className="text-xs text-[#475569] capitalize">
                            Worker · <span className={m.status === 'active' ? 'text-[#007A55]' : 'text-[#B91C1C]'}>{m.status}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={m.status !== 'active' && workerLimitReached}
                            onClick={() => void onToggleMemberStatus(m.uid, m.status === 'active' ? 'revoked' : 'active')}
                            className="px-2.5 py-1 text-xs border border-[#E2E8F0] rounded-md disabled:opacity-40 cursor-pointer"
                          >
                            {m.status === 'active' ? 'Revoke' : 'Restore'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRemoveMember(m.uid)}
                            className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                            aria-label="Remove worker"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onRenameFarm(farmNameInput);
                }}
                className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]"
              >
                <input
                  type="text"
                  maxLength={80}
                  value={farmNameInput}
                  onChange={(e) => setFarmNameInput(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#0F172A] text-white rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Rename Farm
                </button>
              </form>
            </>
          ) : (
            <div className="p-4 bg-[#ECFDF5] rounded-lg text-sm text-[#006045] flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">You are signed in as a Coop Worker</p>
                <p className="text-xs mt-0.5">
                  All records you submit are saved as pending until <strong>{farm.ownerName}</strong> verifies them permanent. Only the owner can delete entries or change plan settings.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Join Another Farm + Pending Audit */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setJoinMessage('');
              try {
                const msg = await onJoinByCode(joinCodeInput);
                setJoinMessage(msg);
                setJoinCodeInput('');
              } catch (err) {
                setJoinMessage(err instanceof Error ? err.message : 'Unable to send request.');
              }
            }}
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#006045]" />
              <h3 className="text-sm font-semibold font-display text-[#0F172A]">Join a Family Farm</h3>
            </div>
            <p className="text-xs text-[#475569]">Enter another owner&apos;s invite code to request worker access.</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="ABCD1234"
                maxLength={24}
                className="flex-1 px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg uppercase"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-[#006045] text-white rounded-lg cursor-pointer whitespace-nowrap"
              >
                Request Join
              </button>
            </div>
            {joinMessage && <p className="text-xs text-[#006045]">{joinMessage}</p>}
          </form>

          {/* Pending Verification Queue */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold font-display text-[#0F172A]">
              Pending Verification Queue ({pendingEntries.length})
            </h3>
            {pendingEntries.length === 0 ? (
              <p className="text-xs text-[#475569]">All worker entries are verified and up to date.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] max-h-60 overflow-y-auto">
                {pendingEntries.map((item) => (
                  <div key={`${item.type}-${item.id}`} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">{item.label}</p>
                      <p className="text-[11px] text-[#475569]">{item.by} · {item.date}</p>
                    </div>
                    {role === 'owner' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onVerifyItem(item.type, item.id)}
                          className="px-2 py-1 text-[11px] font-medium bg-[#006045] text-white rounded cursor-pointer"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.type, item.id)}
                          className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-bold font-display text-[#0F172A]">Account and data deletion</h2>
        {onRequestAccountDeletion && (
          <>
            <p className="text-xs text-[#475569]">
              Deleting your account also deletes farms you own and their records for all members.
              Contributions to other farms are anonymized. Personal information in notes on shared farms
              may require a separate support request. Cached and unsynced data may remain on your devices.
            </p>
            <button
              type="button"
              disabled={deletionBusy}
              onClick={async () => {
                if (!window.confirm('Delete your account and all farms you own for every member? This cannot be undone.')) return;
                setDeletionBusy(true);
                setDeletionError('');
                try {
                  await onRequestAccountDeletion();
                } catch (error) {
                  setDeletionError(error instanceof Error ? error.message : 'Unable to request account deletion.');
                } finally {
                  setDeletionBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-red-300 text-red-700 rounded-lg disabled:opacity-50"
            >
              {deletionBusy ? 'Submitting request...' : 'Delete my account'}
            </button>
            {deletionError && <p role="alert" className="text-xs text-red-700">{deletionError}</p>}
          </>
        )}
        <p className="text-xs text-[#475569]">
          Request deletion of your Feathers and Fluff account or data through QK Labs support. Submitting a request
          does not automatically delete your data.
        </p>
        <a
          href="https://qklabs.us/#contact"
          target={Capacitor.isNativePlatform() ? '_self' : '_blank'}
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"
        >
          Request account or data deletion
        </a>
      </div>

      {/* Subscription Plans */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold font-display text-[#0F172A]">Subscription Tiers</h2>
            <p className="text-xs text-[#475569]">
              Paid subscriptions are not available yet. Existing plan access remains unchanged.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(['free', 'plus', 'pro'] as PlanTier[]).map((tierId) => {
            const spec = PLAN_SPECS[tierId];
            const current = farm.plan === tierId;
            return (
              <div
                key={tierId}
                className={`rounded-xl p-5 border flex flex-col justify-between gap-5 ${
                  current ? 'border-[#006045] bg-[#F7FEF9]' : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-[#475569]">{spec.tagline}</p>
                    <h3 className="text-lg font-bold font-display text-[#0F172A]">{spec.name}</h3>
                  </div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                    ${spec.priceMonthly.toFixed(spec.priceMonthly === 0 ? 0 : 2)}
                    <span className="text-xs font-sans font-normal text-[#475569]"> / month</span>
                  </p>
                  <p className="text-xs text-[#475569]">
                    {spec.birdLimitLabel} · {spec.workerLimitLabel} · {spec.adsRemoved ? 'Ad-free' : 'Ad-supported'}
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#475569]">
                    {spec.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#006045] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {role === 'owner' ? (
                  <button
                    type="button"
                    disabled={current || tierId !== 'free' || busyPlan === tierId}
                    onClick={async () => {
                      setBusyPlan(tierId);
                      try {
                        await onSelectPlan(tierId);
                      } finally {
                        setBusyPlan(null);
                      }
                    }}
                    className={`w-full py-2 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:cursor-default ${
                      current
                        ? 'bg-[#ECFDF5] text-[#006045]'
                        : 'bg-[#006045] text-white hover:bg-[#007A55]'
                    }`}
                  >
                    {current ? 'Current Plan' : tierId !== 'free' ? 'Coming Soon' : busyPlan === tierId ? 'Updating...' : `Switch to ${spec.name}`}
                  </button>
                ) : (
                  <p className="text-xs text-[#475569] text-center">Managed by farm owner</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Export Data Center */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold font-display text-[#0F172A]">Export Data Logs</h2>
          <p className="text-xs text-[#475569]">Export farm settings, coops, birds, hutches, rabbits, litters and logs. Team access, accounts and restore are not included.</p>
          {!canExport && (
            <p role="status" className="text-xs text-[#B91C1C]">
              Exports are unavailable until all farm records have synced.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" disabled={!canExport} onClick={() => exportRabbitsCsv(rabbits, hutches)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"><Download className="w-3.5 h-3.5" /> Rabbits CSV</button>
          <button type="button" disabled={!canExport} onClick={() => exportLittersCsv(litters, hutches, rabbits)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC]"><Download className="w-3.5 h-3.5" /> Rabbit Litters CSV</button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => exportEggLogsCsv(eggLogs, coopNames)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Eggs CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => exportFeedLogsCsv(feedLogs, coopNames)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Feed CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => exportMeatLogsCsv(meatLogs, coopNames)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Meat CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => exportFlockCsv(birds, coopNames)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Flock Lineage CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => exportMaintenanceCsv(tasks, coopNames)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Maintenance CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() =>
              exportFarmRecordsJson({
                farm,
                coops,
                birds,
                hutches,
                rabbits,
                rabbitLitters: litters,
                eggLogs,
                feedLogs,
                meatLogs,
                maintenance: tasks,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Farm Records JSON
          </button>
        </div>
      </div>
    </div>
  );
}
