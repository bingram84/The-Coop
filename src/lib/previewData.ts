import {
  addDaysIso,
  todayIso,
  type Bird,
  type Coop,
  type EggLog,
  type Farm,
  type Hutch,
  type FeedLog,
  type MaintenanceTask,
  type MeatLog,
  type Rabbit,
  type RabbitLitter,
} from '../types';

export const PREVIEW_FARM: Farm = {
  id: 'preview_farm',
  ownerId: 'preview_owner',
  ownerName: 'Homestead Preview',
  name: 'Oak Ridge Homestead (Preview)',
  plan: 'free',
  birdLimit: 25,
  workerLimit: 2,
  inviteCode: 'PREVIEW8',
  lowFeedNotifyEnabled: true,
};

export const PREVIEW_COOPS: Coop[] = [
  {
    id: 'coop_layers_main',
    farmId: 'preview_farm',
    name: 'Layer Tractor',
    purpose: 'layer',
    capacity: 20,
    feedStockLbs: 18,
    feedCapacityLbs: 80,
    dailyFeedBurnLbs: 4.5,
    lowFeedThresholdPct: 25,
    notes: 'Mobile pasture tractor rotated every 4 days onto fresh clover.',
    createdBy: 'preview_owner',
    verificationStatus: 'verified',
  },
  {
    id: 'coop_broiler_barn',
    farmId: 'preview_farm',
    name: 'Broiler House',
    purpose: 'meat',
    capacity: 30,
    feedStockLbs: 92,
    feedCapacityLbs: 120,
    dailyFeedBurnLbs: 9.0,
    lowFeedThresholdPct: 25,
    notes: 'Dedicated meat batch pen separated for 20% finisher ration.',
    createdBy: 'preview_owner',
    verificationStatus: 'verified',
  },
  {
    id: 'coop_breeding_pen',
    farmId: 'preview_farm',
    name: 'Heritage Breeding Pen',
    purpose: 'breeding',
    capacity: 10,
    feedStockLbs: 42,
    feedCapacityLbs: 60,
    dailyFeedBurnLbs: 2.2,
    lowFeedThresholdPct: 25,
    notes: 'Isolated sire/dam pedigree pen for hatching egg collection.',
    createdBy: 'preview_owner',
    verificationStatus: 'verified',
  },
];

export const PREVIEW_BIRDS: Bird[] = [
  { id: 'bird_red_duke', farmId: 'preview_farm', coopId: 'coop_breeding_pen', name: 'Duke', tagId: 'BR-001', breed: 'Rhode Island Red', sex: 'rooster', purpose: 'breeding', status: 'active', hatchDate: '2024-03-14', weightLbs: 8.6, sireId: '', damId: '', notes: 'Foundation sire. Calm temperament, strong keel.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_penny', farmId: 'preview_farm', coopId: 'coop_breeding_pen', name: 'Penny', tagId: 'BR-002', breed: 'Barred Rock', sex: 'hen', purpose: 'dual', status: 'active', hatchDate: '2024-04-02', weightLbs: 6.4, sireId: '', damId: '', notes: 'Foundation dam. Consistent 5-6 eggs/week.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_copper', farmId: 'preview_farm', coopId: 'coop_layers_main', name: 'Copper', tagId: 'LY-011', breed: 'RIR x Barred Rock', sex: 'rooster', purpose: 'breeding', status: 'active', hatchDate: '2025-02-18', weightLbs: 8.1, sireId: 'bird_red_duke', damId: 'bird_penny', notes: 'F1 generation sire selected for pasture foraging.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_maple', farmId: 'preview_farm', coopId: 'coop_layers_main', name: 'Maple', tagId: 'LY-012', breed: 'Olive Egger', sex: 'hen', purpose: 'layer', status: 'active', hatchDate: '2025-02-20', weightLbs: 5.5, sireId: '', damId: '', notes: 'Lays speckled deep olive eggs.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_clover', farmId: 'preview_farm', coopId: 'coop_layers_main', name: 'Clover', tagId: 'LY-014', breed: 'RIR x Barred Rock', sex: 'hen', purpose: 'layer', status: 'active', hatchDate: '2025-02-18', weightLbs: 5.9, sireId: 'bird_red_duke', damId: 'bird_penny', notes: 'Daughter of Duke & Penny. Heavy winter layer.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_willow', farmId: 'preview_farm', coopId: 'coop_layers_main', name: 'Willow', tagId: 'LY-021', breed: 'Heritage Mix', sex: 'pullet', purpose: 'layer', status: 'active', hatchDate: '2026-06-11', weightLbs: 4.1, sireId: 'bird_copper', damId: 'bird_maple', notes: 'F2 pullet showing olive shell trait.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_atlas', farmId: 'preview_farm', coopId: 'coop_broiler_barn', name: 'Atlas', tagId: 'MT-004', breed: 'Cornish Cross', sex: 'cockerel', purpose: 'meat', status: 'active', hatchDate: '2026-10-28', weightLbs: 6.8, sireId: 'bird_copper', damId: 'bird_clover', notes: 'Fast-growing dual-purpose cockerel.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
  { id: 'bird_sorrel', farmId: 'preview_farm', coopId: 'coop_breeding_pen', name: 'Sorrel', tagId: 'BR-009', breed: 'Heritage Mix', sex: 'chick', purpose: 'breeding', status: 'active', hatchDate: '2026-11-15', weightLbs: 1.2, sireId: 'bird_copper', damId: 'bird_maple', notes: 'F2 chick retained for spring breeding.', createdBy: 'preview_owner', createdByName: 'Preview', verificationStatus: 'verified', verifiedBy: 'preview_owner' },
];

export function getPreviewData(): {
  farm: Farm;
  coops: Coop[];
  birds: Bird[];
  hutches: Hutch[];
  rabbits: Rabbit[];
  litters: RabbitLitter[];
  eggLogs: EggLog[];
  feedLogs: FeedLog[];
  meatLogs: MeatLog[];
  tasks: MaintenanceTask[];
} {
  const today = todayIso();
  const hutches: Hutch[] = [{ id: 'preview_hutch', farmId: 'preview_farm', name: 'Garden Hutch', notes: '', createdBy: 'preview_owner' }];
  const rabbits: Rabbit[] = [{
    id: 'preview_rabbit', farmId: 'preview_farm', hutchId: 'preview_hutch', name: 'Hazel',
    breed: 'Mixed', sex: 'doe', breedingStatus: 'has_litter', bredDate: addDaysIso(today, -42), notes: '',
    createdBy: 'preview_owner', createdByName: 'Sample Data', verificationStatus: 'verified', verifiedBy: 'preview_owner',
  }];
  const litters: RabbitLitter[] = [{
    id: 'preview_litter', farmId: 'preview_farm', hutchId: 'preview_hutch', damId: 'preview_rabbit', sireId: '',
    birthDate: addDaysIso(today, -14), kitCount: 5, targetAgeWeeks: 10, notes: 'Example only; choose your own target age.',
    createdBy: 'preview_owner', createdByName: 'Sample Data', verificationStatus: 'verified', verifiedBy: 'preview_owner',
  }];
  const birds: Bird[] = PREVIEW_BIRDS.map((b) =>
    b.id === 'bird_atlas' ? { ...b, slaughterDate: addDaysIso(today, 9) } : b
  );
  const eggCounts = [11, 13, 10, 14, 12, 15, 13];
  const eggLogs: EggLog[] = eggCounts.map((count, i) => ({
    id: `preview_egg_${i}`,
    farmId: 'preview_farm',
    coopId: i % 3 === 0 ? 'coop_breeding_pen' : 'coop_layers_main',
    count,
    crackedCount: i === 2 ? 1 : 0,
    date: addDaysIso(today, -(6 - i)),
    notes: i === 6 ? 'Morning basket collected before 9 AM.' : '',
    createdBy: 'preview_owner',
    createdByName: 'Sample Data',
    verificationStatus: 'verified',
    verifiedBy: 'preview_owner',
  }));

  const feedLogs: FeedLog[] = [
    {
      id: 'preview_feed_1',
      farmId: 'preview_farm',
      coopId: 'coop_broiler_barn',
      type: 'refill',
      amountLbs: 50,
      feedBrand: 'Organic Broiler 20%',
      costUsd: 29.5,
      date: addDaysIso(today, -3),
      notes: 'Two 25 lb bags topped off.',
      createdBy: 'preview_owner',
      createdByName: 'Sample Data',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
    {
      id: 'preview_feed_2',
      farmId: 'preview_farm',
      coopId: 'coop_layers_main',
      type: 'usage',
      amountLbs: 15,
      feedBrand: 'Layer Pellet 16%',
      costUsd: 0,
      date: addDaysIso(today, -1),
      notes: 'Weekly feeder consumption — running low!',
      createdBy: 'preview_owner',
      createdByName: 'Sample Data',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
  ];

  const meatLogs: MeatLog[] = [
    {
      id: 'preview_meat_1',
      farmId: 'preview_farm',
      coopId: 'coop_broiler_barn',
      birdId: '',
      birdName: 'Autumn Broiler Batch A',
      entryType: 'harvest',
      quantity: 4,
      liveWeightLbs: 31.2,
      dressedWeightLbs: 22.8,
      withdrawalCleared: true,
      date: addDaysIso(today, -10),
      notes: 'Clean chill down to 36°F, vacuum sealed.',
      createdBy: 'preview_owner',
      createdByName: 'Sample Data',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
    {
      id: 'preview_meat_2',
      farmId: 'preview_farm',
      coopId: 'coop_broiler_barn',
      birdId: 'bird_atlas',
      birdName: 'Atlas',
      entryType: 'weight_check',
      quantity: 1,
      liveWeightLbs: 6.8,
      dressedWeightLbs: 0,
      withdrawalCleared: true,
      date: addDaysIso(today, -2),
      notes: 'Week 7 weigh-in on pasture ration.',
      createdBy: 'preview_owner',
      createdByName: 'Sample Data',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
  ];

  const tasks: MaintenanceTask[] = [
    {
      id: 'preview_task_1',
      farmId: 'preview_farm',
      coopId: 'coop_layers_main',
      title: 'Move Layer Tractor to Fresh Pasture',
      category: 'cleaning',
      frequencyDays: 4,
      withdrawalDays: 0,
      nextDueDate: today,
      lastCompletedDate: addDaysIso(today, -4),
      lastCompletedBy: 'Sample Data',
      notes: 'Shift north paddock row.',
      createdBy: 'preview_owner',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
    {
      id: 'preview_task_2',
      farmId: 'preview_farm',
      coopId: 'coop_layers_main',
      title: 'Sanitize Nipple Waterers',
      category: 'water',
      frequencyDays: 7,
      withdrawalDays: 0,
      nextDueDate: addDaysIso(today, -1),
      lastCompletedDate: addDaysIso(today, -8),
      lastCompletedBy: 'Sample Data',
      notes: 'Scrub algae & flush lines.',
      createdBy: 'preview_owner',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
    {
      id: 'preview_task_3',
      farmId: 'preview_farm',
      coopId: 'coop_broiler_barn',
      title: 'Deep Pine Shavings Bedding Refresh',
      category: 'cleaning',
      frequencyDays: 14,
      withdrawalDays: 0,
      nextDueDate: addDaysIso(today, 3),
      lastCompletedDate: addDaysIso(today, -11),
      lastCompletedBy: 'Sample Data',
      notes: 'Spread 2 bales + hydrated lime under roosts.',
      createdBy: 'preview_owner',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
    {
      id: 'preview_task_4',
      farmId: 'preview_farm',
      coopId: 'coop_breeding_pen',
      title: 'Mite & Roost Inspection',
      category: 'health',
      frequencyDays: 14,
      withdrawalDays: 7,
      nextDueDate: addDaysIso(today, 6),
      lastCompletedDate: addDaysIso(today, -8),
      lastCompletedBy: 'Sample Data',
      notes: 'Check vent feathers & roost crevices at dusk.',
      createdBy: 'preview_owner',
      verificationStatus: 'verified',
      verifiedBy: 'preview_owner',
    },
  ];

  return {
    farm: PREVIEW_FARM,
    coops: PREVIEW_COOPS,
    birds,
    hutches,
    rabbits,
    litters,
    eggLogs,
    feedLogs,
    meatLogs,
    tasks,
  };
}
