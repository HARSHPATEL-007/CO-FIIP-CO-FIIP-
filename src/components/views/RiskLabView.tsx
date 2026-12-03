import React, { useMemo, useState } from 'react';
import {
  BcpDrillRecord,
  CyberSecurityEvent,
  Issuer,
  OperationalIncident,
  Portfolio,
  Position,
  Security,
  StressScenario,
  UserRole,
  VendorRiskRecord,
} from '../../domain/types';
import {
  calculateCreditExposureSummary,
  calculateLiquidityStress,
  calculateMultiMethodVarAndCarry,
  calculatePortfolioMetrics,
  calculatePortfolioRiskFactors,
  calculateSecurityLiquidityFactors,
  calculateSecurityStressContributions,
  CreditAggregationDimension,
  generateCreditAlerts,
  runStressScenario,
  solveReverseStressTest,
} from '../../domain/analytics';
import { canPerformAction } from '../../domain/compliance';
import { KpiMetric, Panel, PermissionNotice, SectionTabs, StatusIndicator } from '../ui/DataPrimitives';

type RiskSubTab = 'market' | 'resilience';

export function RiskLabView({
  activeRole = UserRole.RiskManager,
  portfolio,
  positions,
  securities,
  issuers,
  scenarios,
  vendors = [],
  cyberEvents = [],
  bcpDrills = [],
  opIncidents = [],
  onRemediateCyberEvent,
  onAddCyberEvent,
  onCloseOpIncident,
  onAddOpIncident,
  onRunBcpDrill,
}: {
  activeRole?: UserRole;
  portfolio: Portfolio;
  positions: Position[];
  securities: Security[];
  issuers: Issuer[];
  scenarios: StressScenario[];
  vendors?: VendorRiskRecord[];
  cyberEvents?: CyberSecurityEvent[];
  bcpDrills?: BcpDrillRecord[];
  opIncidents?: OperationalIncident[];
  onRemediateCyberEvent?: (eventId: string, note: string) => void;
  onAddCyberEvent?: (evt: {
    title: string;
    category: CyberSecurityEvent['category'];
    severity: CyberSecurityEvent['severity'];
  }) => void;
  onCloseOpIncident?: (incidentId: string, evidence: string) => void;
  onAddOpIncident?: (inc: {
    title: string;
    category: OperationalIncident['category'];
    severity: OperationalIncident['severity'];
    rootCause: string;
  }) => void;
  onRunBcpDrill?: (drillId: string) => void;
}) {
  const [subTab, setSubTab] = useState<RiskSubTab>('market');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(scenarios[0].id);
  const [customMode, setCustomMode] = useState(false);
  const [customRateBps, setCustomRateBps] = useState(150);
  const [customSpreadBps, setCustomSpreadBps] = useState(85);
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('ALL');
  const [targetReverseLossPct, setTargetReverseLossPct] = useState(4.0);
  const [redemptionPct, setRedemptionPct] = useState(20);
  const [creditDimension, setCreditDimension] = useState<CreditAggregationDimension>('obligorGroup');
  const [cyberNoteMap, setCyberNoteMap] = useState<Record<string, string>>({});
  const [opEvidenceMap, setOpEvidenceMap] = useState<Record<string, string>>({});

  // New cyber & operational incident forms
  const [showNewCyberForm, setShowNewCyberForm] = useState(false);
  const [newCyberTitle, setNewCyberTitle] = useState('');
  const [newCyberCat, setNewCyberCat] = useState<CyberSecurityEvent['category']>('DLP Guardrail');
  const [newCyberSev, setNewCyberSev] = useState<CyberSecurityEvent['severity']>('Medium');

  const [showNewOpForm, setShowNewOpForm] = useState(false);
  const [newOpTitle, setNewOpTitle] = useState('');
  const [newOpCat, setNewOpCat] = useState<OperationalIncident['category']>('Pricing Exception');
  const [newOpSev, setNewOpSev] = useState<OperationalIncident['severity']>('Medium');
  const [newOpCause, setNewOpCause] = useState('');

  const opsPerm = canPerformAction(activeRole, 'MANAGE_OPERATIONAL_RISK');
  const openResilienceCount =
    cyberEvents.filter((c) => c.status === 'Open').length +
    opIncidents.filter((o) => o.status === 'Open').length;

  const activeScenario: StressScenario = customMode
    ? {
        id: 'custom',
        name: `Custom Shock (+${customRateBps} bps Rates / +${customSpreadBps} bps IG Spread)`,
        description: 'Interactive ad-hoc yield curve and credit spread shock.',
        rateShift2yBps: customRateBps,
        rateShift10yBps: customRateBps,
        rateShift30yBps: customRateBps,
        igSpreadShockBps: customSpreadBps,
        hySpreadShockBps: Math.round(customSpreadBps * 2.4),
      }
    : scenarios.find((s) => s.id === selectedScenarioId) ?? scenarios[0];

  const stressResult = useMemo(
    () => runStressScenario(portfolio, positions, securities, activeScenario),
    [portfolio, positions, securities, activeScenario]
  );

  const baseMetrics = useMemo(
    () => calculatePortfolioMetrics(portfolio, positions, securities),
    [portfolio, positions, securities]
  );

  const multiVarAndCarry = useMemo(
    () => calculateMultiMethodVarAndCarry(portfolio, baseMetrics, positions, securities),
    [portfolio, baseMetrics, positions, securities]
  );

  const securityStressRows = useMemo(
    () => calculateSecurityStressContributions(portfolio, positions, securities, activeScenario),
    [portfolio, positions, securities, activeScenario]
  );

  const filteredSecurityStress = useMemo(
    () =>
      selectedSectorFilter === 'ALL'
        ? securityStressRows
        : securityStressRows.filter((r) => r.sector === selectedSectorFilter),
    [securityStressRows, selectedSectorFilter]
  );

  const reverseStress = useMemo(
    () => solveReverseStressTest(portfolio, positions, securities, targetReverseLossPct),
    [portfolio, positions, securities, targetReverseLossPct]
  );

  const liquidityResult = useMemo(
    () => calculateLiquidityStress(portfolio, positions, securities, redemptionPct),
    [portfolio, positions, securities, redemptionPct]
  );

  const riskFactors = useMemo(
    () => calculatePortfolioRiskFactors(portfolio, positions, securities),
    [portfolio, positions, securities]
  );

  const creditSummary = useMemo(
    () => calculateCreditExposureSummary(portfolio, positions, securities, issuers, activeScenario),
    [portfolio, positions, securities, issuers, activeScenario]
  );

  const creditAlerts = useMemo(
    () => generateCreditAlerts(portfolio, positions, securities, issuers),
    [portfolio, positions, securities, issuers]
  );

  const securityLiquidity = useMemo(
    () => calculateSecurityLiquidityFactors(portfolio, positions, securities),
    [portfolio, positions, securities]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Market, Credit, Liquidity &amp; Operational Risk Lab
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Non-parallel stress drill-down · Reverse stress solver · Liquidity waterfall · Vendor, cyber &amp; BCP resilience
          </p>
        </div>

        <SectionTabs<RiskSubTab>
          active={subTab}
          onChange={setSubTab}
          tabs={[
            { id: 'market', label: 'Market, Credit & Liquidity Risk' },
            { id: 'resilience', label: 'Ops, Vendor, Cyber & BCP Resilience', count: openResilienceCount },
          ]}
        />
      </div>

      {subTab === 'market' && (
        <>
          {/* Scenario Stress Engine */}
          <Panel
            title="Multi-Factor Scenario &amp; Stress Testing (RM-03 / RM-04 / RM-06)"
            subtitle="Evaluate P&L, post-stress duration, VaR, and security-level stress contributors across curve & credit regimes"
            action={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomMode(false)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border ${
                    !customMode ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Preset Scenarios
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode(true)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border ${
                    customMode ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Custom Shock
                </button>
              </div>
            }
          >
            <div className="space-y-4">
              {!customMode ? (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  {scenarios.map((sc) => {
                    const isActive = sc.id === selectedScenarioId;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setSelectedScenarioId(sc.id)}
                        className={`p-3 text-left border rounded-md transition-colors ${
                          isActive
                            ? 'bg-blue-50 border-blue-600 text-slate-900'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold">{sc.name}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{sc.description}</div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
                  <div>
                    <label htmlFor="custom-rate-shock" className="flex justify-between font-medium text-slate-700 mb-1">
                      <span>Parallel Treasury Curve Shift</span>
                      <span className="font-mono tabular-nums">{customRateBps >= 0 ? `+${customRateBps}` : customRateBps} bps</span>
                    </label>
                    <input
                      id="custom-rate-shock"
                      type="range"
                      min="-150"
                      max="350"
                      step="25"
                      value={customRateBps}
                      onChange={(e) => setCustomRateBps(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-spread-shock" className="flex justify-between font-medium text-slate-700 mb-1">
                      <span>IG Credit Spread Widening</span>
                      <span className="font-mono tabular-nums">+{customSpreadBps} bps</span>
                    </label>
                    <input
                      id="custom-spread-shock"
                      type="range"
                      min="0"
                      max="300"
                      step="15"
                      value={customSpreadBps}
                      onChange={(e) => setCustomSpreadBps(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <KpiMetric
                  label="Estimated Stress P&L"
                  value={`${stressResult.pnlUsdM >= 0 ? '+' : '-'}$${Math.abs(stressResult.pnlUsdM).toFixed(2)}M`}
                  subtext={`${stressResult.pnlPct >= 0 ? '+' : ''}${stressResult.pnlPct.toFixed(2)}% of NAV`}
                  tone={stressResult.pnlPct <= -3.5 ? 'danger' : stressResult.pnlPct < 0 ? 'warning' : 'positive'}
                />
                <KpiMetric
                  label="Post-Stress NAV"
                  value={`$${stressResult.postStressNavUsdM.toFixed(2)}M`}
                  subtext={`Post-Stress Yield ${stressResult.postStressYieldPct.toFixed(2)}%`}
                />
                <KpiMetric
                  label="Post-Stress Duration"
                  value={`${stressResult.postStressDuration.toFixed(2)} yrs`}
                  subtext={`Post-Stress VaR ${stressResult.postStressVarPct.toFixed(2)}%`}
                />
                <KpiMetric
                  label="Triggered Limit Alerts"
                  value={`${stressResult.triggeredBreaches.length}`}
                  subtext={stressResult.triggeredBreaches[0] ?? 'Within ERM thresholds'}
                  tone={stressResult.triggeredBreaches.length > 0 ? 'danger' : 'positive'}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Sector Impact Breakdown (clickable filter) */}
                <div className="lg:col-span-5 overflow-x-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Sector Impact Breakdown (Click Sector to Drill Down)
                    </span>
                    {selectedSectorFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSectorFilter('ALL')}
                        className="text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        Show All Sectors
                      </button>
                    )}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Sector</th>
                        <th className="py-2 pr-3 text-right">P&amp;L ($M)</th>
                        <th className="py-2 text-right">Return</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {stressResult.sectorImpacts.map((sec) => {
                        const activeSec = selectedSectorFilter === sec.sector;
                        return (
                          <tr
                            key={sec.sector}
                            onClick={() =>
                              setSelectedSectorFilter(activeSec ? 'ALL' : sec.sector)
                            }
                            className={`cursor-pointer hover:bg-slate-50 ${
                              activeSec ? 'bg-blue-50/70' : ''
                            }`}
                          >
                            <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                              {sec.sector}
                            </td>
                            <td className={`py-2 pr-3 text-right ${sec.pnlUsdM < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                              {sec.pnlUsdM >= 0 ? '+' : '-'}${Math.abs(sec.pnlUsdM).toFixed(2)}M
                            </td>
                            <td className={`py-2 text-right ${sec.pnlPct < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                              {sec.pnlPct >= 0 ? '+' : ''}{sec.pnlPct.toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* RM-06: Security & Issuer Drill-Down */}
                <div className="lg:col-span-7 overflow-x-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Security &amp; Issuer Stress Contribution Drill-Down (RM-06)
                      {selectedSectorFilter !== 'ALL' ? ` · ${selectedSectorFilter}` : ''}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Sorted by largest loss impact
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Security · Issuer</th>
                        <th className="py-2 pr-3 text-right">MV ($M)</th>
                        <th className="py-2 pr-3 text-right">Stress P&amp;L</th>
                        <th className="py-2 text-right">Loss / Gain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {filteredSecurityStress.slice(0, 8).map((row) => (
                        <tr key={row.securityId} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-sans">
                            <div className="font-medium text-slate-900">{row.description}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.issuerName} · {row.sector}
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-right">${row.marketValueUsdM.toFixed(2)}M</td>
                          <td className={`py-2 pr-3 text-right ${row.pnlUsdM < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                            {row.pnlUsdM >= 0 ? '+' : '-'}${Math.abs(row.pnlUsdM).toFixed(2)}M
                          </td>
                          <td className={`py-2 text-right ${row.pnlPct < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                            {row.pnlPct >= 0 ? '+' : ''}{row.pnlPct.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Panel>

          {/* Reverse Stress Test + Liquidity Stress */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Panel
              title="Reverse Stress Test Solver (RM-05)"
              subtitle="Identify minimum market shocks required to breach a target NAV loss threshold"
            >
              <div className="space-y-4 text-xs">
                <div>
                  <label htmlFor="reverse-threshold" className="flex justify-between font-medium text-slate-700 mb-1">
                    <span>Selected Loss Threshold (% NAV Loss)</span>
                    <span className="font-mono tabular-nums text-red-700">-{targetReverseLossPct.toFixed(1)}%</span>
                  </label>
                  <input
                    id="reverse-threshold"
                    type="range"
                    min="2.0"
                    max="10.0"
                    step="0.5"
                    value={targetReverseLossPct}
                    onChange={(e) => setTargetReverseLossPct(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-200">
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Min Pure Rate Shock</div>
                    <div className="text-base font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                      +{reverseStress.minParallelRateShockBps} bps
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Parallel curve upward shift</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Min Credit Spread Shock</div>
                    <div className="text-base font-mono font-semibold text-slate-900 mt-1 tabular-nums">
                      +{reverseStress.minSpreadWideningBps} bps
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">IG widening (HY 2.2x beta)</div>
                  </div>
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md space-y-1">
                  <div className="font-semibold text-amber-900">Solved Combined Breaching Scenario</div>
                  <div className="font-mono text-amber-900">{reverseStress.combinedScenarioLabel}</div>
                  <div className="text-amber-800">
                    Realized Loss: -{reverseStress.achievedLossPct.toFixed(2)}% NAV · Breaches:{' '}
                    {reverseStress.breachedLimits.join(', ')}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel
              title="Liquidity Risk &amp; Redemption Fire-Sale Stress (LQ-01 to LQ-05)"
              subtitle="Time-to-liquidity waterfall and forced liquidation haircut estimate"
            >
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="redemption-shock-pct" className="font-medium text-slate-700">
                    Simulated Redemption Outflow (% NAV)
                  </label>
                  <select
                    id="redemption-shock-pct"
                    value={redemptionPct}
                    onChange={(e) => setRedemptionPct(Number(e.target.value))}
                    className="px-2.5 py-1 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  >
                    <option value={10}>10% Outflow</option>
                    <option value={20}>20% Outflow</option>
                    <option value={35}>35% Outflow</option>
                    <option value={50}>50% Outflow (Severe)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div>
                    <div className="text-slate-500">T+5 Redemption Coverage Ratio</div>
                    <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {liquidityResult.t5CoverageRatio.toFixed(2)}x (Cash Req: ${liquidityResult.redemptionCashRequiredUsdM.toFixed(1)}M)
                    </div>
                  </div>
                  <div className="text-right">
                    <StatusIndicator
                      level={
                        liquidityResult.status === 'Nominal'
                          ? 'nominal'
                          : liquidityResult.status === 'Warning'
                            ? 'warning'
                            : 'breach'
                      }
                      label={liquidityResult.status}
                    />
                    <div className="font-mono tabular-nums text-slate-600 mt-1">
                      Fire-Sale Loss: ${liquidityResult.estimatedFireSaleLossUsdM.toFixed(2)}M ({liquidityResult.estimatedFireSaleLossBps} bps)
                    </div>
                  </div>
                </div>

                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-1.5 pr-3">Liquidation Horizon</th>
                      <th className="py-1.5 pr-3 text-right">Market Value</th>
                      <th className="py-1.5 pr-3 text-right">% NAV</th>
                      <th className="py-1.5 text-right">Est. Haircut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {liquidityResult.buckets.map((b) => (
                      <tr key={b.horizon}>
                        <td className="py-2 pr-3 font-sans text-slate-800">{b.horizon}</td>
                        <td className="py-2 pr-3 text-right">${b.marketValueUsdM.toFixed(2)}M</td>
                        <td className="py-2 pr-3 text-right">{b.pctOfNav.toFixed(1)}%</td>
                        <td className="py-2 text-right text-slate-600">{b.haircutBps} bps</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {/* LQ-01: Per-Security Liquidity Factor Decomposition */}
          <Panel
            title="Per-Security Liquidity Factor Decomposition (LQ-01)"
            subtitle="Daily trading volume, issue size, turnover ratio, bid-ask spread, dealer depth, and liquidation horizon"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Security · Sector</th>
                    <th className="py-2 pr-3 text-right">Weight</th>
                    <th className="py-2 pr-3 text-right">Score</th>
                    <th className="py-2 pr-3 text-right">Daily Vol ($M)</th>
                    <th className="py-2 pr-3 text-right">Issue Size ($M)</th>
                    <th className="py-2 pr-3 text-right">Turnover</th>
                    <th className="py-2 pr-3 text-right">Bid-Ask</th>
                    <th className="py-2 pr-3 text-right">Dealers</th>
                    <th className="py-2 text-right">Horizon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {securityLiquidity.map((row) => (
                    <tr key={row.securityId} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-sans">
                        <div className="font-medium text-slate-900">{row.description}</div>
                        <div className="text-[11px] text-slate-500">{row.sector}</div>
                      </td>
                      <td className="py-2 pr-3 text-right">{row.weightPct.toFixed(1)}%</td>
                      <td
                        className={`py-2 pr-3 text-right font-semibold ${
                          row.liquidityScore < 65
                            ? 'text-red-700'
                            : row.liquidityScore < 80
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {row.liquidityScore}
                      </td>
                      <td className="py-2 pr-3 text-right">${row.dailyVolumeUsdM.toLocaleString()}M</td>
                      <td className="py-2 pr-3 text-right">${row.issueSizeUsdM.toLocaleString()}M</td>
                      <td className="py-2 pr-3 text-right">{row.turnoverRatioPct.toFixed(2)}%</td>
                      <td className="py-2 pr-3 text-right">{row.bidAskBps.toFixed(1)} bps</td>
                      <td className="py-2 pr-3 text-right">{row.dealerQuotesCount}</td>
                      <td className="py-2 text-right font-sans text-slate-700 whitespace-nowrap">
                        {row.horizonBucket}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Volatility, Beta & Factor Exposures (RM-02) */}
          <Panel
            title="Portfolio Volatility, Beta &amp; Systematic Factor Exposures (RM-02)"
            subtitle="Annualized volatility, benchmark duration beta, 99% 10-day VaR/ES, and factor sensitivities per +100 bps move"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <KpiMetric
                  label="Annualized Volatility"
                  value={`${riskFactors.annualVolPct.toFixed(2)}%`}
                  subtext={`Tracking Error ${riskFactors.trackingErrorBps} bps`}
                />
                <KpiMetric
                  label="Duration Beta vs Bmk"
                  value={`${riskFactors.durationBeta.toFixed(2)}x`}
                  subtext={`Spread Beta ${riskFactors.creditSpreadBeta.toFixed(2)}x`}
                />
                <KpiMetric
                  label="99% 10-Day VaR / ES"
                  value={`${riskFactors.var99_10dPct.toFixed(2)}%`}
                  subtext={`Expected Shortfall ${riskFactors.expectedShortfallPct.toFixed(2)}%`}
                />
                <KpiMetric
                  label="Portfolio Expected Credit Loss"
                  value={`$${creditSummary.totalExpectedLossUsdM.toFixed(2)}M`}
                  subtext={`${creditSummary.totalExpectedLossBps.toFixed(1)} bps · Stressed $${creditSummary.totalStressedCreditLossUsdM.toFixed(2)}M`}
                />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="font-semibold text-slate-900">
                    VaR Methodology Comparison ({multiVarAndCarry.confidenceLevelPct}% · {multiVarAndCarry.holdingPeriodDays}-Day Holding)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-slate-500">Parametric</div>
                      <div className="font-semibold text-slate-900">{multiVarAndCarry.parametricVarPct.toFixed(2)}%</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Historical</div>
                      <div className="font-semibold text-slate-900">{multiVarAndCarry.historicalVarPct.toFixed(2)}%</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Monte Carlo</div>
                      <div className="font-semibold text-slate-900">{multiVarAndCarry.monteCarloVarPct.toFixed(2)}%</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Expected Shortfall</div>
                      <div className="font-semibold text-red-700">{multiVarAndCarry.expectedShortfallPct.toFixed(2)}%</div>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="font-semibold text-slate-900">
                    Yield, Carry &amp; Roll-Down Return Decomposition
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-slate-500">Yield to Worst</div>
                      <div className="font-semibold text-slate-900">{multiVarAndCarry.carryRoll.yieldToWorstPct.toFixed(2)}%</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Coupon Income</div>
                      <div className="font-semibold text-slate-900">{multiVarAndCarry.carryRoll.couponIncomePct.toFixed(2)}%</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Roll-Down / Repo</div>
                      <div className="font-semibold text-emerald-700">
                        +{multiVarAndCarry.carryRoll.rollDownBps} / {multiVarAndCarry.carryRoll.financingCarryBps} bps
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Exp. Total Return</div>
                      <div className="font-semibold text-emerald-700">{multiVarAndCarry.carryRoll.expectedTotalReturnPct.toFixed(2)}%</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Systematic Risk Factor</th>
                      <th className="py-2 pr-3">Portfolio Exposure</th>
                      <th className="py-2 pr-3 text-right">DV01 / +100bp Impact</th>
                      <th className="py-2 text-right">Active Tilt / Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {riskFactors.factors.map((f) => (
                      <tr key={f.factor} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 font-medium text-slate-900">{f.factor}</td>
                        <td className="py-2 pr-3 font-mono text-slate-700">{f.exposureValue}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-red-700">
                          -${Math.abs(f.sensitivityUsdMPer100bps).toFixed(2)}M
                        </td>
                        <td className="py-2 text-right font-mono text-slate-600">{f.activeTiltLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>

          {/* Credit Exposure Aggregation & Expected Loss (CR-01 to CR-05) */}
          <Panel
            title="Multi-Dimension Credit Aggregation, Expected Loss &amp; Covenant Monitor (CR-01 to CR-05)"
            subtitle="Slice portfolio credit exposure by obligor group, rating, country, maturity, and seniority with PD/LGD expected & stressed loss"
            action={
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="credit-dim-select" className="text-slate-600 font-medium">
                  Aggregate By
                </label>
                <select
                  id="credit-dim-select"
                  value={creditDimension}
                  onChange={(e) => setCreditDimension(e.target.value as CreditAggregationDimension)}
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded"
                >
                  <option value="obligorGroup">Obligor Group</option>
                  <option value="sector">Sector</option>
                  <option value="rating">Credit Rating</option>
                  <option value="country">Country</option>
                  <option value="maturityBucket">Maturity Bucket</option>
                  <option value="seniority">Seniority</option>
                </select>
              </div>
            }
          >
            <div className="space-y-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Aggregation Bucket</th>
                      <th className="py-2 pr-3 text-right">Issues</th>
                      <th className="py-2 pr-3 text-right">Exposure ($M)</th>
                      <th className="py-2 pr-3 text-right">% NAV</th>
                      <th className="py-2 pr-3 text-right">Expected Loss ($M)</th>
                      <th className="py-2 text-right">Stressed Credit Loss ($M)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {creditSummary.byDimension[creditDimension].map((b) => (
                      <tr key={b.key} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 font-sans font-medium text-slate-900">{b.key}</td>
                        <td className="py-2 pr-3 text-right text-slate-600">{b.securityCount}</td>
                        <td className="py-2 pr-3 text-right">${b.marketValueUsdM.toFixed(2)}M</td>
                        <td className="py-2 pr-3 text-right">{b.weightPct.toFixed(2)}%</td>
                        <td className="py-2 pr-3 text-right text-amber-800">${b.expectedLossUsdM.toFixed(3)}M</td>
                        <td className="py-2 text-right text-red-700">${b.stressedCreditLossUsdM.toFixed(3)}M</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto pt-3 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  Issuer &amp; Obligor Watchlist, PD / LGD &amp; Maturity Wall Detail
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Issuer · Obligor</th>
                      <th className="py-2 pr-3">Rating · Outlook</th>
                      <th className="py-2 pr-3 text-right">Exposure (% NAV)</th>
                      <th className="py-2 pr-3 text-right">Net Lev / Cov</th>
                      <th className="py-2 pr-3 text-right">1Y PD / LGD</th>
                      <th className="py-2 pr-3 text-right">Exp / Stressed Loss</th>
                      <th className="py-2 pr-3 text-right">Maturity Wall</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {creditSummary.issuerRows.map((iss) => (
                      <tr key={iss.issuerId} className="hover:bg-slate-50">
                        <td className="py-2 pr-3">
                          <div className="font-medium text-slate-900">
                            {iss.issuerName} <span className="font-mono text-slate-500">({iss.ticker})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">{iss.obligorGroup} · {iss.country}</div>
                        </td>
                        <td className="py-2 pr-3 font-mono text-slate-700">
                          {iss.rating} · {iss.outlook}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          ${iss.marketValueUsdM.toFixed(2)}M ({iss.weightPct.toFixed(1)}%)
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {iss.leverageRatio.toFixed(2)}x / {iss.interestCoverage.toFixed(1)}x
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {iss.pd1YrPct.toFixed(2)}% / {iss.lgdPct}%
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          ${iss.expectedLossUsdM.toFixed(3)}M / ${iss.stressedCreditLossUsdM.toFixed(3)}M
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {iss.nextMaturityWallYear} (${iss.maturityWallUsdM}M)
                        </td>
                        <td className="py-2 text-right">
                          <StatusIndicator
                            level={
                              iss.outlook === 'Watchlist Negative'
                                ? 'breach'
                                : iss.outlook === 'Negative'
                                  ? 'warning'
                                  : 'nominal'
                            }
                            label={iss.outlook}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>

          {/* CR-05: Automated Credit Triggers & Early-Warning Alerts */}
          <Panel
            title="Automated Credit Triggers &amp; Early-Warning Alerts (CR-05)"
            subtitle="Live surveillance across rating/outlook changes, leverage & coverage covenants, spreads, and maturity walls"
          >
            {creditAlerts.length === 0 ? (
              <p className="text-xs text-slate-500">All monitored issuers within nominal credit trigger thresholds.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {creditAlerts.map((alt) => (
                  <div key={alt.id} className="p-3 border border-slate-200 rounded-md space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {alt.issuerName} · {alt.triggerType}
                      </span>
                      <StatusIndicator
                        level={
                          alt.severity === 'Critical'
                            ? 'breach'
                            : alt.severity === 'High'
                              ? 'warning'
                              : 'pending'
                        }
                        label={alt.severity}
                      />
                    </div>
                    <div className="font-mono text-slate-700">
                      Observed: {alt.metricValue} vs Threshold: {alt.threshold} ({alt.portfolioWeightPct.toFixed(1)}% NAV)
                    </div>
                    <p className="text-slate-600">{alt.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}

      {subTab === 'resilience' && (
        <div className="space-y-5">
          {!opsPerm.allowed && <PermissionNotice message={opsPerm.reason ?? ''} />}

          {/* OR-02: Third-Party & AI Vendor Risk Register */}
          <Panel
            title="Third-Party, Custodian &amp; AI Vendor Risk Register (OR-02)"
            subtitle="Criticality classification, annual due diligence, exit plans, and failover controls"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Vendor · Category</th>
                    <th className="py-2 pr-3">Criticality</th>
                    <th className="py-2 pr-3">Last DD</th>
                    <th className="py-2 pr-3">Exit Plan</th>
                    <th className="py-2 pr-3">Primary Control</th>
                    <th className="py-2 text-right">Risk Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vendors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{v.vendorName}</div>
                        <div className="text-slate-500">{v.category}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-medium text-slate-700">{v.criticality}</td>
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{v.lastDueDiligence}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{v.exitPlanStatus}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{v.primaryControl}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <StatusIndicator
                          level={v.riskRating === 'Low' ? 'nominal' : 'warning'}
                          label={v.riskRating}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* OR-03 & OR-05: Cyber/DLP Security Events & Operational Risk Incidents */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Panel
              title="Cybersecurity, Access &amp; DLP Incident Log (OR-03)"
              subtitle="Confidentiality guardrails, API token hygiene, and remediation evidence"
              action={
                onAddCyberEvent && (
                  <button
                    type="button"
                    disabled={!opsPerm.allowed}
                    onClick={() => setShowNewCyberForm((v) => !v)}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                  >
                    {showNewCyberForm ? 'Cancel' : '+ Log Cyber Event'}
                  </button>
                )
              }
            >
              <div className="space-y-3 text-xs">
                {showNewCyberForm && onAddCyberEvent && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCyberTitle.trim()) return;
                      onAddCyberEvent({
                        title: newCyberTitle.trim(),
                        category: newCyberCat,
                        severity: newCyberSev,
                      });
                      setNewCyberTitle('');
                      setShowNewCyberForm(false);
                    }}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
                  >
                    <div>
                      <label htmlFor="cyb-title" className="block font-medium text-slate-700 mb-1">
                        Event / Guardrail Description
                      </label>
                      <input
                        id="cyb-title"
                        type="text"
                        value={newCyberTitle}
                        onChange={(e) => setNewCyberTitle(e.target.value)}
                        placeholder="e.g. Blocked bulk export attempt on custodian holdings feed"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="cyb-cat" className="block font-medium text-slate-700 mb-1">
                          Category
                        </label>
                        <select
                          id="cyb-cat"
                          value={newCyberCat}
                          onChange={(e) => setNewCyberCat(e.target.value as CyberSecurityEvent['category'])}
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="DLP Guardrail">DLP Guardrail</option>
                          <option value="Access Anomaly">Access Anomaly</option>
                          <option value="Vulnerability">Vulnerability</option>
                          <option value="Pen-Test Finding">Pen-Test Finding</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="cyb-sev" className="block font-medium text-slate-700 mb-1">
                          Severity
                        </label>
                        <select
                          id="cyb-sev"
                          value={newCyberSev}
                          onChange={(e) => setNewCyberSev(e.target.value as CyberSecurityEvent['severity'])}
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button type="submit" className="px-3 py-1 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded">
                        Record Cyber Event
                      </button>
                    </div>
                  </form>
                )}

                {cyberEvents.map((ev) => (
                  <div key={ev.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {ev.id} · {ev.category}
                      </span>
                      <StatusIndicator
                        level={ev.status === 'Remediated' ? 'nominal' : ev.severity === 'High' ? 'breach' : 'warning'}
                        label={`${ev.status} (${ev.severity})`}
                      />
                    </div>
                    <div className="font-medium text-slate-800">{ev.title}</div>
                    <div className="text-slate-500">
                      Owner: {ev.owner} · Detected {ev.detectedAt}
                    </div>
                    {ev.status === 'Open' && onRemediateCyberEvent ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Remediation note for ${ev.id}`}
                          value={cyberNoteMap[ev.id] ?? ''}
                          onChange={(e) => setCyberNoteMap((p) => ({ ...p, [ev.id]: e.target.value }))}
                          placeholder="Enter patch / scope restriction verification..."
                          className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          disabled={!opsPerm.allowed}
                          onClick={() =>
                            onRemediateCyberEvent(
                              ev.id,
                              cyberNoteMap[ev.id]?.trim() || 'Scoped service token to read-only audit endpoint and rotated key.'
                            )
                          }
                          className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                        >
                          Remediate
                        </button>
                      </div>
                    ) : (
                      <div className="p-2 bg-emerald-50 text-emerald-900 rounded">
                        Control Note: {ev.remediationNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Panel>

            <Panel
              title="Operational Incident &amp; Near-Miss Register (OR-05)"
              subtitle="Corporate actions, NAV recon exceptions, and root-cause corrective actions"
              action={
                onAddOpIncident && (
                  <button
                    type="button"
                    disabled={!opsPerm.allowed}
                    onClick={() => setShowNewOpForm((v) => !v)}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                  >
                    {showNewOpForm ? 'Cancel' : '+ Log Incident'}
                  </button>
                )
              }
            >
              <div className="space-y-3 text-xs">
                {showNewOpForm && onAddOpIncident && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newOpTitle.trim() || !newOpCause.trim()) return;
                      onAddOpIncident({
                        title: newOpTitle.trim(),
                        category: newOpCat,
                        severity: newOpSev,
                        rootCause: newOpCause.trim(),
                      });
                      setNewOpTitle('');
                      setNewOpCause('');
                      setShowNewOpForm(false);
                    }}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
                  >
                    <div>
                      <label htmlFor="op-title" className="block font-medium text-slate-700 mb-1">
                        Incident Title
                      </label>
                      <input
                        id="op-title"
                        type="text"
                        value={newOpTitle}
                        onChange={(e) => setNewOpTitle(e.target.value)}
                        placeholder="e.g. Delayed BVAL close curve snap on Agency MBS"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="op-cat" className="block font-medium text-slate-700 mb-1">
                          Category
                        </label>
                        <select
                          id="op-cat"
                          value={newOpCat}
                          onChange={(e) => setNewOpCat(e.target.value as OperationalIncident['category'])}
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="Pricing Exception">Pricing Exception</option>
                          <option value="Corporate Action">Corporate Action</option>
                          <option value="NAV Recon">NAV Recon</option>
                          <option value="Vendor SLA">Vendor SLA</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="op-sev" className="block font-medium text-slate-700 mb-1">
                          Severity
                        </label>
                        <select
                          id="op-sev"
                          value={newOpSev}
                          onChange={(e) => setNewOpSev(e.target.value as OperationalIncident['severity'])}
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="op-cause" className="block font-medium text-slate-700 mb-1">
                        Preliminary Root Cause
                      </label>
                      <input
                        id="op-cause"
                        type="text"
                        value={newOpCause}
                        onChange={(e) => setNewOpCause(e.target.value)}
                        placeholder="Summary of root cause and desk impact..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button type="submit" className="px-3 py-1 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded">
                        Record Incident
                      </button>
                    </div>
                  </form>
                )}

                {opIncidents.map((inc) => (
                  <div key={inc.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {inc.id} · {inc.category}
                      </span>
                      <StatusIndicator
                        level={inc.status === 'Closed' ? 'nominal' : 'warning'}
                        label={`${inc.status} (${inc.severity})`}
                      />
                    </div>
                    <div className="font-medium text-slate-800">{inc.title}</div>
                    <p className="text-slate-600">{inc.rootCause}</p>
                    {inc.status === 'Open' && onCloseOpIncident ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Closure evidence for ${inc.id}`}
                          value={opEvidenceMap[inc.id] ?? ''}
                          onChange={(e) => setOpEvidenceMap((p) => ({ ...p, [inc.id]: e.target.value }))}
                          placeholder="Enter corrective action evidence..."
                          className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          disabled={!opsPerm.allowed}
                          onClick={() =>
                            onCloseOpIncident(
                              inc.id,
                              opEvidenceMap[inc.id]?.trim() || 'Verified corrective runbook and custodian tie-out.'
                            )
                          }
                          className="px-2.5 py-1 font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                        >
                          Close Incident
                        </button>
                      </div>
                    ) : (
                      <div className="p-2 bg-emerald-50 text-emerald-900 rounded">
                        Closure Evidence: {inc.closureEvidence}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* OR-04: Business Continuity & Disaster Recovery Drills */}
          <Panel
            title="Business Continuity &amp; Disaster Recovery Drills (OR-04)"
            subtitle="RTO / RPO resilience targets for OMS, compliance engine, and golden-source books"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Drill Scenario · Scope</th>
                    <th className="py-2 pr-3 text-right">Target RTO / RPO</th>
                    <th className="py-2 pr-3 text-right">Achieved RTO / RPO</th>
                    <th className="py-2 pr-3">Last Tested</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bcpDrills.map((dr) => (
                    <tr key={dr.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{dr.scenario}</div>
                        <div className="text-slate-500">{dr.systemScope}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {dr.rtoTargetMinutes}m / {dr.rpoTargetMinutes}m
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {dr.achievedRtoMinutes}m / {dr.achievedRpoMinutes}m
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{dr.lastTestedAt}</td>
                      <td className="py-2.5 pr-3">
                        <StatusIndicator
                          level={dr.status === 'Passed' ? 'nominal' : 'pending'}
                          label={dr.status}
                        />
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {onRunBcpDrill && (
                          <button
                            type="button"
                            disabled={!opsPerm.allowed}
                            onClick={() => onRunBcpDrill(dr.id)}
                            className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 rounded"
                          >
                            Run Failover Test
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

