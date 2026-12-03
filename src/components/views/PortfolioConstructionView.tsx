import React, { useMemo, useState } from 'react';
import {
  CashFlowInputs,
  DerivativeOverlayPosition,
  InvestmentDecisionRecord,
  Mandate,
  OptimizationProposal,
  OptimizationRunRecord,
  Order,
  Portfolio,
  PortfolioMetrics,
  Position,
  Security,
  TradeIntent,
  UserRole,
  WhatIfSimulationResult,
} from '../../domain/types';
import {
  calculateCashFlowForecast,
  calculateDerivativesHedgeOverlay,
  calculateLdiFundedStatusSensitivity,
  calculatePositionMarketValue,
  simulateWhatIfTrade,
} from '../../domain/analytics';
import { canPerformAction } from '../../domain/compliance';
import { KeyRateBarChart } from '../charts/SvgCharts';
import { KpiMetric, Panel, PermissionNotice, SectionTabs, StatusIndicator } from '../ui/DataPrimitives';

export function PortfolioConstructionView({
  activeRole,
  portfolio,
  mandate,
  positions,
  securities,
  orders = [],
  metrics,
  optimizationRuns = [],
  decisionRecords = [],
  cashFlowInputs = { clientFlowUsdM: 0, marginCallUsdM: 0 },
  derivativeOverlays = [],
  onToggleDerivativeOverlay,
  onChangeCashFlowInputs,
  onPromoteOrder,
  onRunOptimization,
  onPromoteProposal,
}: {
  activeRole: UserRole;
  portfolio: Portfolio;
  mandate: Mandate;
  positions: Position[];
  securities: Security[];
  orders?: Order[];
  metrics: PortfolioMetrics;
  optimizationRuns?: OptimizationRunRecord[];
  decisionRecords?: InvestmentDecisionRecord[];
  cashFlowInputs?: CashFlowInputs;
  derivativeOverlays?: DerivativeOverlayPosition[];
  onToggleDerivativeOverlay?: (overlayId: string) => void;
  onChangeCashFlowInputs?: (next: CashFlowInputs) => void;
  onPromoteOrder: (
    intent: TradeIntent,
    sim: WhatIfSimulationResult,
    exceptionOverride?: { approver: string; rationale: string }
  ) => void;
  onRunOptimization?: (objective: OptimizationRunRecord['objective']) => void;
  onPromoteProposal?: (proposal: OptimizationProposal) => void;
}) {
  const [mode, setMode] = useState<'whatif' | 'optimizer'>('whatif');
  const [objective, setObjective] = useState<OptimizationRunRecord['objective']>('Duration & LDI Matching');
  const [selectedSecurityId, setSelectedSecurityId] = useState<string>('sec-03');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [parUsdM, setParUsdM] = useState<string>('5');
  const [rationale, setRationale] = useState<string>('Rebalance curve duration closer to benchmark.');
  const [exceptionRationale, setExceptionRationale] = useState('');
  const [promotedBanner, setPromotedBanner] = useState<string | null>(null);

  const portPositions = positions.filter((p) => p.portfolioId === portfolio.id && p.parUsdM > 0);
  const secMap = new Map(securities.map((s) => [s.id, s]));

  const parsedPar = Math.max(0.5, Number(parUsdM) || 0);
  const intent: TradeIntent = {
    portfolioId: portfolio.id,
    securityId: selectedSecurityId,
    side,
    parUsdM: parsedPar,
    rationale,
  };

  const simResult = useMemo(
    () => simulateWhatIfTrade(portfolio, positions, securities, mandate, intent),
    [portfolio, positions, securities, mandate, selectedSecurityId, side, parsedPar, rationale]
  );

  const promotePerm = canPerformAction(activeRole, 'PROMOTE_TRADE');
  const overridePerm = canPerformAction(activeRole, 'OVERRIDE_HARD_BREACH');

  const isHardBreach = simResult.complianceCheck.status === 'HARD_BREACH';
  const canPromoteNormal = promotePerm.allowed && !isHardBreach && rationale.trim().length > 0;
  const canPromoteWithOverride =
    isHardBreach && overridePerm.allowed && exceptionRationale.trim().length > 0 && rationale.trim().length > 0;

  const handlePromote = () => {
    if (canPromoteNormal) {
      onPromoteOrder(intent, simResult);
      setPromotedBanner(`Order promoted to OMS: ${side} $${parsedPar}M ${secMap.get(selectedSecurityId)?.description}.`);
    } else if (canPromoteWithOverride) {
      onPromoteOrder(intent, simResult, {
        approver: `${activeRole}`,
        rationale: exceptionRationale.trim(),
      });
      setPromotedBanner(
        `Exception-approved order promoted to OMS by ${activeRole}: ${side} $${parsedPar}M ${secMap.get(selectedSecurityId)?.description}.`
      );
      setExceptionRationale('');
    }
  };

  const [liabilityPvInput, setLiabilityPvInput] = useState<string>(() => String(Math.round(metrics.totalNavUsdM / 0.984)));

  const cashFlowLadder = useMemo(
    () => calculateCashFlowForecast(portfolio, positions, securities, orders, cashFlowInputs),
    [portfolio, positions, securities, orders, cashFlowInputs]
  );

  const ldiSensitivity = useMemo(
    () => calculateLdiFundedStatusSensitivity(metrics, mandate, Number(liabilityPvInput) || undefined),
    [metrics, mandate, liabilityPvInput]
  );

  const portOverlays = useMemo(
    () => derivativeOverlays.filter((d) => d.portfolioId === portfolio.id),
    [derivativeOverlays, portfolio.id]
  );

  const collateralSummary = useMemo(
    () => calculateDerivativesHedgeOverlay(metrics, portfolio.id, derivativeOverlays),
    [metrics, portfolio.id, derivativeOverlays]
  );

  const sleeveDriftRows = useMemo(() => {
    const sleeves = mandate.sleeves ?? [];
    const sw = metrics.sectorWeights;
    return sleeves.map((slv) => {
      let actualPct = 0;
      if (slv.sectorGroup === 'Rates & Sovereign') {
        actualPct = (sw['US Treasury'] ?? 0) + (sw['Sovereign & Supra'] ?? 0);
      } else if (slv.sectorGroup === 'Securitized / MBS') {
        actualPct = sw['Agency MBS'] ?? 0;
      } else if (slv.sectorGroup === 'IG Credit') {
        actualPct =
          (sw['IG Financials'] ?? 0) +
          (sw['IG Technology'] ?? 0) +
          (sw['IG Industrials'] ?? 0) +
          (sw['IG Utilities'] ?? 0);
      } else if (slv.sectorGroup === 'High Yield') {
        actualPct = sw['High Yield'] ?? 0;
      } else {
        actualPct = sw['Cash & T-Bills'] ?? 0;
      }
      const driftBps = Math.round((actualPct - slv.targetWeightPct) * 100);
      const outOfBand = Math.abs(driftBps) > slv.toleranceBps;
      return { ...slv, actualPct: Number(actualPct.toFixed(2)), driftBps, outOfBand };
    });
  }, [mandate, metrics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Portfolio Construction, Optimization &amp; Pre-Trade Simulator
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {portfolio.name} · Mandate {mandate.currentVersion} · Benchmark: {mandate.rules.benchmarkName}
          </p>
        </div>
        <SectionTabs<'whatif' | 'optimizer'>
          active={mode}
          onChange={setMode}
          tabs={[
            { id: 'whatif', label: 'Single-Trade What-If' },
            { id: 'optimizer', label: 'Multi-Account Optimizer & LDI', count: optimizationRuns.length },
          ]}
        />
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <KpiMetric label="Portfolio NAV" value={`$${metrics.totalNavUsdM.toFixed(2)}M`} subtext={`Cash $${metrics.cashUsdM.toFixed(2)}M (${metrics.cashPct.toFixed(1)}%)`} />
        <KpiMetric
          label="Effective Duration"
          value={`${metrics.effectiveDuration.toFixed(2)}y`}
          subtext={`Target ${mandate.rules.targetDurationYears.toFixed(2)}y · Bmk ${portfolio.benchmarkDuration.toFixed(2)}y`}
        />
        <KpiMetric
          label="Spread Duration"
          value={`${metrics.spreadDuration.toFixed(2)}y`}
          subtext={`Max ${mandate.rules.spreadDurationMaxYears.toFixed(1)}y`}
        />
        <KpiMetric
          label="Portfolio YTM / OAS"
          value={`${metrics.yieldToMaturityPct.toFixed(2)}%`}
          subtext={`OAS ${metrics.oasBps} bps · Avg ${metrics.avgRatingLabel}`}
        />
        <KpiMetric
          label="Liquidity Score"
          value={`${metrics.weightedLiquidityScore.toFixed(1)}`}
          subtext={`Floor >= ${mandate.rules.minLiquidityScore} · TE ${metrics.trackingErrorBps} bps`}
        />
      </div>

      {/* Multi-Account Rebalance Optimizer & LDI Matching (PC-02 / PC-06 / PC-07) */}
      {mode === 'optimizer' && (
        <div className="space-y-5">
          <Panel
            title="Multi-Account Portfolio Optimizer & LDI Duration Matching (PC-02 / PC-06 / PC-07)"
            subtitle="Optimizes across all governed accounts while enforcing each mandate's duration, rating, issuer, liquidity, and cash limits"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Optimization objective"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value as OptimizationRunRecord['objective'])}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                >
                  <option value="Duration & LDI Matching">Duration &amp; LDI Matching</option>
                  <option value="Risk-Adjusted Yield Maximization">Risk-Adjusted Yield Maximization</option>
                  <option value="Turnover-Minimized Rebalance">Turnover-Minimized Rebalance</option>
                </select>
                <button
                  type="button"
                  onClick={() => onRunOptimization?.(objective)}
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                >
                  Run Multi-Account Optimization
                </button>
              </div>
            }
          >
            {optimizationRuns.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Select an objective and click &ldquo;Run Multi-Account Optimization&rdquo; to solve compliant rebalance proposals.
              </p>
            ) : (
              <div className="space-y-4">
                {promotedBanner && (
                  <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
                    {promotedBanner}
                  </div>
                )}
                {optimizationRuns.slice(0, 2).map((run) => (
                  <div key={run.id} className="p-4 border border-slate-200 rounded-lg space-y-3 bg-slate-50/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{run.id}</span> ·{' '}
                        <span className="font-semibold text-blue-800">{run.objective}</span>
                      </div>
                      <div className="font-mono text-slate-500">
                        {run.modelVersion} · Snapshot {run.dataSnapshotId} · {run.timestamp}
                      </div>
                    </div>
                    <div className="text-xs text-slate-600">Constraints: {run.constraintsSummary}</div>
                    <div className="overflow-x-auto bg-white border border-slate-200 rounded">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-medium">
                            <th className="py-2 px-3">Account · Mandate</th>
                            <th className="py-2 px-3">Proposed Trade</th>
                            <th className="py-2 px-3 text-right">Dur (Before → After)</th>
                            <th className="py-2 px-3 text-right">LDI Funded Ratio</th>
                            <th className="py-2 px-3 text-right">Est Cost</th>
                            <th className="py-2 px-3">Compliance</th>
                            <th className="py-2 px-3 text-right">Promote</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {run.proposals.map((prop) => (
                            <tr key={`${run.id}-${prop.portfolioId}`}>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-900">{prop.portfolioName}</div>
                                <div className="font-mono text-[11px] text-slate-500">Mandate {prop.mandateVersion}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-900">
                                  {prop.side} ${prop.parUsdM.toFixed(1)}M {prop.securityDesc}
                                </div>
                                <div className="text-slate-500">{prop.rationale}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {prop.beforeDuration.toFixed(2)}y → <span className="font-semibold text-blue-700">{prop.afterDuration.toFixed(2)}y</span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {prop.beforeFundedRatioPct !== undefined
                                  ? `${prop.beforeFundedRatioPct}% → ${prop.afterFundedRatioPct}%`
                                  : 'N/A (Total Return)'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">{prop.estCostBps} bps</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <StatusIndicator
                                  level={prop.complianceStatus === 'PASS' ? 'nominal' : prop.complianceStatus === 'WARNING' ? 'warning' : 'breach'}
                                  label={prop.complianceStatus}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  disabled={!promotePerm.allowed || prop.complianceStatus === 'HARD_BREACH'}
                                  onClick={() => {
                                    onPromoteProposal?.(prop);
                                    setPromotedBanner(`Promoted optimizer slice for ${prop.portfolioName}: ${prop.side} $${prop.parUsdM}M ${prop.securityDesc}.`);
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                                >
                                  Send to OMS
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {/* LDI Duration Matching & Funded-Status Shock Simulator (PC-07) */}
          <Panel
            title="LDI Liability Matching &amp; Funded-Status Sensitivity (PC-07)"
            subtitle={`Liability benchmark duration ${ldiSensitivity.liabilityDurationYears.toFixed(2)}y vs Portfolio effective duration ${metrics.effectiveDuration.toFixed(2)}y`}
            action={
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="ldi-liab-pv" className="text-slate-600 font-medium">Actuarial Liability PV ($M)</label>
                <input
                  id="ldi-liab-pv"
                  type="number"
                  step="5"
                  min="50"
                  value={liabilityPvInput}
                  onChange={(e) => setLiabilityPvInput(e.target.value)}
                  className="w-24 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white"
                />
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Parallel Curve Shift</th>
                    <th className="py-2 pr-3 text-right">Projected Assets ($M)</th>
                    <th className="py-2 pr-3 text-right">Projected Liability ($M)</th>
                    <th className="py-2 pr-3 text-right">Funded Ratio</th>
                    <th className="py-2 text-right">Surplus / Deficit ($M)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {ldiSensitivity.shocks.map((row) => (
                    <tr key={row.shockBps} className={row.shockBps === 0 ? 'bg-slate-50 font-semibold' : ''}>
                      <td className="py-2 pr-3 text-slate-900">
                        {row.shockBps > 0 ? `+${row.shockBps}` : row.shockBps} bps
                      </td>
                      <td className="py-2 pr-3 text-right text-slate-800">${row.projectedAssetsUsdM.toFixed(2)}M</td>
                      <td className="py-2 pr-3 text-right text-slate-700">${row.projectedLiabilityUsdM.toFixed(2)}M</td>
                      <td className={`py-2 pr-3 text-right font-semibold ${row.fundedRatioPct >= 100 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {row.fundedRatioPct.toFixed(2)}%
                      </td>
                      <td className={`py-2 text-right ${row.surplusDeficitUsdM >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {row.surplusDeficitUsdM >= 0 ? '+' : ''}${row.surplusDeficitUsdM.toFixed(2)}M
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* What-If Simulator + Key Rate Comparison */}
      {mode === 'whatif' && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Panel
          className="xl:col-span-7"
          title="What-If Trade Impact &amp; Pre-Trade Compliance Engine"
          subtitle="Simulate proposed trades against mandate rules before promotion to Order Management"
        >
          <div className="space-y-4">
            {promotedBanner && (
              <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
                {promotedBanner}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2">
                <label htmlFor="sim-security" className="block font-medium text-slate-700 mb-1">
                  Target Security
                </label>
                <select
                  id="sim-security"
                  value={selectedSecurityId}
                  onChange={(e) => {
                    setSelectedSecurityId(e.target.value);
                    setPromotedBanner(null);
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {securities.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.description} ({s.rating} · {s.yieldToMaturityPct.toFixed(2)}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sim-side" className="block font-medium text-slate-700 mb-1">
                  Side
                </label>
                <select
                  id="sim-side"
                  value={side}
                  onChange={(e) => setSide(e.target.value as 'BUY' | 'SELL')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
              <div>
                <label htmlFor="sim-par" className="block font-medium text-slate-700 mb-1">
                  Par Amount ($M)
                </label>
                <input
                  id="sim-par"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={parUsdM}
                  onChange={(e) => setParUsdM(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="text-xs">
              <label htmlFor="sim-rationale" className="block font-medium text-slate-700 mb-1">
                Decision Record Rationale (PC-08)
              </label>
              <input
                id="sim-rationale"
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              />
            </div>

            {/* Before vs After Impact Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 px-3">Metric</th>
                    <th className="py-2 px-3 text-right">Before</th>
                    <th className="py-2 px-3 text-right">After Trade</th>
                    <th className="py-2 px-3 text-right">Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-700">Effective Duration</td>
                    <td className="py-2 px-3 text-right">{simResult.before.effectiveDuration.toFixed(2)}y</td>
                    <td className="py-2 px-3 text-right font-semibold">{simResult.after.effectiveDuration.toFixed(2)}y</td>
                    <td className="py-2 px-3 text-right text-blue-700">
                      {simResult.after.effectiveDuration - simResult.before.effectiveDuration >= 0 ? '+' : ''}
                      {(simResult.after.effectiveDuration - simResult.before.effectiveDuration).toFixed(2)}y
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-700">Portfolio YTM</td>
                    <td className="py-2 px-3 text-right">{simResult.before.yieldToMaturityPct.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right font-semibold">{simResult.after.yieldToMaturityPct.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right text-blue-700">
                      {((simResult.after.yieldToMaturityPct - simResult.before.yieldToMaturityPct) * 100).toFixed(1)} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-700">Portfolio OAS</td>
                    <td className="py-2 px-3 text-right">{simResult.before.oasBps} bps</td>
                    <td className="py-2 px-3 text-right font-semibold">{simResult.after.oasBps} bps</td>
                    <td className="py-2 px-3 text-right text-blue-700">
                      {simResult.after.oasBps - simResult.before.oasBps >= 0 ? '+' : ''}
                      {simResult.after.oasBps - simResult.before.oasBps} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-700">Tracking Error</td>
                    <td className="py-2 px-3 text-right">{simResult.before.trackingErrorBps} bps</td>
                    <td className="py-2 px-3 text-right font-semibold">{simResult.after.trackingErrorBps} bps</td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {simResult.after.trackingErrorBps - simResult.before.trackingErrorBps >= 0 ? '+' : ''}
                      {simResult.after.trackingErrorBps - simResult.before.trackingErrorBps} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans text-slate-700">Cash % / Est. Cost</td>
                    <td className="py-2 px-3 text-right">{simResult.before.cashPct.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right font-semibold">{simResult.after.cashPct.toFixed(2)}%</td>
                    <td className="py-2 px-3 text-right text-slate-600">{simResult.estimatedTransactionCostBps} bps</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Pre-Trade Compliance Box */}
            <div
              data-testid="pretrade-compliance-box"
              className={`p-3.5 rounded-md border text-xs space-y-2 ${
                simResult.complianceCheck.status === 'HARD_BREACH'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : simResult.complianceCheck.status === 'WARNING'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>
                  Pre-Trade Compliance Status: {simResult.complianceCheck.status}
                </span>
                <span className="font-mono text-[11px]">Mandate {simResult.complianceCheck.mandateVersion}</span>
              </div>
              {simResult.complianceCheck.violations.length === 0 ? (
                <p>All 23 mandate, concentration, liquidity, and restricted-list rules satisfied.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1">
                  {simResult.complianceCheck.violations.map((v, i) => (
                    <li key={i}>
                      <span className="font-mono font-semibold">[{v.ruleId}]</span> {v.message} ({v.currentValue} vs{' '}
                      {v.limitValue})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isHardBreach && overridePerm.allowed && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs">
                <label htmlFor="override-rationale" className="block font-medium text-slate-800">
                  Compliance / Risk Exception Override Rationale ({activeRole})
                </label>
                <input
                  id="override-rationale"
                  type="text"
                  value={exceptionRationale}
                  onChange={(e) => setExceptionRationale(e.target.value)}
                  placeholder="Enter documented exception rationale to authorize routing..."
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
            )}

            {!promotePerm.allowed && !isHardBreach && <PermissionNotice message={promotePerm.reason ?? ''} />}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Est. Trade Value: ${simResult.estimatedTradeValueUsdM.toFixed(2)}M
              </span>
              <button
                type="button"
                onClick={handlePromote}
                disabled={!canPromoteNormal && !canPromoteWithOverride}
                className={`px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap ${
                  canPromoteNormal || canPromoteWithOverride
                    ? 'bg-blue-700 text-white hover:bg-blue-800'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {isHardBreach
                  ? overridePerm.allowed
                    ? 'Approve Exception & Promote Order'
                    : 'Blocked by Pre-Trade Compliance'
                  : 'Promote to Order Management'}
              </button>
            </div>
          </div>
        </Panel>

        {/* Key-Rate Duration Chart + Cash Flow Forecast */}
        <div className="xl:col-span-5 space-y-5">
          <Panel
            title="Key-Rate Duration Profile"
            subtitle="Before vs. simulated post-trade curve exposure"
          >
            <KeyRateBarChart before={simResult.before.keyRateDurations} after={simResult.after.keyRateDurations} />
          </Panel>

          <Panel
            title="Live Cash-Flow, Settlement &amp; Liquidity Forecast (PC-05)"
            subtitle="Driven by coupon schedules, pending T+2 OMS orders, short maturities, and client/margin flows"
          >
            <div className="grid grid-cols-2 gap-3 mb-3 text-xs">
              <div>
                <label htmlFor="cf-flow" className="block font-medium text-slate-700 mb-1">
                  Client Sub (+) / Redemp (-) $M
                </label>
                <input
                  id="cf-flow"
                  type="number"
                  step="1"
                  value={cashFlowInputs.clientFlowUsdM}
                  onChange={(e) =>
                    onChangeCashFlowInputs?.({ ...cashFlowInputs, clientFlowUsdM: Number(e.target.value) || 0 })
                  }
                  className="w-full px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white"
                />
              </div>
              <div>
                <label htmlFor="cf-margin" className="block font-medium text-slate-700 mb-1">
                  Margin Call Outflow ($M)
                </label>
                <input
                  id="cf-margin"
                  type="number"
                  step="0.5"
                  min="0"
                  value={cashFlowInputs.marginCallUsdM}
                  onChange={(e) =>
                    onChangeCashFlowInputs?.({ ...cashFlowInputs, marginCallUsdM: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-2.5 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-2">Horizon</th>
                    <th className="py-2 pr-2 text-right">Inflows</th>
                    <th className="py-2 pr-2 text-right">Outflows</th>
                    <th className="py-2 text-right">Cum. Cash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {cashFlowLadder.map((row) => (
                    <tr key={row.horizon}>
                      <td className="py-2 pr-2 font-sans text-slate-700">
                        <div className="font-medium text-slate-900">{row.horizon}</div>
                        <div className="text-[11px] text-slate-500">{row.notes}</div>
                      </td>
                      <td className="py-2 pr-2 text-right text-emerald-700">+${row.inflowsUsdM.toFixed(2)}M</td>
                      <td className="py-2 pr-2 text-right text-red-700">-${row.outflowsUsdM.toFixed(2)}M</td>
                      <td className={`py-2 text-right font-semibold ${row.cumulativeLiquidityUsdM < 5 ? 'text-red-700' : 'text-slate-900'}`}>
                        ${row.cumulativeLiquidityUsdM.toFixed(2)}M
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>
      )}

      {/* Derivatives, Rate Hedges, Repo & Collateral Management (PC-05 / PC-06) */}
      {portOverlays.length > 0 && (
        <Panel
          title="Derivatives, Rate Hedges, Repo &amp; Collateral Management (PC-05 / PC-06)"
          subtitle="Cleared Treasury futures, OTC interest rate swaps, rate collars, and tri-party repo collateral overlay"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div>
                <div className="text-slate-500">Cash Bond Duration</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {collateralSummary.baseDurationYears.toFixed(2)} yrs
                </div>
              </div>
              <div>
                <div className="text-slate-500">Active Hedge Overlay Delta</div>
                <div className="font-mono font-semibold text-blue-700 tabular-nums mt-0.5">
                  {collateralSummary.hedgeDurationDeltaYears >= 0 ? '+' : ''}
                  {collateralSummary.hedgeDurationDeltaYears.toFixed(2)} yrs ({collateralSummary.netDv01DeltaUsdK >= 0 ? '+' : ''}
                  ${collateralSummary.netDv01DeltaUsdK}K DV01)
                </div>
              </div>
              <div>
                <div className="text-slate-500">Net Hedged Duration</div>
                <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                  {collateralSummary.netEffectiveDurationYears.toFixed(2)} yrs
                </div>
              </div>
              <div>
                <div className="text-slate-500">Repo Financing &amp; Posted Collateral</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  ${collateralSummary.grossRepoNotionalUsdM.toFixed(1)}M Repo · ${collateralSummary.totalPostedCollateralUsdM.toFixed(2)}M Collat.
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Instrument · Type</th>
                    <th className="py-2 pr-3">Direction · Clearing / Counterparty</th>
                    <th className="py-2 pr-3 text-right">Notional ($M)</th>
                    <th className="py-2 pr-3 text-right">Dur / DV01 Impact</th>
                    <th className="py-2 pr-3 text-right">Collateral / Rate</th>
                    <th className="py-2 text-right">Overlay Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {portOverlays.map((ov) => (
                    <tr key={ov.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{ov.instrument}</div>
                        <div className="text-[11px] text-slate-500">{ov.instrumentType} · {ov.id}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        <div>{ov.direction}</div>
                        <div className="text-[11px] text-slate-500">{ov.counterparty}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        ${ov.notionalUsdM.toFixed(1)}M
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {ov.durationContributionYears >= 0 ? '+' : ''}
                        {ov.durationContributionYears.toFixed(2)}y ({ov.dv01UsdK >= 0 ? '+' : ''}${ov.dv01UsdK}K)
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">
                        ${ov.postedCollateralUsdM.toFixed(2)}M · {ov.financingRatePct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!promotePerm.allowed}
                          onClick={() => onToggleDerivativeOverlay?.(ov.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded border whitespace-nowrap ${
                            ov.active
                              ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
                          } disabled:opacity-50`}
                        >
                          {ov.active ? 'Active (Deactivate)' : 'Inactive (Activate)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}

      {/* Sub-Portfolio Sleeve Drift vs Mandate Targets (PC-02) */}
      {sleeveDriftRows.length > 0 && (
        <Panel
          title="Sub-Portfolio Sleeve Allocation &amp; Drift Monitor (PC-02)"
          subtitle="Live sleeve weights compared against mandate target weights and +/- tolerance bands"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Sleeve</th>
                  <th className="py-2 pr-3">Asset Class</th>
                  <th className="py-2 pr-3 text-right">Target Wt</th>
                  <th className="py-2 pr-3 text-right">Actual Wt</th>
                  <th className="py-2 pr-3 text-right">Drift (bps)</th>
                  <th className="py-2 text-right">Band Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sleeveDriftRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{row.name}</td>
                    <td className="py-2 pr-3 text-slate-600">{row.sectorGroup}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{row.targetWeightPct.toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums font-medium">{row.actualPct.toFixed(2)}%</td>
                    <td className={`py-2 pr-3 text-right font-mono tabular-nums ${row.outOfBand ? 'text-amber-700 font-semibold' : 'text-slate-600'}`}>
                      {row.driftBps > 0 ? `+${row.driftBps}` : row.driftBps} bps (±{row.toleranceBps})
                    </td>
                    <td className="py-2 text-right">
                      <StatusIndicator level={row.outOfBand ? 'warning' : 'nominal'} label={row.outOfBand ? 'Rebalance Watch' : 'Within Band'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Investment Decision Record Ledger (PC-08) */}
      <Panel
        title="Investment Decision Record Ledger (PC-08)"
        subtitle="Immutable record of decision rationale, mandate constraints verified, alternatives considered, and accountable human approver"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-3">Record · Time</th>
                <th className="py-2 pr-3">Account · Mandate</th>
                <th className="py-2 pr-3">Decision Rationale &amp; Alternatives</th>
                <th className="py-2 pr-3">Constraints Verified</th>
                <th className="py-2 pr-3">Approver &amp; Final Allocation</th>
                <th className="py-2 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {decisionRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-900">{rec.id}</div>
                    <div className="font-mono text-[11px] text-slate-500">{rec.timestamp}</div>
                  </td>
                  <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                    <div className="font-medium text-slate-900">{rec.portfolioName}</div>
                    <div className="font-mono text-[11px] text-slate-500">{rec.mandateVersion} · {rec.dataSnapshotId}</div>
                  </td>
                  <td className="py-2.5 pr-3 align-top max-w-sm">
                    <div className="text-slate-800">{rec.rationale}</div>
                    <div className="text-slate-500 mt-0.5">Alts: {rec.alternativesConsidered}</div>
                  </td>
                  <td className="py-2.5 pr-3 align-top text-slate-600 max-w-xs">{rec.constraintsChecked}</td>
                  <td className="py-2.5 pr-3 align-top">
                    <div className="font-medium text-slate-900">{rec.finalAllocation}</div>
                    <div className="text-slate-500">Approver: {rec.humanApprover}</div>
                  </td>
                  <td className="py-2.5 align-top text-right whitespace-nowrap">
                    <StatusIndicator level={rec.status === 'Approved Override' ? 'warning' : 'nominal'} label={rec.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Holdings & Benchmark Active Weight Table */}
      <Panel title="Official Portfolio Holdings &amp; Active Exposures" subtitle="Reconciled to State Street golden-source books">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-3">Security / ISIN</th>
                <th className="py-2 pr-3">Sector</th>
                <th className="py-2 pr-3">Rating</th>
                <th className="py-2 pr-3 text-right">Par ($M)</th>
                <th className="py-2 pr-3 text-right">Mkt Val ($M)</th>
                <th className="py-2 pr-3 text-right">Port Wt</th>
                <th className="py-2 pr-3 text-right">Active Wt</th>
                <th className="py-2 pr-3 text-right">OAD</th>
                <th className="py-2 text-right">OAS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {portPositions.map((pos) => {
                const sec = secMap.get(pos.securityId);
                if (!sec) return null;
                const mv = calculatePositionMarketValue(pos, sec);
                const wt = (mv / metrics.totalNavUsdM) * 100;
                const activeWt = wt - sec.benchmarkWeightPct;

                return (
                  <tr key={pos.securityId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{sec.description}</div>
                      <div className="font-mono text-[11px] text-slate-500">{sec.isin}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{sec.sector}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-800">{sec.rating}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{pos.parUsdM.toFixed(1)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{mv.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-medium">{wt.toFixed(2)}%</td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono tabular-nums ${
                        activeWt >= 0 ? 'text-blue-700' : 'text-slate-600'
                      }`}
                    >
                      {activeWt >= 0 ? '+' : ''}
                      {activeWt.toFixed(2)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{sec.effectiveDuration.toFixed(2)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{sec.oasBps} bps</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
