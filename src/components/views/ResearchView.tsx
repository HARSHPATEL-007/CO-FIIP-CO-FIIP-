import React, { useState } from 'react';
import {
  AIBrief,
  CreditRating,
  Issuer,
  MacroIndicator,
  PrimaryIssuanceEvent,
  ResearchNote,
  ScreenerFilterInput,
  SectorResearchCoverage,
  Security,
  UserRole,
  WatchlistEntry,
} from '../../domain/types';
import { screenFixedIncomeSecurities } from '../../domain/analytics';
import { canPerformAction } from '../../domain/compliance';
import { Panel, PermissionNotice, SectionTabs, StatusIndicator } from '../ui/DataPrimitives';

type ResearchTab = 'credit' | 'macro' | 'compare';

export function ResearchView({
  activeRole,
  issuers,
  securities,
  researchNotes,
  aiBriefs,
  macroIndicators,
  sectorResearch = [],
  primaryIssuance = [],
  watchlist = [],
  onAddResearchNote,
  onAddAIBrief,
  onReviewAIBrief,
  onLogCreditEvent,
  onLogDisclosureCompare,
  onAddWatchlistEntry,
  onApproveWatchlistEntry,
  onRemoveWatchlistEntry,
}: {
  activeRole: UserRole;
  issuers: Issuer[];
  securities: Security[];
  researchNotes: ResearchNote[];
  aiBriefs: AIBrief[];
  macroIndicators: MacroIndicator[];
  sectorResearch?: SectorResearchCoverage[];
  primaryIssuance?: PrimaryIssuanceEvent[];
  watchlist?: WatchlistEntry[];
  onAddResearchNote: (note: Omit<ResearchNote, 'id' | 'createdAt'>) => void;
  onAddAIBrief: (brief: AIBrief) => void;
  onReviewAIBrief: (
    briefId: string,
    decision: 'Approved for IC' | 'Rejected',
    editedSummary: string,
    reviewNotes: string
  ) => void;
  onLogCreditEvent?: (
    issuerId: string,
    payload: {
      rating: Issuer['rating'];
      outlook: Issuer['outlook'];
      eventText: string;
      pd1YrPct: number;
    }
  ) => void;
  onLogDisclosureCompare?: (issuerAName: string, issuerBName: string, summary: string) => void;
  onAddWatchlistEntry?: (entry: {
    targetType: 'Issuer' | 'Security';
    targetId: string;
    targetName: string;
    rating: CreditRating;
    reason: string;
  }) => void;
  onApproveWatchlistEntry?: (entryId: string) => void;
  onRemoveWatchlistEntry?: (entryId: string) => void;
}) {
  const [researchTab, setResearchTab] = useState<ResearchTab>('credit');
  const [selectedIssuerId, setSelectedIssuerId] = useState(issuers[8]?.id ?? issuers[0].id); // Default Charter (has pending AI brief)
  const [compareIssuerId, setCompareIssuerId] = useState(issuers[6]?.id ?? issuers[1].id);
  const [screenerQuery, setScreenerQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [minRatingFilter, setMinRatingFilter] = useState<CreditRating | 'ALL'>('ALL');
  const [minYieldFilter, setMinYieldFilter] = useState<number>(0);
  const [minLiquidityFilter, setMinLiquidityFilter] = useState<number>(0);
  const [maxDurationFilter, setMaxDurationFilter] = useState<number>(30);
  const [esgFilter, setEsgFilter] = useState<NonNullable<ScreenerFilterInput['esgFilter']>>('ALL');
  const [showWatchlistForm, setShowWatchlistForm] = useState(false);
  const [watchTargetId, setWatchTargetId] = useState(issuers[0]?.id ?? 'iss-01');
  const [watchReason, setWatchReason] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<{
    comparisonSummary: string;
    covenantWinner: string;
    keyDifferences: string[];
    limitations: string;
    modelVersion: string;
  } | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  // Analyst Note Form
  const [conviction, setConviction] = useState<'Overweight' | 'Neutral' | 'Underweight'>('Neutral');
  const [targetSpreadBps, setTargetSpreadBps] = useState('95');
  const [thesis, setThesis] = useState('');
  const [catalysts, setCatalysts] = useState('');
  const [keyRisks, setKeyRisks] = useState('');
  const [reviewDate, setReviewDate] = useState('2027-03-01');

  // Human review edit buffers & Credit Event form (RS-05)
  const [editSummaries, setEditSummaries] = useState<Record<string, string>>({});
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [showCreditEventForm, setShowCreditEventForm] = useState(false);
  const [eventRating, setEventRating] = useState<Issuer['rating']>(issuers[0].rating);
  const [eventOutlook, setEventOutlook] = useState<Issuer['outlook']>('Negative');
  const [eventPd, setEventPd] = useState('1.85');
  const [eventText, setEventText] = useState('');
  const [creditEventBanner, setCreditEventBanner] = useState<string | null>(null);

  const selectedIssuer = issuers.find((i) => i.id === selectedIssuerId) ?? issuers[0];
  const compareIssuer = issuers.find((i) => i.id === compareIssuerId) ?? issuers[1] ?? issuers[0];
  const issuerSecurities = securities.filter((s) => s.issuerId === selectedIssuer.id);
  const issuerNotes = researchNotes.filter((n) => n.issuerId === selectedIssuer.id);
  const issuerBriefs = aiBriefs.filter((b) => b.issuerId === selectedIssuer.id);

  const screenedRows = screenFixedIncomeSecurities(securities, issuers, watchlist, {
    query: screenerQuery,
    sector: sectorFilter,
    minRating: minRatingFilter,
    minYieldPct: minYieldFilter,
    maxDurationYrs: maxDurationFilter,
    minLiquidityScore: minLiquidityFilter,
    esgFilter,
  });

  const sectors = ['ALL', ...Array.from(new Set(securities.map((s) => s.sector)))];
  const reviewPerm = canPerformAction(activeRole, 'APPROVE_AI_BRIEF');
  const creditEventPerm = canPerformAction(activeRole, 'LOG_CREDIT_EVENT');
  const watchlistPerm = canPerformAction(activeRole, 'MANAGE_WATCHLIST');

  const handleCompareIssuers = async () => {
    setCompareLoading(true);
    setCompareError(null);
    try {
      const res = await fetch('/api/ai/compare-issuers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issuerA: selectedIssuer, issuerB: compareIssuer }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCompareError(data.error ?? 'Failed to compare issuer disclosures.');
      } else {
        setCompareResult(data);
        onLogDisclosureCompare?.(selectedIssuer.name, compareIssuer.name, data.comparisonSummary ?? '');
      }
    } catch (err: unknown) {
      setCompareError(err instanceof Error ? err.message : 'Network error comparing issuers.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleGenerateBrief = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/research-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuerName: selectedIssuer.name,
          ticker: selectedIssuer.ticker,
          sector: selectedIssuer.sector,
          rating: selectedIssuer.rating,
          outlook: selectedIssuer.outlook,
          leverageRatio: selectedIssuer.leverageRatio,
          interestCoverage: selectedIssuer.interestCoverage,
          covenants: selectedIssuer.covenants,
          recentCreditEvents: selectedIssuer.recentCreditEvents,
          filingExcerpt: selectedIssuer.filingExcerpt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? 'Unable to generate AI research brief.');
      } else {
        const newBrief: AIBrief = {
          id: `aib-${Date.now()}`,
          issuerId: selectedIssuer.id,
          issuerName: selectedIssuer.name,
          modelVersion: data.modelVersion ?? 'gemini-4-hydrogen',
          generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
          originalSummary: data.summary,
          editedSummary: data.summary,
          covenantHighlights: data.covenantHighlights ?? [],
          keyRisks: data.keyRisks ?? [],
          citedSources: data.citedSources ?? [],
          confidenceScore: Number(data.confidenceScore ?? 0.85),
          limitations: data.limitations ?? 'Grounded on provided filing excerpt.',
          reviewStatus: 'Pending Analyst Review',
        };
        onAddAIBrief(newBrief);
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Network error calling AI service.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!thesis.trim()) return;
    onAddResearchNote({
      issuerId: selectedIssuer.id,
      issuerName: selectedIssuer.name,
      author: `${activeRole} User`,
      authorRole: activeRole,
      conviction,
      targetSpreadBps: Number(targetSpreadBps) || 80,
      thesis: thesis.trim(),
      catalysts: catalysts.trim() || 'Quarterly earnings & curve repricing',
      keyRisks: keyRisks.trim() || 'Macro spread widening',
      reviewDate: reviewDate || '2027-03-01',
    });
    setThesis('');
    setCatalysts('');
    setKeyRisks('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Fixed-Income Credit Research &amp; AI Covenant Briefs
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Relative-value screener · Issuer covenants &amp; financials · Mandatory analyst review before IC publication
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SectionTabs<ResearchTab>
            active={researchTab}
            onChange={setResearchTab}
            tabs={[
              { id: 'credit', label: 'Credit & AI Briefs' },
              { id: 'macro', label: 'Macro & Rates Monitor', count: macroIndicators.length },
              { id: 'compare', label: 'Issuer Comparison & RV' },
            ]}
          />
          <div className="flex items-center gap-2">
            <label htmlFor="issuer-select" className="text-xs font-medium text-slate-600">
              Active Issuer
            </label>
            <select
              id="issuer-select"
              value={selectedIssuer.id}
              onChange={(e) => {
                setSelectedIssuerId(e.target.value);
                setAiError(null);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md"
            >
              {issuers.map((iss) => (
                <option key={iss.id} value={iss.id}>
                  {iss.ticker} — {iss.name} ({iss.rating})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {researchTab === 'macro' && (
        <div className="space-y-5">
          <Panel
            title="Macroeconomic, Rates, Central Bank &amp; Issuance Research (RS-02)"
            subtitle="Sovereign curve, inflation expectations, policy trajectory, corporate fundamentals & primary market flows"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Domain</th>
                    <th className="py-2 pr-3">Indicator</th>
                    <th className="py-2 pr-3 font-mono">Current Level</th>
                    <th className="py-2 pr-3 font-mono">Prior</th>
                    <th className="py-2 pr-3">Regime</th>
                    <th className="py-2">Fixed-Income Strategy Takeaway</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {macroIndicators.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-800 whitespace-nowrap">{m.category}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{m.metric}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-900">{m.currentValue}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">{m.priorValue}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusIndicator
                          level={m.regimeSignal === 'Accommodative' ? 'nominal' : m.regimeSignal === 'Watch' ? 'warning' : 'pending'}
                          label={m.regimeSignal}
                        />
                      </td>
                      <td className="py-2.5 text-slate-600">{m.commentary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {(sectorResearch.length > 0 || primaryIssuance.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {sectorResearch.length > 0 && (
                <div className="lg:col-span-7">
                  <Panel
                    title="9-Sector Fixed-Income Research Coverage Matrix"
                    subtitle="Financials, Utilities, Energy, Industrials, Consumer, Real Estate, Sovereigns, Municipals &amp; Structured"
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-medium">
                            <th className="py-2 pr-3">Sector · Analyst</th>
                            <th className="py-2 pr-3">View</th>
                            <th className="py-2 pr-3 text-right">Med OAS</th>
                            <th className="py-2">Fundamental Catalyst</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sectorResearch.map((sr) => (
                            <tr key={sr.id} className="hover:bg-slate-50">
                              <td className="py-2 pr-3 whitespace-nowrap">
                                <div className="font-semibold text-slate-900">{sr.sectorName}</div>
                                <div className="text-[11px] text-slate-500">{sr.leadAnalyst} · {sr.fundamentalTrend}</div>
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap">
                                <StatusIndicator
                                  level={
                                    sr.spreadView === 'Overweight'
                                      ? 'nominal'
                                      : sr.spreadView === 'Underweight'
                                        ? 'warning'
                                        : 'pending'
                                  }
                                  label={sr.spreadView}
                                />
                              </td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                                {sr.oasMedianBps} bps
                              </td>
                              <td className="py-2 text-slate-600">{sr.keyCatalyst}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Panel>
                </div>
              )}

              {primaryIssuance.length > 0 && (
                <div className="lg:col-span-5">
                  <Panel
                    title="Primary Issuance Calendar &amp; ETF Flows"
                    subtitle="New-issue concessions (NIC), bid-to-cover &amp; technical flow appetite"
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-medium">
                            <th className="py-2 pr-3">Issuer · Tenor</th>
                            <th className="py-2 pr-3 text-right">Size · NIC</th>
                            <th className="py-2 pr-3 text-right">ETF Flow</th>
                            <th className="py-2 text-right">Book</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {primaryIssuance.map((ni) => (
                            <tr key={ni.id}>
                              <td className="py-2.5 pr-3">
                                <div className="font-medium text-slate-900">{ni.issuer}</div>
                                <div className="text-[11px] text-slate-500">{ni.sector} · {ni.tenor}</div>
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <div>${ni.dealSizeUsdM}M</div>
                                <div className="text-[11px] text-emerald-700">+{ni.newIssueConcessionBps} bps NIC</div>
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                +${ni.etfFlowUsdM}M
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <div className="font-mono font-semibold text-slate-800">{ni.bidToCoverX.toFixed(1)}x</div>
                                <div className="text-[11px] text-slate-500">{ni.status}</div>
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
          )}
        </div>
      )}

      {researchTab === 'compare' && (
        <div className="space-y-5">
          <Panel
            title="Side-by-Side Issuer Disclosure & Covenant Comparison (RS-07)"
            subtitle="Deterministic fundamental comparison with optional Gemini filing comparison"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="compare-issuer-b" className="text-xs text-slate-600">Compare with</label>
                <select
                  id="compare-issuer-b"
                  value={compareIssuer.id}
                  onChange={(e) => {
                    setCompareIssuerId(e.target.value);
                    setCompareResult(null);
                  }}
                  className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded"
                >
                  {issuers.map((iss) => (
                    <option key={iss.id} value={iss.id}>{iss.ticker} — {iss.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCompareIssuers}
                  disabled={compareLoading}
                  className="px-3 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded whitespace-nowrap"
                >
                  {compareLoading ? 'Comparing...' : 'Compare Disclosures via Gemini'}
                </button>
              </div>
            }
          >
            {compareError && (
              <div role="alert" className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                {compareError}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-4">Credit Attribute</th>
                    <th className="py-2 pr-4">{selectedIssuer.name} ({selectedIssuer.ticker})</th>
                    <th className="py-2">{compareIssuer.name} ({compareIssuer.ticker})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 pr-4 text-slate-500">Rating · Outlook</td>
                    <td className="py-2 pr-4 font-mono font-medium">{selectedIssuer.rating} · {selectedIssuer.outlook}</td>
                    <td className="py-2 font-mono font-medium">{compareIssuer.rating} · {compareIssuer.outlook}</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-slate-500">Net Leverage / Int Coverage</td>
                    <td className="py-2 pr-4 font-mono tabular-nums">{selectedIssuer.leverageRatio.toFixed(2)}x / {selectedIssuer.interestCoverage.toFixed(1)}x</td>
                    <td className="py-2 font-mono tabular-nums">{compareIssuer.leverageRatio.toFixed(2)}x / {compareIssuer.interestCoverage.toFixed(1)}x</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-slate-500">1Y PD / LGD Recovery Assumption</td>
                    <td className="py-2 pr-4 font-mono tabular-nums">{selectedIssuer.pd1YrPct}% PD / {100 - selectedIssuer.lgdPct}% Rec</td>
                    <td className="py-2 font-mono tabular-nums">{compareIssuer.pd1YrPct}% PD / {100 - compareIssuer.lgdPct}% Rec</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-slate-500">Maturity Wall</td>
                    <td className="py-2 pr-4 font-mono tabular-nums">{selectedIssuer.nextMaturityWallYear} (${selectedIssuer.maturityWallUsdM}M)</td>
                    <td className="py-2 font-mono tabular-nums">{compareIssuer.nextMaturityWallYear} (${compareIssuer.maturityWallUsdM}M)</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 text-slate-500">Key Covenants</td>
                    <td className="py-2 pr-4 text-slate-700">{selectedIssuer.covenants.join(' · ')}</td>
                    <td className="py-2 text-slate-700">{compareIssuer.covenants.join(' · ')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {compareResult && (
              <div className="mt-4 p-3.5 bg-slate-50 rounded-md text-xs space-y-2">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>AI Disclosure Comparison · Stronger Covenant Profile: {compareResult.covenantWinner}</span>
                  <span className="font-mono text-slate-500">{compareResult.modelVersion}</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{compareResult.comparisonSummary}</p>
                <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                  {compareResult.keyDifferences.map((d, i) => <li key={i}>{d}</li>)}
                </ul>
                <div className="text-slate-500">Limitations: {compareResult.limitations}</div>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Issuer Deep Dive + AI Brief Human Review Gate */}
      {researchTab === 'credit' && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 space-y-5">
          <Panel
            title={`${selectedIssuer.name} (${selectedIssuer.ticker})`}
            subtitle={`${selectedIssuer.sector} · ${selectedIssuer.country} · Obligor: ${selectedIssuer.obligorGroup}`}
          >
            <div className="grid grid-cols-2 gap-3 text-xs pb-4 border-b border-slate-200">
              <div>
                <div className="text-slate-500">Rating / Outlook</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {selectedIssuer.rating} · {selectedIssuer.outlook}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Leverage / Coverage</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                  {selectedIssuer.leverageRatio.toFixed(2)}x / {selectedIssuer.interestCoverage.toFixed(1)}x
                </div>
              </div>
              <div>
                <div className="text-slate-500">Liquidity Headroom</div>
                <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                  ${selectedIssuer.liquidityHeadroomUsdM.toLocaleString()}M
                </div>
              </div>
              <div>
                <div className="text-slate-500">Maturity Wall ({selectedIssuer.nextMaturityWallYear})</div>
                <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                  ${selectedIssuer.maturityWallUsdM.toLocaleString()}M · PD {selectedIssuer.pd1YrPct}%
                </div>
              </div>
            </div>

            <div className="pt-3 space-y-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900 mb-1">Key Covenants</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {selectedIssuer.covenants.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="font-semibold text-slate-900">Recent Credit Events &amp; Rating Actions (RS-05)</div>
                  {onLogCreditEvent && (
                    <button
                      type="button"
                      disabled={!creditEventPerm.allowed}
                      title={creditEventPerm.reason}
                      onClick={() => {
                        setEventRating(selectedIssuer.rating);
                        setEventOutlook(selectedIssuer.outlook);
                        setEventPd(String(selectedIssuer.pd1YrPct));
                        setShowCreditEventForm((v) => !v);
                      }}
                      className="px-2 py-0.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:text-slate-400 disabled:border-slate-200 disabled:bg-slate-50 rounded whitespace-nowrap"
                    >
                      {showCreditEventForm ? 'Cancel' : '+ Log Rating Action'}
                    </button>
                  )}
                </div>
                {creditEventBanner && (
                  <div role="status" className="mb-2 p-2 bg-emerald-50 border border-emerald-200 rounded text-emerald-800">
                    {creditEventBanner}
                  </div>
                )}
                {showCreditEventForm && onLogCreditEvent && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!eventText.trim()) return;
                      onLogCreditEvent(selectedIssuer.id, {
                        rating: eventRating,
                        outlook: eventOutlook,
                        eventText: eventText.trim(),
                        pd1YrPct: Math.max(0.01, Number(eventPd) || selectedIssuer.pd1YrPct),
                      });
                      setCreditEventBanner(`Updated ${selectedIssuer.ticker} credit profile (${eventRating} / ${eventOutlook}) and synced ERM & Risk alerts.`);
                      setEventText('');
                      setShowCreditEventForm(false);
                    }}
                    className="mb-2 p-2.5 bg-slate-50 border border-slate-200 rounded space-y-2"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="ce-rating" className="block font-medium text-slate-700 mb-0.5">Rating</label>
                        <select
                          id="ce-rating"
                          value={eventRating}
                          onChange={(e) => setEventRating(e.target.value as Issuer['rating'])}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                        >
                          {['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'B+', 'CCC'].map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ce-outlook" className="block font-medium text-slate-700 mb-0.5">Outlook</label>
                        <select
                          id="ce-outlook"
                          value={eventOutlook}
                          onChange={(e) => setEventOutlook(e.target.value as Issuer['outlook'])}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                        >
                          <option value="Stable">Stable</option>
                          <option value="Positive">Positive</option>
                          <option value="Negative">Negative</option>
                          <option value="Watchlist Negative">Watchlist Negative</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ce-pd" className="block font-medium text-slate-700 mb-0.5">1Y PD (%)</label>
                        <input
                          id="ce-pd"
                          type="number"
                          step="0.05"
                          min="0.01"
                          value={eventPd}
                          onChange={(e) => setEventPd(e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ce-desc" className="block font-medium text-slate-700 mb-0.5">Rating Action / Restructuring Event</label>
                      <input
                        id="ce-desc"
                        type="text"
                        required
                        value={eventText}
                        onChange={(e) => setEventText(e.target.value)}
                        placeholder="e.g. Moody's placed issuer on review for downgrade following margin miss."
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button type="submit" className="px-2.5 py-1 text-white bg-blue-700 hover:bg-blue-800 rounded font-medium">
                        Record Event &amp; Sync Risk Alerts
                      </button>
                    </div>
                  </form>
                )}
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {selectedIssuer.recentCreditEvents.map((ev, idx) => (
                    <li key={idx}>{ev}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Latest Filing Excerpt</div>
                <p className="text-slate-600 leading-relaxed bg-slate-50 p-2.5 rounded border border-slate-200">
                  {selectedIssuer.filingExcerpt}
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">
                  Outstanding Securities ({issuerSecurities.length})
                </div>
                <div className="space-y-1">
                  {issuerSecurities.map((s) => (
                    <div key={s.id} className="flex justify-between font-mono tabular-nums text-slate-700">
                      <span className="truncate pr-2">{s.description}</span>
                      <span>
                        {s.yieldToMaturityPct.toFixed(2)}% / +{s.oasBps}bps
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          {/* Analyst Note Entry (RS-04) */}
          <Panel title="Record Analyst Credit Note" subtitle="Internal investment thesis, target spread & review date">
            <form onSubmit={handleSaveNote} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="note-conviction" className="block font-medium text-slate-700 mb-1">
                    Conviction
                  </label>
                  <select
                    id="note-conviction"
                    value={conviction}
                    onChange={(e) => setConviction(e.target.value as 'Overweight' | 'Neutral' | 'Underweight')}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="Overweight">Overweight</option>
                    <option value="Neutral">Neutral</option>
                    <option value="Underweight">Underweight</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="note-spread" className="block font-medium text-slate-700 mb-1">
                    Target OAS (bps)
                  </label>
                  <input
                    id="note-spread"
                    type="number"
                    value={targetSpreadBps}
                    onChange={(e) => setTargetSpreadBps(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="note-review-date" className="block font-medium text-slate-700 mb-1">
                    Next Review Date
                  </label>
                  <input
                    id="note-review-date"
                    type="date"
                    value={reviewDate}
                    onChange={(e) => setReviewDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="note-thesis" className="block font-medium text-slate-700 mb-1">
                  Investment Thesis
                </label>
                <textarea
                  id="note-thesis"
                  rows={2}
                  value={thesis}
                  onChange={(e) => setThesis(e.target.value)}
                  placeholder="Credit view, balance sheet trajectory, relative value..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="note-catalysts" className="block font-medium text-slate-700 mb-1">
                    Key Catalysts
                  </label>
                  <input
                    id="note-catalysts"
                    type="text"
                    value={catalysts}
                    onChange={(e) => setCatalysts(e.target.value)}
                    placeholder="Deleveraging milestones, rating action..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="note-risks" className="block font-medium text-slate-700 mb-1">
                    Key Credit Risks
                  </label>
                  <input
                    id="note-risks"
                    type="text"
                    value={keyRisks}
                    onChange={(e) => setKeyRisks(e.target.value)}
                    placeholder="Refinancing wall, covenant headroom..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!thesis.trim()}
                  className="px-3 py-1.5 font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md"
                >
                  Publish Analyst Note
                </button>
              </div>
            </form>

            {issuerNotes.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-200 space-y-2.5">
                {issuerNotes.map((n) => (
                  <div key={n.id} className="text-xs space-y-1">
                    <div className="flex items-center justify-between font-medium text-slate-900">
                      <span>
                        {n.conviction} · Target {n.targetSpreadBps} bps
                      </span>
                      <span className="text-slate-500 font-mono">{n.createdAt}</span>
                    </div>
                    <p className="text-slate-600">{n.thesis}</p>
                    <div className="text-slate-500">
                      Catalysts: {n.catalysts} · Risks: {n.keyRisks}
                    </div>
                    <div className="text-slate-500">
                      Author: {n.author} · Next Review: <span className="font-mono">{n.reviewDate}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* AI Filing & Covenant Brief + Mandatory Human Review Gate (RS-07 / RS-08) */}
        <div className="xl:col-span-7 space-y-5">
          <Panel
            title="AI Filing & Covenant Brief (Human-in-the-Loop Gate)"
            subtitle="Powered by server-side Gemini · Citations & limitations enforced · Cannot enter IC pack without analyst approval"
            action={
              <button
                type="button"
                onClick={handleGenerateBrief}
                disabled={aiLoading}
                className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-md whitespace-nowrap"
              >
                {aiLoading ? 'Analyzing Filing...' : 'Generate AI Credit Brief'}
              </button>
            }
          >
            {aiError && (
              <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {aiError}
              </div>
            )}

            {!reviewPerm.allowed && (
              <div className="mb-4">
                <PermissionNotice message={reviewPerm.reason ?? ''} />
              </div>
            )}

            {issuerBriefs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                No AI brief generated for {selectedIssuer.name} yet. Click &ldquo;Generate AI Credit Brief&rdquo; to extract covenants and filing highlights.
              </div>
            ) : (
              <div className="space-y-5">
                {issuerBriefs.map((brief) => {
                  const currentEdit = editSummaries[brief.id] ?? brief.editedSummary;
                  const currentNote = reviewNotesMap[brief.id] ?? '';
                  const isPending = brief.reviewStatus === 'Pending Analyst Review';

                  return (
                    <div key={brief.id} className="p-4 border border-slate-200 rounded-lg space-y-3 bg-slate-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-500 font-mono">
                          {brief.modelVersion} · {brief.generatedAt} · Confidence {(brief.confidenceScore * 100).toFixed(0)}%
                        </div>
                        <StatusIndicator
                          level={
                            brief.reviewStatus === 'Approved for IC'
                              ? 'nominal'
                              : brief.reviewStatus === 'Rejected'
                                ? 'breach'
                                : 'pending'
                          }
                          label={brief.reviewStatus}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`brief-summary-${brief.id}`}
                          className="block text-xs font-semibold text-slate-900 mb-1"
                        >
                          {isPending ? 'Editable AI Draft Summary (Verify Before Approval)' : 'Reviewed Summary'}
                        </label>
                        {isPending ? (
                          <textarea
                            id={`brief-summary-${brief.id}`}
                            rows={4}
                            value={currentEdit}
                            onChange={(e) =>
                              setEditSummaries((prev) => ({ ...prev, [brief.id]: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-md leading-relaxed"
                          />
                        ) : (
                          <p className="text-xs text-slate-800 bg-white p-3 rounded border border-slate-200 leading-relaxed">
                            {brief.editedSummary}
                          </p>
                        )}
                      </div>

                      {brief.originalSummary !== brief.editedSummary && (
                        <div className="text-xs text-slate-500 bg-white p-2.5 rounded border border-slate-200">
                          <span className="font-medium text-slate-700">Retained Original AI Output: </span>
                          {brief.originalSummary}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-800 mb-1">Covenant Extractions</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                            {brief.covenantHighlights.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800 mb-1">Flagged Credit Risks</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                            {brief.keyRisks.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 pt-2 border-t border-slate-200 space-y-1">
                        <div>
                          <span className="font-medium text-slate-800">Cited Sources: </span>
                          {brief.citedSources.join(' · ')}
                        </div>
                        <div>
                          <span className="font-medium text-slate-800">Limitations: </span>
                          {brief.limitations}
                        </div>
                      </div>

                      {isPending ? (
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-end gap-2">
                          <div className="flex-1 min-w-[200px]">
                            <label
                              htmlFor={`review-note-${brief.id}`}
                              className="block text-xs font-medium text-slate-700 mb-1"
                            >
                              Analyst Verification Note
                            </label>
                            <input
                              id={`review-note-${brief.id}`}
                              type="text"
                              value={currentNote}
                              onChange={(e) =>
                                setReviewNotesMap((prev) => ({ ...prev, [brief.id]: e.target.value }))
                              }
                              placeholder="Confirm figures against primary filing..."
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={!reviewPerm.allowed}
                            onClick={() =>
                              onReviewAIBrief(
                                brief.id,
                                'Approved for IC',
                                currentEdit,
                                currentNote || 'Verified against primary 10-Q filing.'
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
                          >
                            Approve for IC
                          </button>
                          <button
                            type="button"
                            disabled={!reviewPerm.allowed}
                            onClick={() =>
                              onReviewAIBrief(
                                brief.id,
                                'Rejected',
                                currentEdit,
                                currentNote || 'Rejected due to incomplete covenant context.'
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:text-slate-400 rounded-md whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-600 pt-2 border-t border-slate-200">
                          Reviewed by <span className="font-medium text-slate-900">{brief.reviewer}</span> at{' '}
                          <span className="font-mono">{brief.reviewedAt}</span> — {brief.reviewNotes}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Relative-Value & ESG Screener (RS-06 / Sec 4.2) */}
          <Panel
            title="Fixed-Income Relative-Value &amp; ESG Screener (Sec. 4.2)"
            subtitle="Screen universe by issuer/ISIN, sector, rating floor, yield, duration, liquidity &amp; ESG exclusion status"
            action={
              <span className="text-xs font-mono text-slate-500">
                {screenedRows.length} / {securities.length} securities
              </span>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-3">
              <input
                type="search"
                aria-label="Search screener by issuer or security"
                value={screenerQuery}
                onChange={(e) => setScreenerQuery(e.target.value)}
                placeholder="Issuer / ISIN / bond..."
                className="col-span-2 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded"
              />
              <select
                aria-label="Filter screener by sector"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded"
              >
                {sectors.map((s) => (
                  <option key={s} value={s}>
                    {s === 'ALL' ? 'All Sectors' : s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter screener by minimum rating"
                value={minRatingFilter}
                onChange={(e) => setMinRatingFilter(e.target.value as CreditRating | 'ALL')}
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded font-mono"
              >
                <option value="ALL">Min Rat: All</option>
                <option value="AAA">AAA Only</option>
                <option value="AA-">AA- &amp; Above</option>
                <option value="A-">A- &amp; Above</option>
                <option value="BBB-">IG (BBB-)</option>
              </select>
              <select
                aria-label="Filter screener by minimum yield"
                value={minYieldFilter}
                onChange={(e) => setMinYieldFilter(Number(e.target.value))}
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded font-mono"
              >
                <option value={0}>Min YTM: All</option>
                <option value={4.5}>YTM &gt;= 4.5%</option>
                <option value={5.0}>YTM &gt;= 5.0%</option>
                <option value={6.0}>YTM &gt;= 6.0%</option>
              </select>
              <select
                aria-label="Filter screener by max duration"
                value={maxDurationFilter}
                onChange={(e) => setMaxDurationFilter(Number(e.target.value))}
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded font-mono"
              >
                <option value={30}>Max Dur: All</option>
                <option value={5}>Dur &lt;= 5y</option>
                <option value={10}>Dur &lt;= 10y</option>
              </select>
              <select
                aria-label="Filter screener by ESG profile"
                value={esgFilter}
                onChange={(e) => setEsgFilter(e.target.value as NonNullable<ScreenerFilterInput['esgFilter']>)}
                className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded"
              >
                <option value="ALL">ESG: All</option>
                <option value="AA+ Only">ESG AA / AAA Only</option>
                <option value="Exclude ESG Flagged">Exclude ESG Flagged</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="screener-min-liq" className="text-slate-600">Min Liquidity</label>
                <select
                  id="screener-min-liq"
                  aria-label="Filter screener by minimum liquidity"
                  value={minLiquidityFilter}
                  onChange={(e) => setMinLiquidityFilter(Number(e.target.value))}
                  className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded font-mono"
                >
                  <option value={0}>All</option>
                  <option value={75}>&gt;= 75</option>
                  <option value={85}>&gt;= 85</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScreenerQuery('');
                  setSectorFilter('ALL');
                  setMinRatingFilter('ALL');
                  setMinYieldFilter(0);
                  setMaxDurationFilter(30);
                  setMinLiquidityFilter(0);
                  setEsgFilter('ALL');
                }}
                className="text-blue-700 hover:underline font-medium"
              >
                Reset Screener Filters
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Security</th>
                    <th className="py-2 pr-3">Sector</th>
                    <th className="py-2 pr-3">Rating</th>
                    <th className="py-2 pr-3">ESG</th>
                    <th className="py-2 pr-3 text-right">YTM</th>
                    <th className="py-2 pr-3 text-right">OAS</th>
                    <th className="py-2 pr-3 text-right">Dur</th>
                    <th className="py-2 pr-3 text-right">Liq</th>
                    <th className="py-2 text-right">Watchlist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {screenedRows.map(({ security: sec, esgScore, onWatchlist }) => (
                    <tr
                      key={sec.id}
                      className={`hover:bg-slate-50 ${sec.issuerId === selectedIssuer.id ? 'bg-blue-50/40' : ''}`}
                    >
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => setSelectedIssuerId(sec.issuerId)}
                          className="text-left font-medium text-slate-900 hover:text-blue-700"
                        >
                          {sec.description}
                        </button>
                      </td>
                      <td className="py-2 pr-3 text-slate-600 whitespace-nowrap">{sec.sector}</td>
                      <td className="py-2 pr-3 font-mono text-slate-800">{sec.rating}</td>
                      <td className="py-2 pr-3 font-mono whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                            esgScore === 'Excluded'
                              ? 'bg-red-100 text-red-800'
                              : esgScore === 'BB'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {esgScore}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-900">
                        {sec.yieldToMaturityPct.toFixed(2)}%
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {sec.oasBps} bps
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {sec.effectiveDuration.toFixed(2)}y
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">{sec.liquidityScore}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {onWatchlist ? (
                          <span className="text-[11px] font-medium text-amber-700">On Watchlist</span>
                        ) : (
                          onAddWatchlistEntry && (
                            <button
                              type="button"
                              disabled={!watchlistPerm.allowed}
                              onClick={() =>
                                onAddWatchlistEntry({
                                  targetType: 'Security',
                                  targetId: sec.id,
                                  targetName: sec.description,
                                  rating: sec.rating,
                                  reason: `Added via Relative-Value Screener (${sec.yieldToMaturityPct.toFixed(2)}% YTM / +${sec.oasBps}bps).`,
                                })
                              }
                              className="px-2 py-0.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:text-slate-400 rounded"
                            >
                              + Watch
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Auditable Versioned Watchlist Queue (Sec 4.2) */}
          <Panel
            title="Auditable Issuer &amp; Security Watchlist (Versioned Governance)"
            subtitle="Track credit deterioration alerts, pending approvals &amp; audit-trail version history"
            action={
              onAddWatchlistEntry && (
                <button
                  type="button"
                  disabled={!watchlistPerm.allowed}
                  title={watchlistPerm.reason}
                  onClick={() => setShowWatchlistForm((v) => !v)}
                  className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                >
                  {showWatchlistForm ? 'Cancel' : '+ Add Watchlist Target'}
                </button>
              )
            }
          >
            {!watchlistPerm.allowed && (
              <div className="mb-3">
                <PermissionNotice message={watchlistPerm.reason ?? ''} />
              </div>
            )}

            {showWatchlistForm && onAddWatchlistEntry && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const targetIssuer = issuers.find((i) => i.id === watchTargetId) ?? issuers[0];
                  if (!watchReason.trim()) return;
                  onAddWatchlistEntry({
                    targetType: 'Issuer',
                    targetId: targetIssuer.id,
                    targetName: targetIssuer.name,
                    rating: targetIssuer.rating,
                    reason: watchReason.trim(),
                  });
                  setWatchReason('');
                  setShowWatchlistForm(false);
                }}
                className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="wl-issuer" className="block font-medium text-slate-700 mb-1">Target Issuer</label>
                    <select
                      id="wl-issuer"
                      value={watchTargetId}
                      onChange={(e) => setWatchTargetId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      {issuers.map((iss) => (
                        <option key={iss.id} value={iss.id}>
                          {iss.ticker} — {iss.name} ({iss.rating})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="wl-reason" className="block font-medium text-slate-700 mb-1">Watchlist Rationale &amp; Trigger</label>
                    <input
                      id="wl-reason"
                      type="text"
                      required
                      value={watchReason}
                      onChange={(e) => setWatchReason(e.target.value)}
                      placeholder="e.g. Covenant headroom tightening below 1.25x or refinancing overhang..."
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                  >
                    Submit Watchlist Entry
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">ID · Ver</th>
                    <th className="py-2 pr-3">Target · Rating</th>
                    <th className="py-2 pr-3">Rationale &amp; Owner</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {watchlist.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                        <div className="text-slate-900 font-medium">{w.id}</div>
                        <div className="text-[11px] text-slate-500">{w.version}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{w.targetName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{w.targetType} · {w.rating}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-slate-700">{w.reason}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{w.owner} · {w.updatedAt}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusIndicator
                          level={
                            w.status === 'Watchlist Active'
                              ? 'warning'
                              : w.status === 'Pending Approval'
                                ? 'pending'
                                : 'nominal'
                          }
                          label={w.status}
                        />
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                        {onApproveWatchlistEntry && w.status === 'Pending Approval' && (
                          <button
                            type="button"
                            disabled={!watchlistPerm.allowed}
                            onClick={() => onApproveWatchlistEntry(w.id)}
                            className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 rounded"
                          >
                            Approve
                          </button>
                        )}
                        {onRemoveWatchlistEntry && w.status !== 'Removed' && (
                          <button
                            type="button"
                            disabled={!watchlistPerm.allowed}
                            onClick={() => onRemoveWatchlistEntry(w.id)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded"
                          >
                            Remove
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
      </div>
      )}
    </div>
  );
}
