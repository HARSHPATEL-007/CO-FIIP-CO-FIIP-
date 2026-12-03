import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPerformAction,
  evaluateBestExecution,
  evaluateLimitBreachState,
  validateMandateRules,
} from './compliance';
import { SEED_COUNTERPARTIES, SEED_MANDATES, SEED_ORDERS, SEED_RISK_EXCEPTIONS, SEED_RISK_LIMITS } from './seedData';
import { UserRole } from './types';

test('validateMandateRules accepts valid seed mandate without errors', () => {
  const errs = validateMandateRules(SEED_MANDATES[0].rules);
  assert.equal(errs.length, 0);
});

test('validateMandateRules flags conflicting duration and quality/yield constraints', () => {
  const badRules = {
    ...SEED_MANDATES[0].rules,
    durationMinYears: 8.5,
    durationMaxYears: 5.0,
    minAvgRating: 'AA' as const,
    maxHighYieldPct: 0,
    minYieldTargetPct: 8.5,
  };
  const errs = validateMandateRules(badRules);
  assert.ok(errs.some((e) => e.field === 'durationMinYears'));
  assert.ok(errs.some((e) => e.field === 'minYieldTargetPct'));
});

test('canPerformAction enforces PRD segregation of duties', () => {
  // Credit analyst cannot promote or route trades
  assert.equal(canPerformAction(UserRole.CreditAnalyst, 'PROMOTE_TRADE').allowed, false);
  assert.equal(canPerformAction(UserRole.CreditAnalyst, 'ROUTE_AND_FILL_ORDER').allowed, false);
  // PM cannot override hard compliance limits
  assert.equal(canPerformAction(UserRole.PortfolioManager, 'OVERRIDE_HARD_BREACH').allowed, false);
  // Compliance officer can override hard breach / approve client report, but cannot promote trade
  assert.equal(canPerformAction(UserRole.ComplianceOfficer, 'OVERRIDE_HARD_BREACH').allowed, true);
  assert.equal(canPerformAction(UserRole.ComplianceOfficer, 'APPROVE_CLIENT_REPORT').allowed, true);
  assert.equal(canPerformAction(UserRole.ComplianceOfficer, 'PROMOTE_TRADE').allowed, false);
  // Risk manager cannot self-approve own raised exception
  assert.equal(
    canPerformAction(UserRole.RiskManager, 'APPROVE_RISK_EXCEPTION', { raisedByRole: UserRole.RiskManager }).allowed,
    false
  );
  assert.equal(
    canPerformAction(UserRole.RiskManager, 'APPROVE_RISK_EXCEPTION', { raisedByRole: UserRole.PortfolioManager }).allowed,
    true
  );
  // Data Engineer can approve data releases, but CANNOT approve AI business use cases
  assert.equal(canPerformAction(UserRole.DataEngineer, 'APPROVE_DATA_RELEASE').allowed, true);
  assert.equal(canPerformAction(UserRole.DataEngineer, 'APPROVE_AI_USE_CASE', { isHighRiskModel: false }).allowed, false);
  assert.equal(canPerformAction(UserRole.DataEngineer, 'APPROVE_HIGH_RISK_AI_MODEL', { isHighRiskModel: true }).allowed, false);
  // AI/Model owner can propose changes and approve non-high-risk models, but CANNOT self-approve high-risk AI model
  assert.equal(canPerformAction(UserRole.AIModelOwner, 'PROPOSE_MODEL_CHANGE').allowed, true);
  assert.equal(
    canPerformAction(UserRole.AIModelOwner, 'APPROVE_HIGH_RISK_AI_MODEL', { isHighRiskModel: true }).allowed,
    false
  );
  assert.equal(
    canPerformAction(UserRole.AIModelOwner, 'APPROVE_AI_USE_CASE', { isHighRiskModel: false }).allowed,
    true
  );
  // Client Service can respond to client inquiries, but cannot trade or distribute reports without Compliance
  assert.equal(canPerformAction(UserRole.ClientService, 'RESPOND_CLIENT_INQUIRY').allowed, true);
  assert.equal(canPerformAction(UserRole.ClientService, 'PROMOTE_TRADE').allowed, false);
  assert.equal(canPerformAction(UserRole.ClientService, 'APPROVE_CLIENT_REPORT').allowed, false);
  // Compliance surveillance & operational risk permissions
  assert.equal(canPerformAction(UserRole.Trader, 'MANAGE_COMPLIANCE_SURVEILLANCE').allowed, false);
  assert.equal(canPerformAction(UserRole.ComplianceOfficer, 'MANAGE_COMPLIANCE_SURVEILLANCE').allowed, true);
  assert.equal(canPerformAction(UserRole.Operations, 'MANAGE_OPERATIONAL_RISK').allowed, true);
  assert.equal(canPerformAction(UserRole.CreditAnalyst, 'LOG_CREDIT_EVENT').allowed, true);
  assert.equal(canPerformAction(UserRole.Trader, 'LOG_CREDIT_EVENT').allowed, false);
});

test('evaluateBestExecution verifies competing quotes and counterparty limits (TR-07)', () => {
  const filledOrder = SEED_ORDERS.find((o) => o.id === 'ORD-2026-4415')!;
  const res = evaluateBestExecution(filledOrder, SEED_COUNTERPARTIES);
  assert.equal(res.compliant, true);
  assert.equal(res.verdict, 'Pass');
  assert.equal(res.quoteCount, 3);

  const missingQuotes = { ...filledOrder, rfqQuotes: [], executionChannel: 'Electronic RFQ' as const };
  const badRes = evaluateBestExecution(missingQuotes, SEED_COUNTERPARTIES);
  assert.equal(badRes.compliant, false);
  assert.equal(badRes.verdict, 'Review Required');
});

test('evaluateLimitBreachState detects Repeated Breach when multiple exceptions recur on a limit (ER-04)', () => {
  const concLimit = SEED_RISK_LIMITS.find((l) => l.id === 'LIM-CON-01')!;
  assert.equal(evaluateLimitBreachState(concLimit, SEED_RISK_EXCEPTIONS), 'Warning');

  const repeatedExceptions = [
    ...SEED_RISK_EXCEPTIONS,
    {
      ...SEED_RISK_EXCEPTIONS[0],
      id: 'EXC-2026-08',
      status: 'Remediated' as const,
      raisedAt: '2026-10-12 10:00 UTC',
    },
  ];
  assert.equal(evaluateLimitBreachState(concLimit, repeatedExceptions), 'Repeated Breach');
});

test('canPerformAction enforces client governance and marketing/conduct approval segregation', () => {
  assert.equal(canPerformAction(UserRole.ClientService, 'MANAGE_CLIENT_GOVERNANCE').allowed, true);
  assert.equal(canPerformAction(UserRole.Trader, 'MANAGE_CLIENT_GOVERNANCE').allowed, false);

  assert.equal(canPerformAction(UserRole.ComplianceOfficer, 'REVIEW_MARKETING_AND_CONDUCT').allowed, true);
  assert.equal(canPerformAction(UserRole.Executive, 'REVIEW_MARKETING_AND_CONDUCT').allowed, true);
  assert.equal(canPerformAction(UserRole.PortfolioManager, 'REVIEW_MARKETING_AND_CONDUCT').allowed, false);
  assert.equal(canPerformAction(UserRole.ClientService, 'REVIEW_MARKETING_AND_CONDUCT').allowed, false);
});

test('canPerformAction enforces watchlist, API gateway, and FT-01..FT-10 feature governance permissions', () => {
  assert.equal(canPerformAction(UserRole.CreditAnalyst, 'MANAGE_WATCHLIST').allowed, true);
  assert.equal(canPerformAction(UserRole.Trader, 'MANAGE_WATCHLIST').allowed, false);

  assert.equal(canPerformAction(UserRole.DataEngineer, 'MANAGE_API_PLATFORM').allowed, true);
  assert.equal(canPerformAction(UserRole.PortfolioManager, 'MANAGE_API_PLATFORM').allowed, false);

  assert.equal(canPerformAction(UserRole.Executive, 'MANAGE_FEATURE_RELEASE').allowed, true);
  assert.equal(canPerformAction(UserRole.RiskManager, 'MANAGE_FEATURE_RELEASE').allowed, true);
  assert.equal(canPerformAction(UserRole.Trader, 'MANAGE_FEATURE_RELEASE').allowed, false);
});



