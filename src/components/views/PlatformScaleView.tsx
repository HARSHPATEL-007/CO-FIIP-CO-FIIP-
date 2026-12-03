import React, { useMemo, useState } from 'react';
import {
  AiCopilotInteraction,
  ApiCatalogEndpoint,
  ApiIntegrationConnection,
  ClientReport,
  JurisdictionRuleMapping,
  Mandate,
  PlatformFeatureRecord,
  Portfolio,
  Position,
  ReportTranslationRecord,
  Security,
  UserRole,
} from '../../domain/types';
import { calculateMultiStrategyConsolidation } from '../../domain/analytics';
import { canPerformAction } from '../../domain/compliance';
import { KpiMetric, Panel, PermissionNotice, SectionTabs, StatusIndicator } from '../ui/DataPrimitives';

type PlatformTab = 'scale' | 'copilot' | 'api' | 'features';

const PRESET_PROMPTS: Record<AiCopilotInteraction['domain'], string> = {
  'Research & Thesis': 'Summarize covenant coverage, maturity wall risks, and liquidity buffers for Charter Communications.',
  'Portfolio & Scenario':
    'Propose a hypothetical duration trim (-0.35y) under +200 bps rates shock within NSET Mandate v3.2.',
  'Compliance & Policy':
    'Verify MAS Notice SFA 04-N21 and DA-09 PII masking controls required before distributing client narratives.',
};

export function PlatformScaleView({
  activeRole,
  portfolios,
  positions,
  mandates,
  securities,
  reports,
  copilotInteractions,
  jurisdictionRules,
  reportTranslations,
  apiCatalog,
  apiIntegrations,
  platformFeatures,
  onAddCopilotInteraction,
  onReviewCopilotInteraction,
  onUpdateJurisdictionStatus,
  onAddReportTranslation,
  onApproveTranslation,
  onToggleApiFlag,
  onSimulateApiRateTest,
  onTriggerIntegrationSync,
  onToggleFeatureFlag,
  onMarkFeatureTestPassed,
  onApproveFeatureRelease,
  onAttestFeatureQuarterlyReview,
  onRegisterPlatformFeature,
}: {
  activeRole: UserRole;
  portfolios: Portfolio[];
  positions: Position[];
  mandates: Mandate[];
  securities: Security[];
  reports: ClientReport[];
  copilotInteractions: AiCopilotInteraction[];
  jurisdictionRules: JurisdictionRuleMapping[];
  reportTranslations: ReportTranslationRecord[];
  apiCatalog: ApiCatalogEndpoint[];
  apiIntegrations: ApiIntegrationConnection[];
  platformFeatures: PlatformFeatureRecord[];
  onAddCopilotInteraction: (item: AiCopilotInteraction) => void;
  onReviewCopilotInteraction: (id: string, decision: 'Approved' | 'Rejected') => void;
  onUpdateJurisdictionStatus: (id: string, status: JurisdictionRuleMapping['crossBorderStatus']) => void;
  onAddReportTranslation: (payload: {
    reportId: string;
    language: ReportTranslationRecord['language'];
    translatedSummary: string;
  }) => void;
  onApproveTranslation: (id: string) => void;
  onToggleApiFlag: (id: string) => void;
  onSimulateApiRateTest: (id: string) => void;
  onTriggerIntegrationSync: (id: string) => void;
  onToggleFeatureFlag: (id: string) => void;
  onMarkFeatureTestPassed: (id: string) => void;
  onApproveFeatureRelease: (id: string) => void;
  onAttestFeatureQuarterlyReview: (id: string) => void;
  onRegisterPlatformFeature: (payload: {
    phase: PlatformFeatureRecord['phase'];
    name: string;
    priority: PlatformFeatureRecord['priority'];
    acceptanceCriteria: string;
    linkedControlAndObligation: string;
    version: string;
  }) => void;
}) {
  const [activeTab, setActiveTab] = useState<PlatformTab>('scale');

  // Copilot State
  const [copilotDomain, setCopilotDomain] = useState<AiCopilotInteraction['domain']>('Portfolio & Scenario');
  const [copilotPrompt, setCopilotPrompt] = useState(PRESET_PROMPTS['Portfolio & Scenario']);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);

  // Translation Draft State
  const [transReportId, setTransReportId] = useState(reports[0]?.id ?? 'RPT-2026-Q4-NSET');
  const [transLang, setTransLang] = useState<ReportTranslationRecord['language']>('Norwegian');

  // Feature Registration State
  const [showFeatureForm, setShowFeatureForm] = useState(false);
  const [featName, setFeatName] = useState('');
  const [featPhase, setFeatPhase] = useState<PlatformFeatureRecord['phase']>('Phase 5 - Scale');
  const [featPriority, setFeatPriority] = useState<PlatformFeatureRecord['priority']>('Must Have');
  const [featCriteria, setFeatCriteria] = useState('');
  const [featControl, setFeatControl] = useState('CM-01 / MAS Notice SFA 04-N21');
  const [featVersion, setFeatVersion] = useState('v3.4.0-rc1');
  const [featFormError, setFeatFormError] = useState<string | null>(null);

  const consolidation = useMemo(
    () => calculateMultiStrategyConsolidation(portfolios, positions, mandates, securities, reports),
    [portfolios, positions, mandates, securities, reports]
  );

  const apiPerm = canPerformAction(activeRole, 'MANAGE_API_PLATFORM');
  const featurePerm = canPerformAction(activeRole, 'MANAGE_FEATURE_RELEASE');
  const compliancePerm = canPerformAction(activeRole, 'APPROVE_CLIENT_REPORT');
  const aiReviewPerm =
    activeRole === UserRole.CreditAnalyst ||
    activeRole === UserRole.PortfolioManager ||
    activeRole === UserRole.RiskManager ||
    activeRole === UserRole.ComplianceOfficer ||
    activeRole === UserRole.Executive;

  const releasedCount = platformFeatures.filter((f) => f.status === 'Released').length;
  const passedTestsCount = platformFeatures.filter((f) => f.testStatus === 'Passed').length;
  const testPassRatePct =
    platformFeatures.length > 0 ? Math.round((passedTestsCount / platformFeatures.length) * 100) : 100;
  const activeFlagCount = platformFeatures.filter((f) => f.featureFlagEnabled).length;
  const totalFeatureCalls = platformFeatures.reduce((s, f) => s + f.usage24h, 0);

  const handleRunCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copilotPrompt.trim()) return;
    setCopilotLoading(true);
    setCopilotError(null);

    const contextSummary = `Multi-Strategy AUM: $${consolidation.totalNavUsdM.toFixed(2)}M across ${consolidation.strategyCount} mandates; Weighted Eff Duration ${consolidation.weightedDuration}y, Weighted YTM ${consolidation.weightedYieldPct}%, Weighted OAS ${consolidation.weightedOasBps} bps. Active Mandates: ${mandates.map((m) => `${m.name} (${m.currentVersion})`).join('; ')}.`;

    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: copilotDomain,
          question: copilotPrompt.trim(),
          contextSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCopilotError(data.error ?? 'Failed to execute governed AI copilot.');
      } else {
        onAddCopilotInteraction({
          id: `COP-${Date.now().toString().slice(-6)}`,
          domain: copilotDomain,
          question: copilotPrompt.trim(),
          answer: data.answer ?? '',
          hypotheticalLabel: Boolean(data.hypotheticalOnly),
          citedSources: Array.isArray(data.citedSources) ? data.citedSources : ['Governed Snapshot Context'],
          limitations: data.limitations ?? 'Advisory output only; requires human review.',
          modelVersion: data.modelVersion ?? 'gemini-4-hydrogen',
          createdAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
          piiRedacted: true,
          reviewStatus: 'Pending Human Review',
        });
      }
    } catch (err: unknown) {
      setCopilotError(err instanceof Error ? err.message : 'Network error calling copilot.');
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleCreateLocalizedDraft = () => {
    const baseReport = reports.find((r) => r.id === transReportId) ?? reports[0];
    if (!baseReport) return;
    const prefixMap: Record<ReportTranslationRecord['language'], string> = {
      Norwegian: `[NO Oversettelse — ${baseReport.portfolioName}] Nettoavkastning ${baseReport.portfolioReturnPct}% (+${baseReport.activeReturnBps} bps aktiv) under Mandat ${baseReport.mandateVersion} (${baseReport.dataSnapshotId}).`,
      Mandarin: `[ZH 中文受托报告 — ${baseReport.portfolioName}] 季度净收益率 ${baseReport.portfolioReturnPct}%（超额收益 +${baseReport.activeReturnBps} 基点），受托版本 ${baseReport.mandateVersion}。`,
      German: `[DE Ubersetzung — ${baseReport.portfolioName}] Nettorendite ${baseReport.portfolioReturnPct}% (+${baseReport.activeReturnBps} bps Active Return) gemaess Mandat ${baseReport.mandateVersion}.`,
      English: `${baseReport.portfolioName}: +${baseReport.portfolioReturnPct}% net (+${baseReport.activeReturnBps} bps active) under Mandate ${baseReport.mandateVersion}.`,
    };
    onAddReportTranslation({
      reportId: baseReport.id,
      language: transLang,
      translatedSummary: prefixMap[transLang],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Platform Scale, AI Copilots, API Gateway &amp; Feature Governance
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Multi-strategy consolidation · Cross-border localization · Governed AI Copilots · API Gateway · FT-01 to FT-10 Backlog &amp; Release Control
          </p>
        </div>
        <SectionTabs<PlatformTab>
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'scale', label: 'Multi-Strategy & Localization', count: consolidation.strategyCount },
            { id: 'copilot', label: 'AI Copilots (Sec 6)', count: copilotInteractions.filter((c) => c.reviewStatus === 'Pending Human Review').length },
            { id: 'api', label: 'API Gateway & Integrations', count: apiCatalog.length },
            { id: 'features', label: 'Feature Governance (FT-01–FT-10)', count: platformFeatures.length },
          ]}
        />
      </div>

      {activeTab === 'scale' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiMetric
              label="Consolidated AUM"
              value={`$${consolidation.totalNavUsdM.toFixed(2)}M`}
              subtext={`${consolidation.strategyCount} isolated client accounts`}
            />
            <KpiMetric
              label="Weighted Duration"
              value={`${consolidation.weightedDuration.toFixed(2)} yrs`}
              subtext="NAV-weighted across mandates"
            />
            <KpiMetric
              label="Weighted Portfolio YTM"
              value={`${consolidation.weightedYieldPct.toFixed(2)}%`}
              subtext={`Weighted OAS: ${consolidation.weightedOasBps} bps`}
              tone="positive"
            />
            <KpiMetric
              label="Weighted Tracking Error"
              value={`${consolidation.weightedTrackingErrorBps} bps`}
              subtext="Zero cross-mandate commingling"
            />
          </div>

          <Panel
            title="Multi-Strategy Rollup &amp; Mandate Isolation Registry (Sec. 7.1)"
            subtitle="Portfolio-by-portfolio risk aggregation preserving strict per-mandate books, versions, and compliance barriers"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Account &amp; Strategy</th>
                    <th className="py-2 pr-3">Mandate Ver</th>
                    <th className="py-2 pr-3 text-right">NAV</th>
                    <th className="py-2 pr-3 text-right">Share</th>
                    <th className="py-2 pr-3 text-right">Eff Dur</th>
                    <th className="py-2 pr-3 text-right">YTM · OAS</th>
                    <th className="py-2 pr-3 text-right">TE · Active</th>
                    <th className="py-2 text-right">Isolation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {consolidation.rows.map((r) => (
                    <tr key={r.portfolioId} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{r.portfolioName}</div>
                        <div className="text-[11px] text-slate-500">{r.strategyType}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700">{r.mandateVersion}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        ${r.navUsdM.toFixed(2)}M
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {r.allocationPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {r.effectiveDuration.toFixed(2)}y
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {r.yieldToMaturityPct.toFixed(2)}% / {r.oasBps}bps
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {r.trackingErrorBps} bps · +{r.activeReturnBps} bps
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <StatusIndicator level="nominal" label={r.isolationStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6">
              <Panel
                title="Cross-Border &amp; Multi-Jurisdiction Regulatory Rules (Sec. 7.2)"
                subtitle="Per-jurisdiction residency, concentration &amp; cross-border sign-off gates"
              >
                {!compliancePerm.allowed && (
                  <div className="mb-3">
                    <PermissionNotice message={compliancePerm.reason ?? ''} />
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Jurisdiction &amp; Regulation</th>
                        <th className="py-2 pr-3">Enforced Control</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {jurisdictionRules.map((jr) => (
                        <tr key={jr.id}>
                          <td className="py-2.5 pr-3 align-top">
                            <div className="font-semibold text-slate-900">{jr.jurisdiction}</div>
                            <div className="text-[11px] text-slate-500">{jr.regulation}</div>
                          </td>
                          <td className="py-2.5 pr-3 align-top text-slate-700">
                            <div>{jr.enforcedControl}</div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {jr.approvedBy} · {jr.lastReviewedAt}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                            <StatusIndicator
                              level={
                                jr.crossBorderStatus === 'Approved'
                                  ? 'nominal'
                                  : jr.crossBorderStatus === 'Pending Review'
                                    ? 'pending'
                                    : 'breach'
                              }
                              label={jr.crossBorderStatus}
                            />
                          </td>
                          <td className="py-2.5 align-top text-right whitespace-nowrap space-x-1">
                            {jr.crossBorderStatus !== 'Approved' && (
                              <button
                                type="button"
                                disabled={!compliancePerm.allowed}
                                onClick={() => onUpdateJurisdictionStatus(jr.id, 'Approved')}
                                className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 rounded"
                              >
                                Approve
                              </button>
                            )}
                            {jr.crossBorderStatus !== 'Restricted Transfer' && (
                              <button
                                type="button"
                                disabled={!compliancePerm.allowed}
                                onClick={() => onUpdateJurisdictionStatus(jr.id, 'Restricted Transfer')}
                                className="px-2 py-1 text-[11px] font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:text-slate-400 rounded"
                              >
                                Restrict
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

            <div className="lg:col-span-6">
              <Panel
                title="Multi-Language Client Report Localization &amp; Approval (Sec. 7.2)"
                subtitle="Bilingual client commentary tied to canonical snapshots with mandatory Compliance review"
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label="Select report to translate"
                      value={transReportId}
                      onChange={(e) => setTransReportId(e.target.value)}
                      className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded font-mono"
                    >
                      {reports.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Target report language"
                      value={transLang}
                      onChange={(e) => setTransLang(e.target.value as ReportTranslationRecord['language'])}
                      className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                    >
                      <option value="Norwegian">Norwegian</option>
                      <option value="Mandarin">Mandarin</option>
                      <option value="German">German</option>
                      <option value="English">English</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleCreateLocalizedDraft}
                      className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                    >
                      + Draft Translation
                    </button>
                  </div>
                }
              >
                <div className="space-y-3">
                  {reportTranslations.map((tr) => (
                    <div key={tr.id} className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {tr.id} · {tr.language} ({tr.reportId})
                        </span>
                        <StatusIndicator
                          level={tr.reviewStatus === 'Approved' ? 'nominal' : 'pending'}
                          label={tr.reviewStatus}
                        />
                      </div>
                      <p className="text-slate-700 leading-relaxed">{tr.translatedSummary}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span>{tr.translatorEngine}</span>
                        {tr.reviewStatus === 'Pending Review' ? (
                          <button
                            type="button"
                            disabled={!compliancePerm.allowed}
                            onClick={() => onApproveTranslation(tr.id)}
                            className="px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 rounded"
                          >
                            Compliance Approve
                          </button>
                        ) : (
                          <span className="font-mono">
                            Approved by {tr.reviewedBy} · {tr.approvedAt}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'copilot' && (
        <div className="space-y-5">
          <Panel
            title="Governed Domain AI Copilots (Blueprint Sec. 6.1–6.3)"
            subtitle="DA-09 PII redaction enforced · Cited sources &amp; limitations required · Portfolio scenarios flagged HYPOTHETICAL pending human approval"
          >
            {copilotError && (
              <div role="alert" className="mb-3 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                {copilotError}
              </div>
            )}
            <form onSubmit={handleRunCopilot} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="copilot-domain" className="block font-medium text-slate-700 mb-1">
                    Copilot Domain
                  </label>
                  <select
                    id="copilot-domain"
                    value={copilotDomain}
                    onChange={(e) => {
                      const next = e.target.value as AiCopilotInteraction['domain'];
                      setCopilotDomain(next);
                      setCopilotPrompt(PRESET_PROMPTS[next]);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                  >
                    <option value="Research & Thesis">Research &amp; Thesis Copilot (6.1)</option>
                    <option value="Portfolio & Scenario">Portfolio &amp; Scenario Copilot (6.2)</option>
                    <option value="Compliance & Policy">Compliance &amp; Policy Copilot (6.3)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="copilot-question" className="block font-medium text-slate-700 mb-1">
                    Governed Query (Auto-Sanitized via DA-09)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="copilot-question"
                      type="text"
                      required
                      value={copilotPrompt}
                      onChange={(e) => setCopilotPrompt(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                    <button
                      type="submit"
                      disabled={copilotLoading}
                      className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded whitespace-nowrap"
                    >
                      {copilotLoading ? 'Generating...' : 'Run Copilot'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </Panel>

          <Panel
            title="Copilot Output &amp; Mandatory Human Review Queue"
            subtitle="All copilot responses require accountable human approval prior to IC, rebalance, or compliance adoption"
          >
            {!aiReviewPerm && (
              <div className="mb-3">
                <PermissionNotice message={`${activeRole} cannot approve or reject AI copilot advisory outputs.`} />
              </div>
            )}
            <div className="space-y-4">
              {copilotInteractions.map((item) => (
                <div key={item.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{item.domain}</span>
                      <span className="font-mono text-slate-500">{item.id} · {item.modelVersion}</span>
                      {item.hypotheticalLabel && (
                        <span className="px-2 py-0.5 font-mono text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 rounded">
                          HYPOTHETICAL ADVISORY
                        </span>
                      )}
                      {item.piiRedacted && (
                        <span className="px-2 py-0.5 font-mono text-[11px] bg-slate-200 text-slate-800 rounded">
                          DA-09 Redacted
                        </span>
                      )}
                    </div>
                    <StatusIndicator
                      level={
                        item.reviewStatus === 'Approved'
                          ? 'nominal'
                          : item.reviewStatus === 'Rejected'
                            ? 'breach'
                            : 'pending'
                      }
                      label={item.reviewStatus}
                    />
                  </div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-800">Query: </span>
                    {item.question}
                  </div>
                  <p className="p-3 bg-white border border-slate-200 rounded text-slate-800 leading-relaxed">
                    {item.answer}
                  </p>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-800">Cited Sources: </span>
                    {item.citedSources.join(' · ')}
                  </div>
                  <div className="text-slate-500">
                    <span className="font-medium text-slate-700">Limitations: </span>
                    {item.limitations}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <span className="font-mono text-[11px] text-slate-500">{item.createdAt}</span>
                    {item.reviewStatus === 'Pending Human Review' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!aiReviewPerm}
                          onClick={() => onReviewCopilotInteraction(item.id, 'Approved')}
                          className="px-3 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded"
                        >
                          Approve Advisory Output
                        </button>
                        <button
                          type="button"
                          disabled={!aiReviewPerm}
                          onClick={() => onReviewCopilotInteraction(item.id, 'Rejected')}
                          className="px-3 py-1 font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:text-slate-400 rounded"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-600">
                        Reviewed by <span className="font-medium text-slate-900">{item.reviewer}</span> ·{' '}
                        <span className="font-mono">{item.reviewedAt}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {activeTab === 'api' && (
        <div className="space-y-5">
          {!apiPerm.allowed && <PermissionNotice message={apiPerm.reason ?? ''} />}

          <Panel
            title="Governed API Catalog, Rate Limiting &amp; Gateway Telemetry (Sec. 7.3)"
            subtitle="OAuth2 Bearer + mTLS / HMAC endpoints with real-time RPM throttling, feature flags, and p95 latency"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Endpoint &amp; Auth</th>
                    <th className="py-2 pr-3">Ver · Owner</th>
                    <th className="py-2 pr-3 text-right">Limit · 24h Calls</th>
                    <th className="py-2 pr-3 text-right">p95 · Err · Blocked</th>
                    <th className="py-2 pr-3">Status · Flag</th>
                    <th className="py-2 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apiCatalog.map((ep) => (
                    <tr key={ep.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-slate-900">
                          <span className="text-blue-700 mr-1.5">{ep.method}</span>
                          {ep.path}
                        </div>
                        <div className="text-[11px] text-slate-500">{ep.category} · {ep.authMode}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-mono text-slate-800">{ep.version}</div>
                        <div className="text-[11px] text-slate-500">{ep.owner}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div>{ep.rateLimitRpm} RPM</div>
                        <div className="text-[11px] text-slate-500">{ep.calls24h.toLocaleString()} calls</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div>{ep.p95LatencyMs} ms · {ep.errorRatePct.toFixed(2)}% err</div>
                        <div className="text-[11px] text-amber-700">{ep.blockedViolations24h} blocked</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusIndicator
                          level={
                            !ep.featureFlagEnabled || ep.status === 'Degraded'
                              ? 'breach'
                              : ep.status === 'Rate-Limited'
                                ? 'warning'
                                : 'nominal'
                          }
                          label={ep.featureFlagEnabled ? ep.status : 'Flag Disabled'}
                        />
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={!apiPerm.allowed}
                          onClick={() => onToggleApiFlag(ep.id)}
                          className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded"
                        >
                          {ep.featureFlagEnabled ? 'Disable Flag' : 'Enable Flag'}
                        </button>
                        <button
                          type="button"
                          disabled={!apiPerm.allowed}
                          onClick={() => onSimulateApiRateTest(ep.id)}
                          className="px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:text-slate-400 rounded"
                        >
                          Rate-Limit Test
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel
            title="External Custodian, Market-Data &amp; Client Webhook Integrations"
            subtitle="Monitored inbound/outbound connectors with live sync verification"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {apiIntegrations.map((conn) => (
                <div key={conn.id} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{conn.id} · {conn.integrationType}</span>
                    <StatusIndicator level={conn.status === 'Connected' ? 'nominal' : 'warning'} label={conn.status} />
                  </div>
                  <div className="font-semibold text-slate-900">{conn.partnerName}</div>
                  <p className="text-slate-600">{conn.scope}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span className="font-mono text-[11px] text-slate-500">{conn.lastSyncAt}</span>
                    <button
                      type="button"
                      disabled={!apiPerm.allowed}
                      onClick={() => onTriggerIntegrationSync(conn.id)}
                      className="px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:text-slate-400 rounded"
                    >
                      Verify Sync
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {activeTab === 'features' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiMetric
              label="Released / Total Features"
              value={`${releasedCount} / ${platformFeatures.length}`}
              subtext="FT-01 Backlog & FT-05 Release Gate"
            />
            <KpiMetric
              label="QA &amp; Acceptance Pass Rate"
              value={`${testPassRatePct}%`}
              subtext={`${passedTestsCount} features verified Passed`}
              tone="positive"
            />
            <KpiMetric
              label="Active Feature Flags"
              value={`${activeFlagCount} / ${platformFeatures.length}`}
              subtext="FT-07 Instant Rollback Ready"
            />
            <KpiMetric
              label="24h Feature Usage"
              value={totalFeatureCalls.toLocaleString()}
              subtext="FT-08 Live Adoption Telemetry"
            />
          </div>

          {!featurePerm.allowed && <PermissionNotice message={featurePerm.reason ?? ''} />}

          <Panel
            title="Governed Feature Lifecycle &amp; Release Dashboard (FT-01 to FT-10)"
            subtitle="Backlog registration · Linked controls/obligations · Mandatory QA pass prior to release · Feature flags &amp; quarterly review attestation"
            action={
              <button
                type="button"
                disabled={!featurePerm.allowed}
                onClick={() => setShowFeatureForm((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
              >
                {showFeatureForm ? 'Close Form' : '+ Register Feature (FT-01)'}
              </button>
            }
          >
            {showFeatureForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!featName.trim() || !featCriteria.trim()) {
                    setFeatFormError('Feature name and acceptance criteria are mandatory per FT-01.');
                    return;
                  }
                  setFeatFormError(null);
                  onRegisterPlatformFeature({
                    phase: featPhase,
                    name: featName.trim(),
                    priority: featPriority,
                    acceptanceCriteria: featCriteria.trim(),
                    linkedControlAndObligation: featControl.trim() || 'FT-04 Control Review',
                    version: featVersion.trim() || 'v3.4.0',
                  });
                  setFeatName('');
                  setFeatCriteria('');
                  setShowFeatureForm(false);
                }}
                className="mb-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs"
              >
                {featFormError && (
                  <div role="alert" className="p-2 bg-red-50 border border-red-200 rounded text-red-800">
                    {featFormError}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-2">
                    <label htmlFor="ft-name" className="block font-medium text-slate-700 mb-1">Feature Title</label>
                    <input
                      id="ft-name"
                      type="text"
                      required
                      value={featName}
                      onChange={(e) => setFeatName(e.target.value)}
                      placeholder="e.g. Automated Sovereign Auction Liquidity Scorer"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="ft-phase" className="block font-medium text-slate-700 mb-1">Delivery Phase</label>
                    <select
                      id="ft-phase"
                      value={featPhase}
                      onChange={(e) => setFeatPhase(e.target.value as PlatformFeatureRecord['phase'])}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      <option value="Phase 1 - Foundation">Phase 1 - Foundation</option>
                      <option value="Phase 2 - Investment Workflow">Phase 2 - Investment Workflow</option>
                      <option value="Phase 3 - Risk & Operations">Phase 3 - Risk &amp; Operations</option>
                      <option value="Phase 4 - AI Enablement">Phase 4 - AI Enablement</option>
                      <option value="Phase 5 - Scale">Phase 5 - Scale</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ft-priority" className="block font-medium text-slate-700 mb-1">Priority</label>
                    <select
                      id="ft-priority"
                      value={featPriority}
                      onChange={(e) => setFeatPriority(e.target.value as PlatformFeatureRecord['priority'])}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      <option value="Must Have">Must Have</option>
                      <option value="Should Have">Should Have</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label htmlFor="ft-criteria" className="block font-medium text-slate-700 mb-1">Acceptance Criteria (FT-01)</label>
                    <input
                      id="ft-criteria"
                      type="text"
                      required
                      value={featCriteria}
                      onChange={(e) => setFeatCriteria(e.target.value)}
                      placeholder="Measurable pass criteria, unit tests, and audit logging requirement..."
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="ft-control" className="block font-medium text-slate-700 mb-1">Linked Control</label>
                      <input
                        id="ft-control"
                        type="text"
                        value={featControl}
                        onChange={(e) => setFeatControl(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="ft-version" className="block font-medium text-slate-700 mb-1">Target Version</label>
                      <input
                        id="ft-version"
                        type="text"
                        value={featVersion}
                        onChange={(e) => setFeatVersion(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                  >
                    Register Backlog Feature
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">ID · Feature · Phase</th>
                    <th className="py-2 pr-3">Owner · Control</th>
                    <th className="py-2 pr-3">Status · QA · Flag</th>
                    <th className="py-2 pr-3 text-right">Telemetry (24h)</th>
                    <th className="py-2 pr-3">Quarterly Review</th>
                    <th className="py-2 text-right">Lifecycle Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {platformFeatures.map((feat) => (
                    <tr key={feat.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3 align-top">
                        <div className="font-mono text-[11px] text-slate-500">
                          {feat.id} · {feat.version} · {feat.priority}
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">{feat.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{feat.phase}</div>
                        <div className="text-[11px] text-slate-600 mt-1">{feat.acceptanceCriteria}</div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-medium text-slate-800">{feat.owner}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">{feat.linkedControlAndObligation}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{feat.evidenceRef}</div>
                      </td>
                      <td className="py-3 pr-3 align-top whitespace-nowrap space-y-1">
                        <StatusIndicator
                          level={
                            feat.status === 'Released'
                              ? 'nominal'
                              : feat.status === 'Rolled Back'
                                ? 'breach'
                                : 'pending'
                          }
                          label={feat.status}
                        />
                        <div className="font-mono text-[11px] text-slate-600">
                          QA: {feat.testStatus} · Flag: {feat.featureFlagEnabled ? 'ON' : 'OFF'}
                        </div>
                        {feat.releaseApprovedBy && (
                          <div className="text-[11px] text-slate-500">Gate: {feat.releaseApprovedBy}</div>
                        )}
                      </td>
                      <td className="py-3 pr-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-900">{feat.usage24h.toLocaleString()} uses</div>
                        <div className="text-[11px] text-slate-500">
                          {feat.p95LatencyMs} ms · {feat.errorRatePct.toFixed(2)}% err
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top whitespace-nowrap font-mono text-[11px] text-slate-700">
                        <div>{feat.lastQuarterlyReview}</div>
                      </td>
                      <td className="py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {feat.testStatus !== 'Passed' && (
                            <button
                              type="button"
                              disabled={!featurePerm.allowed}
                              onClick={() => onMarkFeatureTestPassed(feat.id)}
                              className="px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:text-slate-400 rounded"
                            >
                              Pass QA
                            </button>
                          )}
                          {feat.status !== 'Released' && (
                            <button
                              type="button"
                              disabled={!featurePerm.allowed || feat.testStatus !== 'Passed'}
                              title={
                                feat.testStatus !== 'Passed'
                                  ? 'FT-04 / FT-05: QA tests must pass before release approval.'
                                  : undefined
                              }
                              onClick={() => onApproveFeatureRelease(feat.id)}
                              className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 disabled:bg-slate-50 rounded"
                            >
                              Approve Release
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!featurePerm.allowed}
                            onClick={() => onToggleFeatureFlag(feat.id)}
                            className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:text-slate-400 rounded"
                          >
                            {feat.featureFlagEnabled ? 'Rollback / Flag Off' : 'Enable Flag'}
                          </button>
                          <button
                            type="button"
                            disabled={!featurePerm.allowed}
                            onClick={() => onAttestFeatureQuarterlyReview(feat.id)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded"
                          >
                            Attest Qtr
                          </button>
                        </div>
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
