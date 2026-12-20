import assert from 'node:assert/strict';
import test from 'node:test';
import { litterTargetDate } from './rabbitDates';

test('calculates the target from the chosen age across month, leap-year and year boundaries', () => {
  assert.equal(litterTargetDate('2024-02-20', 2), '2024-03-05');
  assert.equal(litterTargetDate('2026-12-30', 1), '2027-01-06');
});

test('does not silently invent a target for missing or invalid dates and ages', () => {
  assert.equal(litterTargetDate('2026-02-30', 8), null);
  assert.equal(litterTargetDate('', 8), null);
  assert.equal(litterTargetDate('2026-01-01', 0), null);
  assert.equal(litterTargetDate('2026-01-01', 2.5), null);
});
