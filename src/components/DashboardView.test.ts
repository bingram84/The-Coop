import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPreviewData } from '../lib/previewData';
import { addDaysIso, todayIso } from '../types';
import { DashboardView } from './DashboardView';

function dashboardProps() {
  const data = getPreviewData();
  return {
    ...data,
    role: 'owner' as const,
    selectedCoopId: 'all',
    notifStatus: 'default' as const,
    onEnablePush: () => {},
    onSeedSample: () => {},
    seeding: false,
    onNavigate: () => {},
    onVerifyItem: () => {},
    onDeleteItem: () => {},
    onQuickLogEggs: () => {},
  };
}

test('pending worker entries do not change dashboard production and flock totals', () => {
  const props = dashboardProps();
  const data = getPreviewData();
  const baseline = renderToStaticMarkup(createElement(DashboardView, props));
  const withPending = renderToStaticMarkup(createElement(DashboardView, {
    ...props,
    birds: [...data.birds, { ...data.birds[0], id: 'pending-bird', verificationStatus: 'pending' as const }],
    eggLogs: [...data.eggLogs, { ...data.eggLogs[0], id: 'pending-eggs', count: 999, verificationStatus: 'pending' as const }],
    meatLogs: [...data.meatLogs, { ...data.meatLogs[0], id: 'pending-meat', dressedWeightLbs: 999, verificationStatus: 'pending' as const }],
  }));
  for (const label of ['Eggs \\(7d\\)', 'Active Flock', 'Dressed Meat Logged']) {
    const pattern = new RegExp(`${label}<\\/p>\\s*<p[^>]*>([\\s\\S]*?)<\\/p>`);
    const baselineValue = baseline.match(pattern)?.[1];
    assert.ok(baselineValue, `Missing dashboard value for ${label}`);
    assert.equal(withPending.match(pattern)?.[1], baselineValue);
  }
  assert.match(withPending, /3 pending/);
});

test('rabbit dashboard summarizes verified farm-wide records and includes pending entries in review', () => {
  const props = dashboardProps();
  const targetDate = addDaysIso(todayIso(), 56);
  const html = renderToStaticMarkup(createElement(DashboardView, {
    ...props,
    selectedCoopId: props.coops[0].id,
    rabbits: [...props.rabbits, { ...props.rabbits[0], id: 'pending-rabbit', name: 'Pending rabbit', verificationStatus: 'pending' as const }],
    litters: [...props.litters, { ...props.litters[0], id: 'pending-litter', kitCount: 99, verificationStatus: 'pending' as const }],
  }));
  for (const [label, value] of [['Rabbit records', '1'], ['Hutches', '1'], ['Recorded litters', '1'], ['Babies recorded', '5']]) {
    assert.match(html, new RegExp(`${label}<\\/p>\\s*<p[^>]*>${value}<\\/p>`));
  }
  assert.match(html, new RegExp(`Next recorded litter target date: ${targetDate}`));
  assert.match(html, /2 pending/);
  assert.match(html, /Rabbit: Pending rabbit/);
  assert.match(html, /Litter: 99 babies/);
  assert.match(html, /not affected by the coop filter/);
});

test('rabbit-only farms show their records and empty farms can start with a hutch', () => {
  const props = dashboardProps();
  const rabbitOnly = renderToStaticMarkup(createElement(DashboardView, { ...props, coops: [], birds: [] }));
  assert.match(rabbitOnly, /Rabbit records/);
  assert.match(rabbitOnly, /Babies recorded/);

  const empty = renderToStaticMarkup(createElement(DashboardView, {
    ...props, coops: [], birds: [], hutches: [], rabbits: [], litters: [],
  }));
  assert.match(empty, /Add First Hutch/);
  assert.match(empty, /Add First Coop/);
});

test('past litter dates remain visible without counting pending targets', () => {
  const props = dashboardProps();
  const oldLitter = { ...props.litters[0], birthDate: addDaysIso(todayIso(), -100) };
  const pendingLitter = { ...props.litters[0], id: 'pending', birthDate: addDaysIso(todayIso(), -100), verificationStatus: 'pending' as const };
  const html = renderToStaticMarkup(createElement(DashboardView, { ...props, litters: [oldLitter, pendingLitter] }));
  assert.match(html, /No upcoming litter target dates/);
  assert.match(html, /1 recorded litter target date has passed/);
});
