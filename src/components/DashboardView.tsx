import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Bell, Check, Database, Egg, Plus, Trash2 } from 'lucide-react';
import {
  PLAN_SPECS,
  addDaysIso,
  daysRemainingFeed,
  daysUntilIso,
  feedPct,
  formatSlaughterCountdown,
  isLowFeed,
  todayIso,
  type Bird,
  type Coop,
  type EggLog,
  type Farm,
  type FeedLog,
  type Hutch,
  type MaintenanceTask,
  type MeatLog,
  type MemberRole,
  type NavSection,
  type Rabbit,
  type RabbitLitter,
} from '../types';
import type { NotificationStatus } from '../lib/notifications';
import { litterTargetDate } from '../lib/rabbitDates';

export function DashboardView({
  farm,
  role,
  coops,
  birds,
  eggLogs,
  feedLogs,
  meatLogs,
  tasks,
  hutches,
  rabbits,
  litters,
  selectedCoopId,
  notifStatus,
  onEnablePush,
  onSeedSample,
  seeding,
  onNavigate,
  onVerifyItem,
  onDeleteItem,
  onQuickLogEggs,
}: {
  farm: Farm;
  role: MemberRole;
  coops: Coop[];
  birds: Bird[];
  eggLogs: EggLog[];
  feedLogs: FeedLog[];
  meatLogs: MeatLog[];
  tasks: MaintenanceTask[];
  hutches: Hutch[];
  rabbits: Rabbit[];
  litters: RabbitLitter[];
  selectedCoopId: string;
  notifStatus: NotificationStatus;
  onEnablePush: () => void;
  onSeedSample: () => void;
  seeding: boolean;
  onNavigate: (section: NavSection) => void;
  onVerifyItem: (type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters', id: string) => void;
  onDeleteItem: (type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters', id: string) => void;
  onQuickLogEggs: (count: number) => void;
}) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const planSpec = PLAN_SPECS[farm.plan];
  const coopNames = useMemo(() => Object.fromEntries(coops.map((c) => [c.id, c.name])), [coops]);

  const filteredCoops = selectedCoopId === 'all' ? coops : coops.filter((c) => c.id === selectedCoopId);
  const verifiedBirds = birds.filter((b) => b.verificationStatus === 'verified');
  const filteredBirds = selectedCoopId === 'all' ? verifiedBirds : verifiedBirds.filter((b) => b.coopId === selectedCoopId);
  const filteredEggs = eggLogs.filter((l) => l.verificationStatus === 'verified' && (selectedCoopId === 'all' || l.coopId === selectedCoopId));
  const filteredMeat = meatLogs.filter((l) => l.verificationStatus === 'verified' && (selectedCoopId === 'all' || l.coopId === selectedCoopId));
  const filteredTasks = selectedCoopId === 'all' ? tasks : tasks.filter((t) => t.coopId === selectedCoopId);

  const activeBirds = filteredBirds.filter((b) => b.status === 'active' || b.status === 'broody' || b.status === 'quarantined').length;
  const totalActiveFarmBirds = verifiedBirds.filter((b) => b.status === 'active' || b.status === 'broody' || b.status === 'quarantined').length;
  const lowFeedCoops = filteredCoops.filter(isLowFeed);
  const today = todayIso();
  const overdueTasks = filteredTasks.filter((t) => t.nextDueDate <= today).length;
  const verifiedRabbits = rabbits.filter((rabbit) => rabbit.verificationStatus === 'verified');
  const verifiedLitters = litters.filter((litter) => litter.verificationStatus === 'verified');
  const recordedBabies = verifiedLitters.reduce((sum, litter) => sum + litter.kitCount, 0);
  const litterTargetDates = verifiedLitters
    .map((litter) => litterTargetDate(litter.birthDate, litter.targetAgeWeeks))
    .filter((date): date is string => date !== null)
    .sort();
  const nextLitterTarget = litterTargetDates.find((date) => date >= today);
  const pastLitterTargets = litterTargetDates.filter((date) => date < today).length;

  const eggsInRange = useMemo(() => {
    const start = addDaysIso(todayIso(), -(rangeDays - 1));
    return filteredEggs
      .filter((l) => l.date >= start)
      .reduce((sum, l) => sum + l.count, 0);
  }, [filteredEggs, rangeDays]);

  const dressedMeatTotal = useMemo(
    () =>
      filteredMeat
        .filter((l) => l.entryType === 'harvest')
        .reduce((sum, l) => sum + l.dressedWeightLbs, 0),
    [filteredMeat]
  );

  // Egg chart data
  const eggChartData = useMemo(() => {
    const result: Array<{ label: string; date: string; eggs: number; cracked: number }> = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const dt = addDaysIso(today, -i);
      const dayLogs = filteredEggs.filter((l) => l.date === dt);
      const label = dt.slice(5);
      result.push({
        label,
        date: dt,
        eggs: dayLogs.reduce((s, l) => s + l.count, 0),
        cracked: dayLogs.reduce((s, l) => s + l.crackedCount, 0),
      });
    }
    return result;
  }, [filteredEggs, rangeDays, today]);

  // Feed bar chart data
  const feedChartData = useMemo(
    () =>
      coops.map((c) => ({
        name: c.name.length > 14 ? `${c.name.slice(0, 14)}…` : c.name,
        fullName: c.name,
        pct: feedPct(c),
        lbs: c.feedStockLbs,
        threshold: c.lowFeedThresholdPct,
        low: isLowFeed(c),
      })),
    [coops]
  );

  // Meat harvest chart data
  const meatChartData = useMemo(() => {
    const byDate = new Map<string, { label: string; live: number; dressed: number }>();
    filteredMeat.forEach((m) => {
      const prev = byDate.get(m.date) || { label: m.date.slice(5), live: 0, dressed: 0 };
      prev.live += m.liveWeightLbs;
      prev.dressed += m.dressedWeightLbs;
      byDate.set(m.date, prev);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([, val]) => val);
  }, [filteredMeat]);

  // Pending verifications across all collections
  const pendingItems = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'birds' | 'eggLogs' | 'feedLogs' | 'meatLogs' | 'maintenance' | 'rabbits' | 'rabbitLitters';
      label: string;
      detail: string;
      by: string;
      date: string;
    }> = [];
    eggLogs
      .filter((l) => l.verificationStatus === 'pending')
      .forEach((l) =>
        items.push({
          id: l.id,
          type: 'eggLogs',
          label: `Egg Log (${l.count} eggs)`,
          detail: coopNames[l.coopId] || 'Coop',
          by: l.createdByName,
          date: l.date,
        })
      );
    feedLogs
      .filter((l) => l.verificationStatus === 'pending')
      .forEach((l) =>
        items.push({
          id: l.id,
          type: 'feedLogs',
          label: `Feed ${l.type === 'refill' ? '+' : '-'}${l.amountLbs} lbs`,
          detail: coopNames[l.coopId] || 'Coop',
          by: l.createdByName,
          date: l.date,
        })
      );
    meatLogs
      .filter((l) => l.verificationStatus === 'pending')
      .forEach((l) =>
        items.push({
          id: l.id,
          type: 'meatLogs',
          label: `Meat: ${l.birdName} (${l.dressedWeightLbs || l.liveWeightLbs} lbs)`,
          detail: coopNames[l.coopId] || 'Coop',
          by: l.createdByName,
          date: l.date,
        })
      );
    birds
      .filter((b) => b.verificationStatus === 'pending')
      .forEach((b) =>
        items.push({
          id: b.id,
          type: 'birds',
          label: `New Bird: ${b.name}`,
          detail: `${b.breed} · ${coopNames[b.coopId] || 'Coop'}`,
          by: b.createdByName,
          date: b.hatchDate || today,
        })
      );
    const hutchNames = Object.fromEntries(hutches.map((hutch) => [hutch.id, hutch.name]));
    rabbits
      .filter((rabbit) => rabbit.verificationStatus === 'pending')
      .forEach((rabbit) => items.push({
        id: rabbit.id,
        type: 'rabbits',
        label: `Rabbit: ${rabbit.name}`,
        detail: hutchNames[rabbit.hutchId] || 'Hutch removed',
        by: rabbit.createdByName,
        date: rabbit.bredDate,
      }));
    litters
      .filter((litter) => litter.verificationStatus === 'pending')
      .forEach((litter) => items.push({
        id: litter.id,
        type: 'rabbitLitters',
        label: `Litter: ${litter.kitCount} babies`,
        detail: hutchNames[litter.hutchId] || 'Hutch removed',
        by: litter.createdByName,
        date: litter.birthDate,
      }));
    tasks
      .filter((t) => t.verificationStatus === 'pending')
      .forEach((t) =>
        items.push({
          id: t.id,
          type: 'maintenance',
          label: `Task: ${t.title}`,
          detail: coopNames[t.coopId] || 'Coop',
          by: t.lastCompletedBy || 'Worker',
          date: t.lastCompletedDate || t.nextDueDate,
        })
      );
    return items;
  }, [eggLogs, feedLogs, meatLogs, birds, hutches, rabbits, litters, tasks, coopNames, today]);

  if (coops.length === 0 && hutches.length === 0 && rabbits.length === 0 && litters.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 max-w-3xl space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-3">
            <h2 className="text-2xl font-bold font-display text-[#0F172A]">Welcome to {farm.name}</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Start with a coop for your poultry or a hutch for your rabbits, or load a sample poultry homestead.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {role === 'owner' && (
                <>
                  <button
                    type="button"
                    onClick={onSeedSample}
                    disabled={seeding}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#006045] text-white rounded-lg hover:bg-[#007A55] disabled:opacity-60 cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    {seeding ? 'Loading Sample Data...' : 'Load Sample Homestead Data'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('rabbits')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add First Hutch
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('coops')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add First Coop
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="md:col-span-5 h-44 rounded-lg overflow-hidden bg-[#E2E8F0]">
            <img
              src={new URL('../assets/images/fresh_eggs_basket_1797787264453.jpg', import.meta.url).href}
              alt="Fresh farm eggs in wire basket"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Low-feed alert strip */}
      {lowFeedCoops.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#F5D0A9] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-[#78350F]">
                Low feed alert: {lowFeedCoops.map((c) => `${c.name} (${feedPct(c)}%, ${c.feedStockLbs} lbs)`).join(' · ')}
              </p>
              <p className="text-xs text-[#92400E] mt-0.5">
                Threshold reached. Refill silos soon to keep laying and broiler gain steady.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={onEnablePush}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#E5B887] text-[#78350F] rounded-lg hover:bg-[#FEF3E2] cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                Enable Browser Alerts
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('feed')}
              className="px-3 py-1.5 text-xs font-medium bg-[#D97706] text-white rounded-lg hover:bg-[#92400E] cursor-pointer whitespace-nowrap"
            >
              Log Refill
            </button>
          </div>
        </div>
      )}

      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold font-display text-[#0F172A]">Rabbits &amp; Hutches</h2>
            <p className="text-xs text-[#475569]">All hutches on this farm; not affected by the coop filter.</p>
          </div>
          <button type="button" onClick={() => onNavigate('rabbits')} className="text-xs font-medium text-[#006045] hover:underline cursor-pointer">
            Manage rabbits
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Rabbit records', value: verifiedRabbits.length },
            { label: 'Hutches', value: hutches.length },
            { label: 'Recorded litters', value: verifiedLitters.length },
            { label: 'Babies recorded', value: recordedBabies },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-lg bg-[#F8FAFC] p-3">
              <p className="text-xs text-[#475569]">{label}</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#0F172A]">{value}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#475569]">
          {verifiedRabbits.filter((rabbit) => rabbit.breedingStatus === 'bred').length} marked bred ·{' '}
          {verifiedRabbits.filter((rabbit) => rabbit.breedingStatus === 'has_litter').length} marked as having babies.
          Breeding status is updated manually.
        </p>
        <p className="text-xs text-[#475569]">
          {nextLitterTarget ? `Next recorded litter target date: ${nextLitterTarget}` : 'No upcoming litter target dates.'}
        </p>
        {pastLitterTargets > 0 && (
          <p className="text-xs text-[#92400E]">{pastLitterTargets} recorded litter target date{pastLitterTargets === 1 ? ' has' : 's have'} passed.</p>
        )}
        <p className="text-xs text-[#475569]">Baby totals are recorded litter counts, not a current inventory.</p>
      </section>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#475569]">Eggs ({rangeDays}d)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">{eggsInRange}</p>
          <button
            type="button"
            onClick={() => onQuickLogEggs(6)}
            className="text-xs text-[#006045] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Egg className="w-3.5 h-3.5" />
            Quick +6 eggs
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#475569]">Active Flock</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            {activeBirds}
            <span className="text-sm font-normal text-[#475569]">
              {' '}
              / {planSpec.birdLimit >= 999999 ? '∞' : planSpec.birdLimit}
            </span>
          </p>
          <p className="text-xs text-[#475569] tabular-nums">
            {totalActiveFarmBirds} total across {coops.length} coop{coops.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#475569]">Dressed Meat Logged</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            {dressedMeatTotal.toFixed(1)} <span className="text-sm font-normal text-[#475569]">lbs</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate('meat')}
            className="text-xs text-[#006045] hover:underline font-medium cursor-pointer"
          >
            Open meat logs
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#475569]">Due / Pending Review</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            {overdueTasks}
            <span className="text-sm font-normal text-[#475569]"> due · {pendingItems.length} pending</span>
          </p>
          <button
            type="button"
            onClick={() => onNavigate(pendingItems.length > 0 && role === 'owner' ? 'team' : 'schedule')}
            className="text-xs text-[#006045] hover:underline font-medium cursor-pointer"
          >
            {pendingItems.length > 0 && role === 'owner' ? 'Review worker entries' : 'Open schedules'}
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Egg Trend */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold font-display text-[#0F172A]">Egg Production Trend</h2>
              <p className="text-xs text-[#475569]">Daily eggs gathered across selected coops</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] rounded-lg">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRangeDays(d)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    rangeDays === d ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={eggChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="eggFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#006045" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#006045" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="eggs" name="Eggs" stroke="#006045" strokeWidth={2} fill="url(#eggFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Feed Stock Levels */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold font-display text-[#0F172A]">Feed Levels by Coop</h2>
            <p className="text-xs text-[#475569]">Percent capacity remaining (red line = 25% warning)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={feedChartData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <YAxis type="category" dataKey="name" width={108} tick={{ fontSize: 11, fill: '#0F172A' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown, _name: unknown, props: { payload?: { lbs?: number; fullName?: string } }) => [
                    `${value}% (${props.payload?.lbs ?? 0} lbs)`,
                    props.payload?.fullName || 'Feed',
                  ]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <ReferenceLine x={25} stroke="#D97706" strokeDasharray="4 4" />
                <Bar dataKey="pct" radius={[0, 4, 4, 0]} barSize={22}>
                  {feedChartData.map((entry, i) => (
                    <Cell key={i} fill={entry.low ? '#D97706' : '#006045'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Meat Production + Coop Summary / Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold font-display text-[#0F172A]">Meat Harvest &amp; Weight Logs</h2>
              <p className="text-xs text-[#475569]">Live weight vs. dressed yield (lbs)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('meat')}
              className="text-xs font-medium text-[#006045] hover:underline cursor-pointer"
            >
              Manage meat logs
            </button>
          </div>
          {meatChartData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-[#475569] bg-[#F8FAFC] rounded-lg">
              No meat harvests or weigh-ins recorded yet.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={meatChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  <Bar dataKey="live" name="Live lbs" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="dressed" name="Dressed lbs" fill="#006045" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Coop Health Table OR Pending Queue */}
        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold font-display text-[#0F172A]">
              {pendingItems.length > 0 && role === 'owner' ? 'Pending Worker Verifications' : 'Separated Coops Overview'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(pendingItems.length > 0 && role === 'owner' ? 'team' : 'coops')}
              className="text-xs font-medium text-[#006045] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {pendingItems.length > 0 && role === 'owner' ? (
            <div className="divide-y divide-[#E2E8F0]">
              {pendingItems.slice(0, 5).map((item) => (
                <div key={`${item.type}-${item.id}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{item.label}</p>
                    <p className="text-xs text-[#475569] truncate">
                      {item.detail} · by {item.by}{item.date ? ` · ${item.date}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onVerifyItem(item.type, item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#006045] text-white rounded-md hover:bg-[#007A55] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.type, item.id)}
                      className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                      aria-label="Delete pending entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {coops.map((c) => {
                const coopActiveBirds = verifiedBirds.filter((b) => b.coopId === c.id && b.status !== 'harvested' && b.status !== 'sold' && b.status !== 'deceased');
                const count = coopActiveBirds.length;
                const nextSlaughter = coopActiveBirds
                  .map((b) => b.slaughterDate || '')
                  .filter(Boolean)
                  .sort()[0];
                const slaughterDays = nextSlaughter ? daysUntilIso(nextSlaughter) : null;
                const pct = feedPct(c);
                const daysLeft = daysRemainingFeed(c);
                const low = isLowFeed(c);
                return (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{c.name}</p>
                      <p className="text-xs text-[#475569] capitalize">
                        {c.purpose} · <span className="tabular-nums">{count}/{c.capacity} birds</span>
                      </p>
                      {nextSlaughter && (
                        <p className={`text-[11px] font-mono tabular-nums ${
                          slaughterDays !== null && slaughterDays < 0
                            ? 'text-[#B91C1C]'
                            : slaughterDays !== null && slaughterDays <= 7
                              ? 'text-[#D97706]'
                              : 'text-[#006045]'
                        }`}>
                          Next slaughter: {nextSlaughter} ({formatSlaughterCountdown(nextSlaughter)})
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-mono tabular-nums font-medium ${low ? 'text-[#D97706]' : 'text-[#007A55]'}`}>
                        {pct}% feed {low ? '(Low)' : ''}
                      </p>
                      <p className="text-xs text-[#475569] tabular-nums">
                        {c.feedStockLbs} lbs{daysLeft !== null ? ` · ~${daysLeft}d left` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
