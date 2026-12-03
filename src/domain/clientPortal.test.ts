import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientHoldingsRows,
  buildCouponSchedule,
  evaluateCustomerMandateStanding,
} from './clientPortal';
import { calculatePortfolioMetrics } from './analytics';
import {
  SEED_MANDATES,
  SEED_PORTFOLIOS,
  SEED_POSITIONS,
  SEED_SECURITIES,
} from './seedData';

const corePortfolio = SEED_PORTFOLIOS[0];
const coreMandate = SEED_MANDATES[0];

test('buildClientHoldingsRows returns sorted holdings with weights summing under 100% plus cash', () => {
  const rows = buildClientHoldingsRows(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  assert.ok(rows.length >= 10, 'Core portfolio should have all invested holdings');
  assert.ok(rows[0].marketValueUsdM >= rows[1].marketValueUsdM, 'Sorted descending by market value');
  const totalWeight = rows.reduce((s, r) => s + r.weightPct, 0);
  assert.ok(totalWeight > 90 && totalWeight < 98, 'Invested weight + ~4% cash = 100%');
});

test('buildCouponSchedule produces 4 quarterly coupon & cash projections', () => {
  const schedule = buildCouponSchedule(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  assert.equal(schedule.length, 4);
  for (const q of schedule) {
    assert.ok(q.couponIncomeUsdM > 3.5, 'Quarterly bond coupon should exceed $3.5M on ~$435M bonds');
    assert.equal(Number((q.couponIncomeUsdM + q.tBillIncomeUsdM).toFixed(2)), q.totalIncomeUsdM);
  }
});

test('evaluateCustomerMandateStanding flags JPM concentration as Watch and duration as In Compliance', () => {
  const metrics = calculatePortfolioMetrics(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  const standing = evaluateCustomerMandateStanding(metrics, coreMandate);
  const dur = standing.find((s) => s.ruleLabel === 'Portfolio Duration Band');
  const peakCorp = standing.find((s) => s.ruleLabel === 'Peak Corporate Issuer Concentration');
  assert.equal(dur?.standing, 'In Compliance');
  assert.equal(peakCorp?.standing, 'Watch');
});
