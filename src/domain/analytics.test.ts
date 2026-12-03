import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCashFlowForecast,
  calculateCreditExposureSummary,
  calculateDerivativesHedgeOverlay,
  calculateDqRuleMatrixSummary,
  calculateLdiFundedStatusSensitivity,
  calculateLiquidityStress,
  calculateMultiMethodVarAndCarry,
  calculateMultiStrategyConsolidation,
  calculatePlatformKpis,
  calculatePortfolioMetrics,
  calculatePortfolioRiskFactors,
  calculateSecurityLiquidityFactors,
  calculateSecurityStressContributions,
  evaluateProductSuitability,
  evaluateTradeSizeFeasibility,
  generateCreditAlerts,
  runMultiAccountOptimization,
  runStressScenario,
  screenFixedIncomeSecurities,
  simulateWhatIfTrade,
  solveReverseStressTest,
} from './analytics';
import {
  SEED_AI_PROMPT_LOGS,
  SEED_CLIENT_COMPLAINTS,
  SEED_CLIENT_REPORTS,
  SEED_DATA_ISSUES,
  SEED_DATA_SOURCES,
  SEED_DERIVATIVE_OVERLAYS,
  SEED_ISSUERS,
  SEED_MANDATES,
  SEED_ORDERS,
  SEED_PORTFOLIOS,
  SEED_POSITIONS,
  SEED_PRODUCT_SHELF,
  SEED_RISK_EXCEPTIONS,
  SEED_SECURITIES,
  SEED_STRESS_SCENARIOS,
  SEED_TRADE_BREAKS,
  SEED_WATCHLIST,
} from './seedData';

const corePortfolio = SEED_PORTFOLIOS[0];
const coreMandate = SEED_MANDATES[0];

test('calculatePortfolioMetrics computes deterministic NAV, duration, and rating for Core Portfolio', () => {
  const metrics = calculatePortfolioMetrics(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  assert.ok(metrics.totalNavUsdM > 430 && metrics.totalNavUsdM < 470, 'NAV should be ~$450M');
  assert.ok(metrics.effectiveDuration > 4.8 && metrics.effectiveDuration < 6.8, 'Duration should sit within mandate');
  assert.ok(metrics.highYieldPct > 0.5 && metrics.highYieldPct < 2.5, 'Seed HY sleeve is ~1.2%');
  const krdSum =
    metrics.keyRateDurations.y2 +
    metrics.keyRateDurations.y5 +
    metrics.keyRateDurations.y10 +
    metrics.keyRateDurations.y30;
  assert.ok(Math.abs(krdSum - metrics.effectiveDuration) < 0.05, 'KRD sum should match effective duration');
});

test('simulateWhatIfTrade blocks restricted security buy with HARD_BREACH', () => {
  const sim = simulateWhatIfTrade(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, coreMandate, {
    portfolioId: corePortfolio.id,
    securityId: 'sec-16', // Meridian Petrochem (Restricted)
    side: 'BUY',
    parUsdM: 4,
    rationale: 'Attempted restricted buy',
  });
  assert.equal(sim.complianceCheck.status, 'HARD_BREACH');
  assert.ok(
    sim.complianceCheck.violations.some((v) => v.ruleId === 'CM-02-SEC' || v.ruleId === 'CM-02-ISS'),
    'Must trigger restricted security/issuer violation'
  );
});

test('simulateWhatIfTrade passes compliant US Treasury buy and increases duration', () => {
  const sim = simulateWhatIfTrade(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, coreMandate, {
    portfolioId: corePortfolio.id,
    securityId: 'sec-03', // UST 10Y
    side: 'BUY',
    parUsdM: 5,
    rationale: 'Extend duration slightly',
  });
  assert.equal(sim.complianceCheck.status, 'PASS');
  assert.ok(sim.after.effectiveDuration > sim.before.effectiveDuration);
  assert.ok(sim.after.cashUsdM < sim.before.cashUsdM);
});

test('runStressScenario produces negative P&L for parallel +100bps shock proportional to duration', () => {
  const scenario = SEED_STRESS_SCENARIOS[0]; // +100 bps parallel
  const result = runStressScenario(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, scenario);
  assert.ok(result.pnlUsdM < -15, 'Should lose more than $15M on ~$450M @ ~5.7y dur');
  assert.ok(result.pnlPct < -3.5 && result.pnlPct > -7.5, 'Loss % should reflect ~5.7% duration + spread');
  assert.ok(result.triggeredBreaches.length > 0, 'Should trigger drawdown alert at -3.5%');
});

test('solveReverseStressTest finds minimum rate and spread shocks breaching target loss', () => {
  const rev = solveReverseStressTest(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, 4.0);
  assert.ok(rev.minParallelRateShockBps > 40 && rev.minParallelRateShockBps < 150);
  assert.ok(rev.minSpreadWideningBps > 60 && rev.minSpreadWideningBps < 300);
  assert.ok(rev.achievedLossPct >= 3.5);
});

test('calculateLiquidityStress computes T+5 coverage and fire-sale loss under 20% redemption', () => {
  const liq = calculateLiquidityStress(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, 20);
  assert.equal(liq.status, 'Nominal');
  assert.ok(liq.t5CoverageRatio > 2.0, 'Core sovereign/MBS portfolio has high T+5 liquidity');
  assert.ok(liq.estimatedFireSaleLossUsdM > 0);
});

test('runMultiAccountOptimization generates compliant proposals across multiple accounts and tracks LDI funded ratio', () => {
  const opt = runMultiAccountOptimization(
    SEED_PORTFOLIOS,
    SEED_MANDATES,
    SEED_POSITIONS,
    SEED_SECURITIES,
    'Duration & LDI Matching'
  );
  assert.equal(opt.proposals.length, 2);
  assert.ok(opt.modelVersion.includes('Optimizer'));
  assert.ok(opt.proposals.every((p) => p.complianceStatus !== 'HARD_BREACH'));
  const ldiProposal = opt.proposals.find((p) => p.portfolioId === 'port-02');
  assert.ok(ldiProposal && typeof ldiProposal.afterFundedRatioPct === 'number');
});

test('calculateSecurityStressContributions breaks down portfolio stress P&L to individual securities', () => {
  const rows = calculateSecurityStressContributions(
    corePortfolio,
    SEED_POSITIONS,
    SEED_SECURITIES,
    SEED_STRESS_SCENARIOS[0]
  );
  assert.ok(rows.length >= 10);
  assert.ok(rows[0].pnlUsdM < 0);
});

test('calculatePortfolioRiskFactors computes volatility, duration beta, and factor sensitivities (RM-02)', () => {
  const factors = calculatePortfolioRiskFactors(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  assert.ok(factors.annualVolPct > 2.0 && factors.annualVolPct < 10.0);
  assert.ok(factors.durationBeta > 0.5 && factors.durationBeta < 1.5);
  assert.equal(factors.factors.length, 5);
  assert.ok(factors.factors[0].sensitivityUsdMPer100bps < 0);
});

test('calculateCreditExposureSummary aggregates obligors, ratings, countries, maturity, seniority, and expected loss (CR-01 / CR-03)', () => {
  const credit = calculateCreditExposureSummary(
    corePortfolio,
    SEED_POSITIONS,
    SEED_SECURITIES,
    SEED_ISSUERS,
    SEED_STRESS_SCENARIOS[1]
  );
  assert.ok(credit.totalExpectedLossUsdM > 0);
  assert.ok(credit.totalStressedCreditLossUsdM > credit.totalExpectedLossUsdM);
  assert.ok(credit.byDimension.obligorGroup.length >= 5);
  assert.ok(credit.byDimension.country.length >= 1);
  assert.ok(credit.byDimension.maturityBucket.length >= 3);
  assert.ok(credit.byDimension.seniority.length >= 2);
});

test('calculateCashFlowForecast reflects pending OMS orders, client flows, and margin calls (PC-05)', () => {
  const baseline = calculateCashFlowForecast(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, SEED_ORDERS, {
    clientFlowUsdM: 0,
    marginCallUsdM: 0,
  });
  const stressed = calculateCashFlowForecast(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, SEED_ORDERS, {
    clientFlowUsdM: -8.0,
    marginCallUsdM: 2.5,
  });
  assert.equal(baseline.length, 5);
  assert.ok(baseline[1].outflowsUsdM > 0, 'Pending BUY order ORD-2026-4418 should create T+2 cash outflow');
  assert.ok(stressed[0].outflowsUsdM >= 10.5);
  assert.ok(stressed[0].cumulativeLiquidityUsdM < baseline[0].cumulativeLiquidityUsdM);
});

test('calculateLdiFundedStatusSensitivity models funded ratio across -100 to +100 bps curve shifts (PC-07)', () => {
  const ldiMetrics = calculatePortfolioMetrics(SEED_PORTFOLIOS[1], SEED_POSITIONS, SEED_SECURITIES);
  const res = calculateLdiFundedStatusSensitivity(ldiMetrics, SEED_MANDATES[1]);
  assert.equal(res.shocks.length, 5);
  assert.ok(res.baseFundedRatioPct > 90 && res.baseFundedRatioPct < 105);
  const shockZero = res.shocks.find((s) => s.shockBps === 0);
  assert.ok(shockZero && Math.abs(shockZero.fundedRatioPct - res.baseFundedRatioPct) < 0.05);
});

test('generateCreditAlerts triggers critical watchlist & leverage alerts dynamically (CR-05)', () => {
  const alerts = generateCreditAlerts(corePortfolio, SEED_POSITIONS, SEED_SECURITIES, SEED_ISSUERS);
  assert.ok(alerts.some((a) => a.issuerId === 'iss-10' && a.severity === 'Critical'));
  assert.ok(alerts.some((a) => a.triggerType === 'Leverage Threshold'));
});

test('calculateSecurityLiquidityFactors decomposes volume, turnover, bid-ask, and horizon buckets (LQ-01)', () => {
  const rows = calculateSecurityLiquidityFactors(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  assert.ok(rows.length >= 10);
  assert.ok(rows[0].liquidityScore <= rows[rows.length - 1].liquidityScore);
  assert.ok(rows.every((r) => r.turnoverRatioPct > 0 && r.dealerQuotesCount >= 2));
});

test('calculatePlatformKpis aggregates live metrics across risk, data, AI, and reporting (Sec. 12)', () => {
  const metrics = calculatePortfolioMetrics(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  const kpis = calculatePlatformKpis({
    metrics,
    mandate: coreMandate,
    exceptions: SEED_RISK_EXCEPTIONS,
    repeatedBreachCount: 0,
    stressScenariosCount: SEED_STRESS_SCENARIOS.length,
    t5LiquidityCoverageX: 3.42,
    dataSources: SEED_DATA_SOURCES,
    orders: SEED_ORDERS,
    tradeBreaks: SEED_TRADE_BREAKS,
    aiLogs: SEED_AI_PROMPT_LOGS,
    clientReports: SEED_CLIENT_REPORTS,
    complaints: SEED_CLIENT_COMPLAINTS,
  });
  assert.equal(kpis.activeTrackingErrorBps, metrics.trackingErrorBps);
  assert.ok(kpis.avgDataQualityPct > 99);
  assert.equal(kpis.stressCompletionPct, 100);
});

test('evaluateProductSuitability matches shelf products by segment, horizon, liquidity, and tax profile (CL-04)', () => {
  const retailResults = evaluateProductSuitability(
    {
      clientSegment: 'Retail',
      riskTolerance: 'Conservative',
      horizonYears: 4,
      liquidityNeed: 'High (T+1)',
      incomeNeed: 'Balanced Income',
      taxExemptPreferred: true,
      maxConcentrationCapPct: 5,
      regulatoryJurisdiction: 'United States',
    },
    SEED_PRODUCT_SHELF
  );
  assert.equal(retailResults.length, 8);
  const muni = retailResults.find((r) => r.category === 'Municipals')!;
  const model = retailResults.find((r) => r.category === 'Model Portfolios')!;
  const ldi = retailResults.find((r) => r.category === 'LDI')!;
  assert.ok(model.verdict === 'Suitable' && model.fitScore >= 78);
  assert.ok(muni.fitScore > ldi.fitScore);
  assert.equal(ldi.verdict, 'Unsuitable');
});

test('calculateDerivativesHedgeOverlay computes net duration, DV01, repo notional, and collateral', () => {
  const baseMetrics = calculatePortfolioMetrics(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  const summary = calculateDerivativesHedgeOverlay(baseMetrics, corePortfolio.id, SEED_DERIVATIVE_OVERLAYS);
  assert.equal(summary.baseDurationYears, baseMetrics.effectiveDuration);
  assert.ok(Math.abs(summary.hedgeDurationDeltaYears - 0.04) < 0.02);
  assert.equal(summary.grossRepoNotionalUsdM, 12);
  assert.ok(summary.totalPostedCollateralUsdM > 14);
});

test('calculateMultiMethodVarAndCarry computes Parametric, Historical & Monte Carlo VaR plus Carry/Roll', () => {
  const metrics = calculatePortfolioMetrics(corePortfolio, SEED_POSITIONS, SEED_SECURITIES);
  const res = calculateMultiMethodVarAndCarry(corePortfolio, metrics, SEED_POSITIONS, SEED_SECURITIES);
  assert.equal(res.confidenceLevelPct, 99);
  assert.equal(res.holdingPeriodDays, 10);
  assert.equal(res.parametricVarPct, metrics.var99_10dPct);
  assert.ok(res.historicalVarPct >= res.parametricVarPct);
  assert.ok(res.expectedShortfallPct >= res.monteCarloVarPct);
  assert.ok(res.carryRoll.yieldToWorstPct > 3.5);
  assert.ok(res.carryRoll.rollDownBps > 0);
  assert.ok(res.carryRoll.expectedTotalReturnPct > res.carryRoll.yieldToWorstPct);
});

test('evaluateTradeSizeFeasibility differentiates liquid UST vs restricted illiquid credit', () => {
  const ust10 = SEED_SECURITIES.find((s) => s.id === 'sec-03')!;
  const restricted = SEED_SECURITIES.find((s) => s.id === 'sec-16')!;
  const ustFeas = evaluateTradeSizeFeasibility(10, ust10);
  const illiqFeas = evaluateTradeSizeFeasibility(8, restricted);
  assert.equal(ustFeas.verdict, 'Executable T+0');
  assert.equal(ustFeas.dealerDepthOk, true);
  assert.equal(illiqFeas.verdict, 'Illiquid / High Impact');
  assert.equal(illiqFeas.dealerDepthOk, false);
});

test('calculateDqRuleMatrixSummary evaluates all 8 DQ validation rules and reflects remediation', () => {
  const initialMatrix = calculateDqRuleMatrixSummary(SEED_DATA_SOURCES, SEED_DATA_ISSUES);
  assert.equal(initialMatrix.length, 8);
  const staleInitial = initialMatrix.find((r) => r.ruleName === 'Stale-Price')!;
  assert.ok(staleInitial.failuresOpen >= 1);

  const remediatedIssues = SEED_DATA_ISSUES.map((i) => ({ ...i, status: 'Remediated' as const }));
  const cleanMatrix = calculateDqRuleMatrixSummary(SEED_DATA_SOURCES, remediatedIssues);
  assert.ok(cleanMatrix.every((r) => r.status === 'Pass' && r.failuresOpen === 0));
});

test('screenFixedIncomeSecurities filters by ESG exclusions, rating floor, yield, and overlays watchlist status', () => {
  const allRows = screenFixedIncomeSecurities(SEED_SECURITIES, SEED_ISSUERS, SEED_WATCHLIST, {});
  assert.equal(allRows.length, SEED_SECURITIES.length);
  const charterRow = allRows.find((r) => r.security.issuerId === 'iss-09');
  assert.ok(charterRow?.onWatchlist, 'Charter security should surface active watchlist indicator');

  const excludedFiltered = screenFixedIncomeSecurities(SEED_SECURITIES, SEED_ISSUERS, SEED_WATCHLIST, {
    esgFilter: 'Exclude ESG Flagged',
    minRating: 'A-',
  });
  assert.ok(excludedFiltered.length > 0);
  assert.ok(excludedFiltered.every((r) => r.esgScore !== 'Excluded' && r.esgFlags.length === 0));
});

test('calculateMultiStrategyConsolidation aggregates multi-account NAV and weighted risk metrics', () => {
  const consolidated = calculateMultiStrategyConsolidation(
    SEED_PORTFOLIOS,
    SEED_POSITIONS,
    SEED_MANDATES,
    SEED_SECURITIES,
    SEED_CLIENT_REPORTS
  );
  assert.equal(consolidated.strategyCount, SEED_PORTFOLIOS.length);
  assert.ok(consolidated.totalNavUsdM > 450);
  assert.ok(consolidated.weightedDuration > 4 && consolidated.weightedDuration < 15);
  assert.equal(
    consolidated.rows.every((r) => r.isolationStatus === 'Isolated & Reconciled'),
    true
  );
});



