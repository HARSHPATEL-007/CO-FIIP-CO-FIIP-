import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, FileText, Search } from 'lucide-react';
import {
  ClientMandateRequest,
  ClientRecord,
  ClientReport,
  ClientServiceInquiry,
  CustomerWorkspaceId,
  Issuer,
  Mandate,
  Order,
  Portfolio,
  PortfolioMetrics,
  Position,
  Security,
  StressScenario,
} from '../../domain/types';
import {
  calculateLiquidityStress,
  runStressScenario,
} from '../../domain/analytics';
import {
  buildClientHoldingsRows,
  buildCouponSchedule,
  ClientHoldingRow,
  evaluateCustomerMandateStanding,
} from '../../domain/clientPortal';
import { AttributionWaterfallChart, KeyRateBarChart } from '../charts/SvgCharts';
import { KpiMetric, Panel, StatusIndicator } from '../ui/DataPrimitives';

export function CustomerPortalViews({
  activeTab,
  onSelectTab,
  client,
  mandate,
  portfolio,
  metrics,
  positions,
  securities,
  issuers,
  orders,
  scenarios,
  reports,
  mandateRequests,
  serviceInquiries,
  onSubmitMandateRequest,
  onSubmitServiceInquiry,
}: {
  activeTab: CustomerWorkspaceId;
  onSelectTab: (tab: CustomerWorkspaceId) => void;
  client: ClientRecord;
  mandate: Mandate;
  portfolio: Portfolio;
  metrics: PortfolioMetrics;
  positions: Position[];
  securities: Security[];
  issuers: Issuer[];
  orders: Order[];
  scenarios: StressScenario[];
  reports: ClientReport[];
  mandateRequests: ClientMandateRequest[];
  serviceInquiries: ClientServiceInquiry[];
  onSubmitMandateRequest: (req: Omit<ClientMandateRequest, 'id' | 'createdAt' | 'status'>) => void;
  onSubmitServiceInquiry: (inq: Omit<ClientServiceInquiry, 'id' | 'createdAt' | 'status'>) => string;
}) {
  // Holdings filter & selection
  const [searchTerm, setSearchTerm] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | 'TREASURY' | 'MBS' | 'IG_CORP' | 'HY'>('ALL');
  const [selectedHolding, setSelectedHolding] = useState<ClientHoldingRow | null>(null);

  // Mandate amendment request state
  const [reqDurationMax, setReqDurationMax] = useState(String(mandate.rules.durationMaxYears));
  const [reqHyCap, setReqHyCap] = useState(String(mandate.rules.maxHighYieldPct));
  const [reqSummary, setReqSummary] = useState('');
  const [reqNotice, setReqNotice] = useState<string | null>(null);

  // Stress simulator state
  const [selectedScenarioId, setSelectedScenarioId] = useState(scenarios[0].id);
  const [customRateShockBps, setCustomRateShockBps] = useState(100);
  const [customSpreadShockBps, setCustomSpreadShockBps] = useState(40);
  const [useCustomShock, setUseCustomShock] = useState(false);
  const [redemptionPct, setRedemptionPct] = useState(20);

  // Reports & AI plain-language summary + support form
  const portfolioReports = useMemo(() => {
    const matched = reports.filter((r) => r.portfolioId === portfolio.id);
    return matched.length > 0 ? matched : reports;
  }, [reports, portfolio.id]);
  const [selectedReportId, setSelectedReportId] = useState(portfolioReports[0].id);
  const activeReport = portfolioReports.find((r) => r.id === selectedReportId) ?? portfolioReports[0];

  const [aiBriefText, setAiBriefText] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [inqTopic, setInqTopic] = useState<ClientServiceInquiry['topic']>('Mandate Consultation');
  const [inqMessage, setInqMessage] = useState('');
  const [inqConfirm, setInqConfirm] = useState<string | null>(null);
  const [inqError, setInqError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedHolding(null);
    setReqDurationMax(String(mandate.rules.durationMaxYears));
    setReqHyCap(String(mandate.rules.maxHighYieldPct));
    setReqNotice(null);
    setSelectedReportId(portfolioReports[0].id);
    setAiBriefText(null);
    setAiError(null);
    setInqConfirm(null);
  }, [portfolio.id, mandate.id, mandate.rules.durationMaxYears, mandate.rules.maxHighYieldPct, portfolioReports]);

  const holdings = useMemo(
    () => buildClientHoldingsRows(portfolio, positions, securities),
    [portfolio, positions, securities]
  );

  const couponSchedule = useMemo(
    () => buildCouponSchedule(portfolio, positions, securities),
    [portfolio, positions, securities]
  );

  const mandateStandings = useMemo(
    () => evaluateCustomerMandateStanding(metrics, mandate),
    [metrics, mandate]
  );

  const totalAnnualIncomeUsdM = useMemo(
    () => couponSchedule.reduce((sum, q) => sum + q.totalIncomeUsdM, 0),
    [couponSchedule]
  );

  const filteredHoldings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return holdings.filter((h) => {
      if (sectorFilter === 'TREASURY' && h.sector !== 'US Treasury' && h.sector !== 'Sovereign & Supra') return false;
      if (sectorFilter === 'MBS' && h.sector !== 'Agency MBS') return false;
      if (
        sectorFilter === 'IG_CORP' &&
        !['IG Financials', 'IG Technology', 'IG Industrials', 'IG Utilities'].includes(h.sector)
      ) {
        return false;
      }
      if (sectorFilter === 'HY' && h.sector !== 'High Yield') return false;
      if (!q) return true;
      return (
        h.description.toLowerCase().includes(q) ||
        h.issuerName.toLowerCase().includes(q) ||
        h.isin.toLowerCase().includes(q) ||
        h.sector.toLowerCase().includes(q)
      );
    });
  }, [holdings, searchTerm, sectorFilter]);

  const activeScenario = useMemo<StressScenario>(() => {
    if (useCustomShock) {
      return {
        id: 'custom-client',
        name: `Custom Shock (${customRateShockBps >= 0 ? '+' : ''}${customRateShockBps} bps Rates / +${customSpreadShockBps} bps Spreads)`,
        description: 'Client-defined parallel interest rate and credit spread shock.',
        rateShift2yBps: customRateShockBps,
        rateShift10yBps: customRateShockBps,
        rateShift30yBps: customRateShockBps,
        igSpreadShockBps: customSpreadShockBps,
        hySpreadShockBps: Math.round(customSpreadShockBps * 2.4),
      };
    }
    return scenarios.find((s) => s.id === selectedScenarioId) ?? scenarios[0];
  }, [useCustomShock, customRateShockBps, customSpreadShockBps, scenarios, selectedScenarioId]);

  const stressResult = useMemo(
    () => runStressScenario(portfolio, positions, securities, activeScenario),
    [portfolio, positions, securities, activeScenario]
  );

  const liquidityResult = useMemo(
    () => calculateLiquidityStress(portfolio, positions, securities, redemptionPct),
    [portfolio, positions, securities, redemptionPct]
  );

  const portfolioOrders = useMemo(
    () => orders.filter((o) => o.portfolioId === portfolio.id),
    [orders, portfolio.id]
  );

  const selectedIssuer = selectedHolding
    ? issuers.find((i) => i.id === selectedHolding.issuerId) ?? null
    : null;

  const handleGenerateClientSummary = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/client-narrative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portfolioName: portfolio.name,
          period: activeReport.period,
          mandateVersion: mandate.currentVersion,
          portfolioReturnPct: activeReport.portfolioReturnPct,
          benchmarkReturnPct: activeReport.benchmarkReturnPct,
          activeReturnBps: activeReport.activeReturnBps,
          attributionBps: activeReport.attributionBps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? 'Unable to generate plain-language brief.');
      } else if (data.narrative) {
        setAiBriefText(data.narrative);
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Network error contacting AI summary service.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadStatement = () => {
    const content = [
      `CO-FIIP OFFICIAL CLIENT PORTFOLIO STATEMENT`,
      `Client: ${client.name}`,
      `Portfolio: ${portfolio.name} (Account ${mandate.accountCode})`,
      `Report: ${activeReport.title} (${activeReport.period})`,
      `Mandate Version: ${mandate.currentVersion} | Snapshot: ${activeReport.dataSnapshotId}`,
      `------------------------------------------------------------`,
      `Total Portfolio NAV: $${metrics.totalNavUsdM.toFixed(2)}M`,
      `Portfolio Return: +${activeReport.portfolioReturnPct.toFixed(2)}% vs Benchmark +${activeReport.benchmarkReturnPct.toFixed(2)}% (+${activeReport.activeReturnBps} bps Active)`,
      `Effective Duration: ${metrics.effectiveDuration.toFixed(2)} yrs | Yield to Maturity: ${metrics.yieldToMaturityPct.toFixed(2)}% | Avg Credit Quality: ${metrics.avgRatingLabel}`,
      `Projected 12M Coupon & Cash Income: $${totalAnnualIncomeUsdM.toFixed(2)}M`,
      activeReport.sectionsIncluded?.length
        ? `Included Sections: ${activeReport.sectionsIncluded.join(', ')}`
        : '',
      ``,
      `OFFICIAL COMMENTARY (${activeReport.complianceStatus}):`,
      activeReport.aiNarrativeEdited,
      ``,
      `TOP HOLDINGS:`,
      ...holdings.slice(0, 8).map(
        (h) => `- ${h.description} (${h.isin}): $${h.marketValueUsdM.toFixed(2)}M (${h.weightPct.toFixed(2)}%) · Yield ${h.yieldToMaturityPct.toFixed(2)}%`
      ),
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${mandate.fundCode}-statement-${activeReport.id}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleMandateRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqSummary.trim()) return;
    onSubmitMandateRequest({
      clientId: client.id,
      mandateId: mandate.id,
      requestedBy: client.governanceOwner,
      summary: reqSummary.trim(),
      proposedDurationMaxYears: Number(reqDurationMax) || mandate.rules.durationMaxYears,
      proposedMaxHighYieldPct: Number(reqHyCap) || mandate.rules.maxHighYieldPct,
    });
    setReqNotice('Mandate amendment request submitted for Compliance and Portfolio Management review.');
    setReqSummary('');
  };

  const handleSupportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqMessage.trim()) {
      setInqError('Please describe your question or instruction before submitting.');
      return;
    }
    setInqError(null);
    const id = onSubmitServiceInquiry({
      clientId: client.id,
      senderName: client.governanceOwner,
      senderEmail: client.id === 'cli-01' ? 'h.lindqvist@nset-endowment.org' : 'm.vance@pmpr-pension.org',
      organization: client.name,
      topic: inqTopic,
      message: inqMessage.trim(),
    });
    setInqConfirm(`Inquiry ${id} logged with your Client Service team.`);
    setInqMessage('');
  };

  const overallActionCount = mandateStandings.filter((s) => s.standing === 'Action Required').length;

  return (
    <div className="space-y-6">
      {/* 1. MY PORTFOLIO */}
      {activeTab === 'portfolio' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight text-balance">
                Portfolio Overview &amp; Income Summary
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Benchmark: {mandate.rules.benchmarkName} · Custody Snapshot SNAP-20261202-1430Z
              </p>
            </div>
            <StatusIndicator
              level={overallActionCount > 0 ? 'breach' : 'nominal'}
              label={overallActionCount > 0 ? `${overallActionCount} Mandate Review Item` : 'Mandate In Compliance'}
            />
          </div>

          {/* 4 Customer KPI Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiMetric
              label="Total Account Value"
              value={`$${metrics.totalNavUsdM.toFixed(2)}M`}
              subtext={`Cash Reserve $${metrics.cashUsdM.toFixed(2)}M (${metrics.cashPct.toFixed(1)}%)`}
            />
            <KpiMetric
              label="QTD Net Performance"
              value={`+${activeReport.portfolioReturnPct.toFixed(2)}%`}
              subtext={`+${activeReport.activeReturnBps} bps vs Benchmark (+${activeReport.benchmarkReturnPct.toFixed(2)}%)`}
              tone="positive"
            />
            <KpiMetric
              label="Portfolio Yield & Quality"
              value={`${metrics.yieldToMaturityPct.toFixed(2)}%`}
              subtext={`Avg Rating ${metrics.avgRatingLabel} · Duration ${metrics.effectiveDuration.toFixed(2)} yrs`}
            />
            <KpiMetric
              label="12-Month Projected Income"
              value={`$${totalAnnualIncomeUsdM.toFixed(2)}M`}
              subtext="From scheduled bond coupons & T-bills"
              tone="positive"
            />
          </div>

          {/* Sector Allocation + Coupon Income Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6">
              <Panel
                title="Asset Allocation by Fixed-Income Sector"
                subtitle="Current custody-reconciled exposure against your mandate guidelines"
              >
                <div className="space-y-3">
                  {Object.entries(metrics.sectorWeights)
                    .sort(([, a], [, b]) => b - a)
                    .map(([sector, weight]) => (
                      <div key={sector} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-800">{sector}</span>
                          <span className="font-mono tabular-nums text-slate-700">{weight.toFixed(1)}%</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-700 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(2, weight))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </Panel>
            </div>

            <div className="lg:col-span-6">
              <Panel
                title="Projected 12-Month Coupon & Cash Income"
                subtitle="Expected quarterly distributions based on settled bond par holdings"
                action={
                  <button
                    type="button"
                    onClick={() => onSelectTab('holdings')}
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Inspect All Holdings
                  </button>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Quarter</th>
                        <th className="py-2 pr-3 text-right">Bond Coupons</th>
                        <th className="py-2 pr-3 text-right">T-Bill Cash</th>
                        <th className="py-2 text-right">Total Expected</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {couponSchedule.map((q) => (
                        <tr key={q.quarterLabel}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{q.quarterLabel}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                            ${q.couponIncomeUsdM.toFixed(2)}M
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">
                            ${q.tBillIncomeUsdM.toFixed(2)}M
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            ${q.totalIncomeUsdM.toFixed(2)}M
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>
          </div>

          {/* Commentary + Key-Rate Sensitivity + Recent Decisions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6">
              <Panel
                title="Latest Portfolio Commentary"
                subtitle={`${activeReport.period} · ${activeReport.complianceStatus}`}
                action={
                  <button
                    type="button"
                    onClick={handleGenerateClientSummary}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    {aiLoading ? 'Summarizing...' : 'Ask Gemini Plain Brief'}
                  </button>
                }
              >
                <div className="space-y-3 text-xs">
                  {activeReport.complianceStatus === 'Distributed' ? (
                    <p className="text-slate-700 leading-relaxed">{activeReport.aiNarrativeEdited}</p>
                  ) : (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-900">
                      <span className="font-semibold">Pending Compliance Approval (RP-05 / CM-05): </span>
                      Formal {activeReport.period} quarterly narrative is held by Compliance prior to official release. Reconciled portfolio metrics and attribution remain live above; switch Statement Period to Q3 2026 for distributed historical commentary.
                    </div>
                  )}
                  {aiError && (
                    <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                      {aiError}
                    </div>
                  )}
                  {aiBriefText && (
                    <div className="p-3 bg-slate-50 rounded-md space-y-1">
                      <div className="font-semibold text-slate-900">
                        On-Demand Plain-Language Summary (DA-09 Redacted · Non-Official Preview)
                      </div>
                      <p className="text-slate-700 leading-relaxed">{aiBriefText}</p>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-slate-500">
                    <span>Mandate {mandate.currentVersion} Verified</span>
                    <button
                      type="button"
                      onClick={() => onSelectTab('reports')}
                      className="text-blue-700 font-medium hover:underline"
                    >
                      Open Official Statement Pack
                    </button>
                  </div>
                </div>
              </Panel>
            </div>

            <div className="lg:col-span-6">
              <Panel
                title="Recent Portfolio Decisions & Rationale"
                subtitle="Every allocation change documented with pre-trade mandate clearance"
              >
                <div className="space-y-3 text-xs">
                  {portfolioOrders.length === 0 ? (
                    <p className="text-slate-500">No recent orders recorded for this account.</p>
                  ) : (
                    portfolioOrders.slice(0, 4).map((ord) => (
                      <div key={ord.id} className="pb-3 last:pb-0 border-b last:border-b-0 border-slate-100 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900">
                            {ord.side} ${ord.parUsdM.toFixed(1)}M {ord.securityDesc}
                          </span>
                          <span className="font-mono text-slate-500 whitespace-nowrap">{ord.status}</span>
                        </div>
                        <p className="text-slate-600">{ord.rationale}</p>
                        <div className="text-slate-500">
                          {ord.createdAt} · Pre-trade compliance: {ord.complianceStatus}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {/* 2. HOLDINGS & INCOME */}
      {activeTab === 'holdings' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                Settled Bond Holdings &amp; Credit Transparency
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Search by issuer, bond, or ISIN · Select any holding to inspect issuer credit covenants
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto max-w-full">
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search bond holdings"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search issuer or ISIN..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-full"
                />
              </div>
              <div className="flex flex-wrap sm:inline-flex p-0.5 bg-slate-100 rounded-md text-xs max-w-full">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'TREASURY', label: 'Sovereign' },
                    { id: 'MBS', label: 'Agency MBS' },
                    { id: 'IG_CORP', label: 'IG Corp' },
                    { id: 'HY', label: 'High Yield' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSectorFilter(tab.id)}
                    className={`px-2.5 py-1 font-medium rounded transition-colors whitespace-nowrap ${
                      sectorFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className={selectedHolding ? 'lg:col-span-8' : 'lg:col-span-12'}>
              <Panel title={`Holdings Schedule (${filteredHoldings.length} Positions)`}>
                {filteredHoldings.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                    <p>No holdings match your current search or sector filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setSectorFilter('ALL');
                      }}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-md font-medium"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-medium">
                          <th className="py-2 pr-3">Security · ISIN</th>
                          <th className="py-2 pr-3">Sector · Rating</th>
                          <th className="py-2 pr-3 text-right">Market Value</th>
                          <th className="py-2 pr-3 text-right">Weight</th>
                          <th className="py-2 pr-3 text-right">Yield</th>
                          <th className="py-2 pr-3 text-right">Duration</th>
                          <th className="py-2 text-right">Liquidity Tier</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredHoldings.map((h) => {
                          const isSelected = selectedHolding?.securityId === h.securityId;
                          return (
                            <tr
                              key={h.securityId}
                              className={isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                            >
                              <td className="py-2.5 pr-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedHolding(h)}
                                  className="text-left font-medium text-blue-700 hover:underline"
                                >
                                  {h.description}
                                </button>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {h.isin} · Mat {h.maturityDate}
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">
                                <div>{h.sector}</div>
                                <div className="font-mono text-slate-500">{h.rating}</div>
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-medium text-slate-900">
                                ${h.marketValueUsdM.toFixed(2)}M
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                                {h.weightPct.toFixed(2)}%
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                                {h.yieldToMaturityPct.toFixed(2)}%
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                                {h.effectiveDuration.toFixed(2)}y
                              </td>
                              <td className="py-2.5 text-right text-slate-600 whitespace-nowrap">
                                {h.liquidityTier}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>

            {selectedHolding && (
              <div className="lg:col-span-4">
                <Panel
                  title={selectedHolding.issuerName}
                  subtitle={`${selectedHolding.description} · ${selectedHolding.rating}`}
                  action={
                    <button
                      type="button"
                      onClick={() => setSelectedHolding(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Close
                    </button>
                  }
                >
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="text-slate-500">Annual Coupon Income</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          ${selectedHolding.annualIncomeUsdM.toFixed(2)}M / yr
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">OAS Spread</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          {selectedHolding.oasBps} bps
                        </div>
                      </div>
                    </div>

                    {selectedIssuer && (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="text-slate-500">Net Leverage</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                              {selectedIssuer.leverageRatio.toFixed(2)}x
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Interest Coverage</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                              {selectedIssuer.interestCoverage.toFixed(1)}x
                            </div>
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 mb-1">Key Covenant Protections</div>
                          <ul className="list-disc pl-4 text-slate-600 space-y-1">
                            {selectedIssuer.covenants.map((cov, idx) => (
                              <li key={idx}>{cov}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded text-slate-600 leading-relaxed">
                          <span className="font-medium text-slate-800">Latest Research Monitoring: </span>
                          {selectedIssuer.recentCreditEvents[0]}
                        </div>
                      </>
                    )}
                  </div>
                </Panel>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. MANDATE GUARDRAILS */}
      {activeTab === 'mandate' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Investment Mandate Guardrails &amp; Amendment Requests
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Active Policy {mandate.currentVersion} · Enforced automatically before any portfolio trade executes
            </p>
          </div>

          <Panel
            title="Live Mandate Compliance Scorecard"
            subtitle={`Governing ${portfolio.name} (${mandate.fundCode})`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-4">Investment Rule</th>
                    <th className="py-2 pr-4">Client Mandate Limit</th>
                    <th className="py-2 pr-4 text-right">Current Portfolio</th>
                    <th className="py-2 text-right">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mandateStandings.map((item) => (
                    <tr key={item.ruleLabel}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{item.ruleLabel}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600">{item.mandateLimit}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {item.currentValue}
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusIndicator
                          level={
                            item.standing === 'Action Required'
                              ? 'breach'
                              : item.standing === 'Watch'
                                ? 'warning'
                                : 'nominal'
                          }
                          label={item.standing}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 mt-4 border-t border-slate-200 text-xs">
              <div>
                <div className="font-medium text-slate-700">ESG Exclusions</div>
                <div className="text-slate-600 mt-1">{mandate.rules.esgExclusions.join(' · ')}</div>
              </div>
              <div>
                <div className="font-medium text-slate-700">Excluded Countries</div>
                <div className="font-mono text-slate-600 mt-1">{mandate.rules.excludedCountries.join(', ')}</div>
              </div>
              <div>
                <div className="font-medium text-slate-700">Restricted Issuers &amp; Securities</div>
                <div className="text-red-700 mt-1">
                  {[
                    ...mandate.rules.restrictedSecurityIds.map(
                      (id) => securities.find((s) => s.id === id)?.description ?? id
                    ),
                    ...mandate.rules.restrictedIssuerIds.map(
                      (id) => issuers.find((i) => i.id === id)?.name ?? id
                    ),
                  ].join(' · ') || 'None'}
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6">
              <Panel
                title="Request Mandate Guideline Amendment"
                subtitle="Submitted requests require Compliance verification and formal investment-policy sign-off"
              >
                <form onSubmit={handleMandateRequestSubmit} className="space-y-4 text-xs">
                  {reqNotice && (
                    <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>{reqNotice}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="req-dur-max" className="block font-medium text-slate-700 mb-1">
                        Proposed Max Duration (yrs)
                      </label>
                      <input
                        id="req-dur-max"
                        type="number"
                        step="0.1"
                        value={reqDurationMax}
                        onChange={(e) => setReqDurationMax(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="req-hy-cap" className="block font-medium text-slate-700 mb-1">
                        Proposed Max High Yield (%)
                      </label>
                      <input
                        id="req-hy-cap"
                        type="number"
                        step="0.5"
                        value={reqHyCap}
                        onChange={(e) => setReqHyCap(e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="req-rationale" className="block font-medium text-slate-700 mb-1">
                      Board / Committee Rationale
                    </label>
                    <textarea
                      id="req-rationale"
                      rows={3}
                      value={reqSummary}
                      onChange={(e) => setReqSummary(e.target.value)}
                      placeholder="Describe the requested guideline adjustment and board approval reference..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!reqSummary.trim()}
                      className="px-4 py-2 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
                    >
                      Submit Mandate Request
                    </button>
                  </div>
                </form>
              </Panel>
            </div>

            <div className="lg:col-span-6">
              <Panel title="Mandate Amendment Request Queue" subtitle="Tracked across Client Governance & Compliance">
                {mandateRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No pending mandate amendment requests.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {mandateRequests.map((req) => (
                      <div key={req.id} className="pb-3 last:pb-0 border-b last:border-b-0 border-slate-100 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">{req.id}</span>
                          <StatusIndicator level="pending" label={req.status} />
                        </div>
                        <p className="text-slate-700">{req.summary}</p>
                        <div className="text-slate-500">
                          Requested by {req.requestedBy} · {req.createdAt}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          </div>
        </div>
      )}

      {/* 4. STRESS SIMULATOR */}
      {activeTab === 'stress' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Interactive Portfolio Stress &amp; Liquidity Protection
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Test how interest-rate shifts, credit widening, or client redemptions impact your account value
            </p>
          </div>

          <Panel
            title="What Happens to My Portfolio Under Market Stress?"
            subtitle="Choose an institutional stress scenario or simulate custom rate and credit spread shocks"
            action={
              <div className="inline-flex p-0.5 bg-slate-100 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => setUseCustomShock(false)}
                  className={`px-3 py-1 font-medium rounded ${!useCustomShock ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                >
                  Scenarios
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomShock(true)}
                  className={`px-3 py-1 font-medium rounded ${useCustomShock ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
                >
                  Custom Shock
                </button>
              </div>
            }
          >
            <div className="space-y-5">
              {!useCustomShock ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {scenarios.map((sc) => {
                    const active = sc.id === selectedScenarioId;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setSelectedScenarioId(sc.id)}
                        className={`text-left p-3.5 rounded-lg border transition-colors ${
                          active ? 'border-blue-600 bg-blue-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">{sc.name}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{sc.description}</div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  <div>
                    <div className="flex justify-between font-medium text-slate-700 mb-1">
                      <label htmlFor="cust-rate-slider">Interest Rate Shift (Parallel)</label>
                      <span className="font-mono tabular-nums">
                        {customRateShockBps >= 0 ? `+${customRateShockBps}` : customRateShockBps} bps
                      </span>
                    </div>
                    <input
                      id="cust-rate-slider"
                      type="range"
                      min={-150}
                      max={300}
                      step={25}
                      value={customRateShockBps}
                      onChange={(e) => setCustomRateShockBps(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-medium text-slate-700 mb-1">
                      <label htmlFor="cust-spread-slider">Corporate Credit Spread Widening</label>
                      <span className="font-mono tabular-nums">+{customSpreadShockBps} bps</span>
                    </div>
                    <input
                      id="cust-spread-slider"
                      type="range"
                      min={0}
                      max={250}
                      step={10}
                      value={customSpreadShockBps}
                      onChange={(e) => setCustomSpreadShockBps(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                <KpiMetric
                  label="Estimated Stress Impact"
                  value={`${stressResult.pnlUsdM < 0 ? '-' : '+'}$${Math.abs(stressResult.pnlUsdM).toFixed(2)}M`}
                  subtext={`${stressResult.pnlPct.toFixed(2)}% of Account Value`}
                  tone={stressResult.pnlUsdM < 0 ? 'danger' : 'positive'}
                />
                <KpiMetric
                  label="Projected Portfolio Value"
                  value={`$${stressResult.postStressNavUsdM.toFixed(2)}M`}
                  subtext={`Post-Stress Yield ${stressResult.postStressYieldPct.toFixed(2)}%`}
                />
                <KpiMetric
                  label="Post-Stress Duration"
                  value={`${stressResult.postStressDuration.toFixed(2)} yrs`}
                  subtext={`99% 10-Day VaR ${stressResult.postStressVarPct.toFixed(2)}%`}
                />
                <KpiMetric
                  label="Redemption Coverage (T+5)"
                  value={`${liquidityResult.t5CoverageRatio.toFixed(2)}x`}
                  subtext={`Under ${redemptionPct}% withdrawal scenario`}
                  tone={liquidityResult.status === 'Nominal' ? 'positive' : 'warning'}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
                <div className="lg:col-span-7">
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    Key-Rate Yield Curve Sensitivity (Years across Tenors)
                  </div>
                  <KeyRateBarChart before={metrics.keyRateDurations} />
                </div>
                <div className="lg:col-span-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="cust-redemption-select" className="font-semibold text-slate-900">
                      Test Withdrawal Readiness
                    </label>
                    <select
                      id="cust-redemption-select"
                      value={redemptionPct}
                      onChange={(e) => setRedemptionPct(Number(e.target.value))}
                      className="px-2.5 py-1 border border-slate-200 rounded bg-white font-mono max-w-full"
                    >
                      <option value={10}>10% Withdrawal</option>
                      <option value={20}>20% Withdrawal</option>
                      <option value={35}>35% Withdrawal</option>
                    </select>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Under a {redemptionPct}% cash withdrawal (${liquidityResult.redemptionCashRequiredUsdM.toFixed(1)}M),
                    your portfolio covers required cash <span className="font-mono font-semibold text-slate-900">{liquidityResult.t5CoverageRatio.toFixed(2)}x</span> within 5 business days with an estimated liquidation cost of just{' '}
                    <span className="font-mono font-semibold text-slate-900">${liquidityResult.estimatedFireSaleLossUsdM.toFixed(2)}M</span>.
                  </p>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* 5. STATEMENTS & SUPPORT */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                Official Client Statements &amp; Service Desk
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Custody-reconciled performance attribution · Compliance verified before client release
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto min-w-0 max-w-full">
              <label htmlFor="client-report-select" className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
                Statement Period
              </label>
              <select
                id="client-report-select"
                value={activeReport.id}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="w-full sm:w-auto sm:max-w-xs max-w-full min-w-0 truncate px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md"
              >
                {portfolioReports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.period})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Panel
            title={`${activeReport.title} · ${activeReport.period}`}
            subtitle={`Mandate ${activeReport.mandateVersion} · Snapshot ${activeReport.dataSnapshotId} · Status: ${activeReport.complianceStatus}`}
            action={
              <button
                type="button"
                disabled={activeReport.complianceStatus !== 'Distributed'}
                title={
                  activeReport.complianceStatus !== 'Distributed'
                    ? 'Pending Compliance Officer sign-off before client download'
                    : 'Download compliance-verified statement'
                }
                onClick={handleDownloadStatement}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {activeReport.complianceStatus === 'Distributed'
                  ? 'Download Statement'
                  : 'Compliance Sign-Off Pending'}
              </button>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-500">Portfolio Return</div>
                    <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      +{activeReport.portfolioReturnPct.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Benchmark</div>
                    <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      +{activeReport.benchmarkReturnPct.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Active Return</div>
                    <div className="text-lg font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                      +{activeReport.activeReturnBps} bps
                    </div>
                  </div>
                </div>
                <AttributionWaterfallChart attributionBps={activeReport.attributionBps} />
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="font-semibold text-slate-900">Official Fiduciary Commentary</div>
                {activeReport.complianceStatus === 'Distributed' ? (
                  <p className="text-slate-700 leading-relaxed">{activeReport.aiNarrativeEdited}</p>
                ) : (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-900 leading-relaxed">
                    <span className="font-semibold">Distribution Blocked (CM-05 / RP-05): </span>
                    Unapproved AI-assisted draft commentary is restricted from client distribution or download until Compliance Officer sign-off is completed on the Fiduciary Desk.
                  </div>
                )}
                {activeReport.sectionsIncluded && activeReport.sectionsIncluded.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeReport.sectionsIncluded.map((sec) => (
                      <span
                        key={sec}
                        className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 rounded"
                      >
                        {sec}
                      </span>
                    ))}
                  </div>
                )}
                <div className="pt-3 border-t border-slate-100 text-slate-500 space-y-1">
                  <div>Recipients: {activeReport.recipients.join(' · ')}</div>
                  <div>
                    {activeReport.approvedBy
                      ? `Compliance Approved by ${activeReport.approvedBy} · ${activeReport.distributedAt}`
                      : 'Pending Compliance officer sign-off prior to official quarterly distribution.'}
                  </div>
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6">
              <Panel
                title="Contact Client Service & Fiduciary Support"
                subtitle="Send a statement question, liquidity notice, or portfolio review request"
              >
                <form onSubmit={handleSupportSubmit} className="space-y-3 text-xs">
                  {inqError && (
                    <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                      {inqError}
                    </div>
                  )}
                  {inqConfirm && (
                    <div role="status" className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-emerald-900">
                      {inqConfirm}
                    </div>
                  )}
                  <div>
                    <label htmlFor="support-topic" className="block font-medium text-slate-700 mb-1">
                      Topic
                    </label>
                    <select
                      id="support-topic"
                      value={inqTopic}
                      onChange={(e) => setInqTopic(e.target.value as ClientServiceInquiry['topic'])}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Mandate Consultation">Mandate Consultation</option>
                      <option value="Redemption / Cash Notice">Redemption / Cash Notice</option>
                      <option value="Statement Question">Statement Question</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="support-message" className="block font-medium text-slate-700 mb-1">
                      Message for Client Service
                    </label>
                    <textarea
                      id="support-message"
                      rows={3}
                      value={inqMessage}
                      onChange={(e) => setInqMessage(e.target.value)}
                      placeholder="How can your portfolio management and client service team help?"
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                    >
                      Send to Client Service
                    </button>
                  </div>
                </form>
              </Panel>
            </div>

            <div className="lg:col-span-6">
              <Panel title="Recent Client Service Inquiries" subtitle="Tracked with timestamp and assignment status">
                {serviceInquiries.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No client service inquiries logged yet.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {serviceInquiries.map((inq) => (
                      <div key={inq.id} className="pb-3 last:pb-0 border-b last:border-b-0 border-slate-100 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">
                            {inq.id} · {inq.topic}
                          </span>
                          <StatusIndicator level={inq.status === 'Resolved' ? 'nominal' : 'pending'} label={inq.status} />
                        </div>
                        <p className="text-slate-700">{inq.message}</p>
                        {inq.responseNote && (
                          <div className="p-2 bg-emerald-50 border border-emerald-200 rounded text-emerald-900">
                            Client Service Response: {inq.responseNote}
                          </div>
                        )}
                        <div className="text-slate-500">
                          {inq.senderName} ({inq.organization}) · {inq.createdAt}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
