import React, { useEffect, useState } from 'react';
import {
  AIPromptAuditLog,
  ClientComplaintRecord,
  ClientReport,
  ClientServiceInquiry,
  ComplianceSurveillanceCase,
  ConductWhistleblowingReport,
  ConflictsRegisterEntry,
  DataQualityIssue,
  DataResidencyPolicy,
  DataSnapshotRecord,
  DataSourceHealth,
  GlobalAuditEvent,
  GovernedAIModel,
  InsiderListEntry,
  Mandate,
  MarketingReviewItem,
  Portfolio,
  RegulatoryObligation,
  RiskException,
  TradeBreak,
  UserRole,
  Security,
  ResearchDocumentRecord,
  IamAbacPolicyEntry,
  PrivilegedAccessRequest,
  ReportScheduleItem,
  FirmPolicyRecord,
  ControlTestEvidenceRecord,
  GovernanceNotification,
  AiFoundationAsset,
} from '../../domain/types';
import { calculateDqRuleMatrixSummary } from '../../domain/analytics';
import { canPerformAction } from '../../domain/compliance';
import { AttributionWaterfallChart, DataLineageDiagram } from '../charts/SvgCharts';
import { Panel, PermissionNotice, SectionTabs, StatusIndicator } from '../ui/DataPrimitives';
import {
  Phase1AiGuardrailsPanel,
  Phase1DataFoundationPanels,
  Phase1IamPolicyTab,
  Phase1ReportSchedulePanel,
} from './Phase1FoundationPanels';

type SubTab = 'reporting' | 'compliance' | 'data' | 'aigov' | 'iam_controls' | 'audit';

const REPORT_SECTION_OPTIONS = [
  'Risk & Duration',
  'Holdings Look-Through',
  'Credit & Covenants',
  'Liquidity Waterfall',
  'Cash Forecast',
  'Attribution',
];

export function GovernanceReportingView({
  activeRole,
  portfolios = [],
  mandates = [],
  reports,
  dataSources,
  dataIssues,
  aiModels,
  auditEvents,
  surveillanceCases = [],
  insiderList = [],
  regObligations = [],
  complaints = [],
  serviceInquiries = [],
  aiPromptLogs = [],
  dataSnapshots = [],
  residencyPolicy,
  exceptions = [],
  tradeBreaks = [],
  conflictsRegister = [],
  marketingReviews = [],
  conductReports = [],
  onReviewMarketingItem,
  onSubmitConductReport,
  onUpdateConductReport,
  onUpdateReportNarrative,
  onApproveAndDistributeReport,
  onGenerateCustomReport,
  onRemediateDataIssue,
  onRunDataValidationSweep,
  onUpdateResidencyPolicy,
  onRestateDataSnapshot,
  onValidateAIModel,
  onRunAIValidation,
  onProposeAIModelChange,
  onCompletePostImplReview,
  onRollbackAIModel,
  onRetireAIModel,
  onResolveSurveillance,
  onAddInsiderBarrier,
  onCleanseInsiderBarrier,
  onTestRegControl,
  onAddComplaint,
  onResolveComplaint,
  onResolveServiceInquiry,
  onSubmitAIUseCase,
  onLogComplianceAnomalyBrief,
  securities = [],
  researchDocs = [],
  iamPolicies = [],
  pamRequests = [],
  reportSchedules = [],
  firmPolicies = [],
  controlTests = [],
  notifications = [],
  aiFoundationAssets = [],
  onIngestResearchDoc,
  onUpdateDocRetentionStatus,
  onTriggerScheduledDelivery,
  onCertifyAccessReview,
  onCreatePamRequest,
  onApprovePamRequest,
  onRevokePamRequest,
  onRotatePamCredentials,
  onApproveFirmPolicy,
  onRunControlTest,
  onAcknowledgeNotification,
}: {
  activeRole: UserRole;
  portfolios?: Portfolio[];
  mandates?: Mandate[];
  reports: ClientReport[];
  dataSources: DataSourceHealth[];
  dataIssues: DataQualityIssue[];
  aiModels: GovernedAIModel[];
  auditEvents: GlobalAuditEvent[];
  surveillanceCases?: ComplianceSurveillanceCase[];
  insiderList?: InsiderListEntry[];
  regObligations?: RegulatoryObligation[];
  complaints?: ClientComplaintRecord[];
  serviceInquiries?: ClientServiceInquiry[];
  aiPromptLogs?: AIPromptAuditLog[];
  dataSnapshots?: DataSnapshotRecord[];
  residencyPolicy?: DataResidencyPolicy;
  exceptions?: RiskException[];
  tradeBreaks?: TradeBreak[];
  conflictsRegister?: ConflictsRegisterEntry[];
  marketingReviews?: MarketingReviewItem[];
  conductReports?: ConductWhistleblowingReport[];
  onReviewMarketingItem?: (
    itemId: string,
    status: 'Approved' | 'Revision Requested',
    note: string
  ) => void;
  onSubmitConductReport?: (payload: {
    category: ConductWhistleblowingReport['category'];
    summary: string;
    anonymous: boolean;
  }) => void;
  onUpdateConductReport?: (
    reportId: string,
    status: ConductWhistleblowingReport['status'],
    note: string
  ) => void;
  onUpdateReportNarrative: (reportId: string, editedNarrative: string, originalNarrative?: string) => void;
  onApproveAndDistributeReport: (reportId: string) => void;
  onGenerateCustomReport?: (payload: {
    portfolioId: string;
    title: string;
    period: string;
    sectionsIncluded: string[];
  }) => void;
  onRemediateDataIssue: (issueId: string, closureEvidence: string) => void;
  onRunDataValidationSweep?: () => void;
  onUpdateResidencyPolicy?: (next: DataResidencyPolicy) => void;
  onRestateDataSnapshot?: (snapshotId: string, note: string) => void;
  onValidateAIModel: (modelId: string) => void;
  onRunAIValidation?: (modelId: string) => void;
  onProposeAIModelChange?: (modelId: string, nextVersion: string, changeNote: string) => void;
  onCompletePostImplReview?: (modelId: string) => void;
  onRollbackAIModel?: (modelId: string) => void;
  onRetireAIModel: (modelId: string) => void;
  onResolveSurveillance?: (caseId: string, status: 'Cleared' | 'Restricted', note: string) => void;
  onAddInsiderBarrier?: (entry: Omit<InsiderListEntry, 'id' | 'wallCrossedAt' | 'status'>) => void;
  onCleanseInsiderBarrier?: (entryId: string) => void;
  onTestRegControl?: (regId: string) => void;
  onAddComplaint?: (c: {
    clientName: string;
    category: ClientComplaintRecord['category'];
    summary: string;
  }) => void;
  onResolveComplaint?: (complaintId: string, resolution: string) => void;
  onResolveServiceInquiry?: (inquiryId: string, responseNote: string) => void;
  onSubmitAIUseCase?: (model: {
    name: string;
    phase: GovernedAIModel['phase'];
    riskMateriality: GovernedAIModel['riskMateriality'];
    oversightMode: GovernedAIModel['oversightMode'];
    dataSources: string;
  }) => void;
  onLogComplianceAnomalyBrief?: (summary: string) => void;
  securities?: Security[];
  researchDocs?: ResearchDocumentRecord[];
  iamPolicies?: IamAbacPolicyEntry[];
  pamRequests?: PrivilegedAccessRequest[];
  reportSchedules?: ReportScheduleItem[];
  firmPolicies?: FirmPolicyRecord[];
  controlTests?: ControlTestEvidenceRecord[];
  notifications?: GovernanceNotification[];
  aiFoundationAssets?: AiFoundationAsset[];
  onIngestResearchDoc?: (doc: Omit<ResearchDocumentRecord, 'id' | 'ingestedAt' | 'status'>) => void;
  onUpdateDocRetentionStatus?: (docId: string, status: ResearchDocumentRecord['status']) => void;
  onTriggerScheduledDelivery?: (scheduleId: string) => void;
  onCertifyAccessReview?: (policyId: string) => void;
  onCreatePamRequest?: (payload: {
    accessType: PrivilegedAccessRequest['accessType'];
    targetSystem: string;
    incidentRef?: string;
    timeWindowMinutes: number;
    justification: string;
  }) => void;
  onApprovePamRequest?: (requestId: string) => void;
  onRevokePamRequest?: (requestId: string) => void;
  onRotatePamCredentials?: (requestId: string) => void;
  onApproveFirmPolicy?: (policyId: string) => void;
  onRunControlTest?: (testId: string) => void;
  onAcknowledgeNotification?: (notifId: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>('reporting');
  const [selectedReportId, setSelectedReportId] = useState<string>(reports[0].id);
  const [compareReportId, setCompareReportId] = useState<string>(reports[1]?.id ?? reports[0].id);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [issueEvidenceMap, setIssueEvidenceMap] = useState<Record<string, string>>({});
  const [auditFilter, setAuditFilter] = useState<string>('ALL');

  // RP-01 Custom Report Pack Builder
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [customPortId, setCustomPortId] = useState(portfolios[0]?.id ?? 'port-01');
  const [customTitle, setCustomTitle] = useState('Ad-Hoc Investment Committee Risk & Attribution Pack');
  const [customPeriod, setCustomPeriod] = useState('Dec 2026 MTD');
  const [customSections, setCustomSections] = useState<string[]>([
    'Risk & Duration',
    'Credit & Covenants',
    'Attribution',
  ]);
  const [customNotice, setCustomNotice] = useState<string | null>(null);

  // Client Service Inquiry response state
  const [inqResponseMap, setInqResponseMap] = useState<Record<string, string>>({});

  // Compliance & Conduct state
  const [survNoteMap, setSurvNoteMap] = useState<Record<string, string>>({});
  const [cmpResolutionMap, setCmpResolutionMap] = useState<Record<string, string>>({});
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [cmpClient, setCmpClient] = useState('Nordic Sovereign Endowment Trust');
  const [cmpCategory, setCmpCategory] =
    useState<ClientComplaintRecord['category']>('Reporting Inquiry');
  const [cmpSummary, setCmpSummary] = useState('');
  const [cmpError, setCmpError] = useState<string | null>(null);

  // CM-04 Insider / MNPI Barrier intake
  const [showBarrierForm, setShowBarrierForm] = useState(false);
  const [barrierIssuer, setBarrierIssuer] = useState('');
  const [barrierContext, setBarrierContext] = useState('');
  const [barrierTeam, setBarrierTeam] = useState('IG Credit Research & Syndicate');
  const [barrierCleanse, setBarrierCleanse] = useState('2026-12-20');

  // Phase 2 Compliance & Ops Anomaly Triage
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<{
    executiveSummary: string;
    prioritizedAnomalies: Array<{
      title: string;
      severity: string;
      recommendedOwner: string;
      nextAction: string;
    }>;
    limitations: string;
    modelVersion: string;
  } | null>(null);

  // Data Snapshot selector & restatement (DA-07) + Residency Policy (DA-08/09)
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>(
    dataSnapshots[0]?.snapshotId ?? 'SNAP-20261202-1430Z'
  );
  const [restatementNote, setRestatementNote] = useState('');
  const [policyDraft, setPolicyDraft] = useState<DataResidencyPolicy>(
    residencyPolicy ?? {
      primaryRegion: 'Singapore (ap-southeast-1 · MAS Notice)',
      retentionYears: 7,
      strictAiPiiMasking: true,
      immutableAuditLock: true,
      lastReviewedAt: '2026-11-30',
      reviewedBy: 'E. Chen (Compliance Officer)',
    }
  );
  const [policySavedNote, setPolicySavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (residencyPolicy) {
      setPolicyDraft(residencyPolicy);
    }
  }, [residencyPolicy]);

  // AI Use Case Intake & Version Change (AI-02 / AI-03 / AI-08)
  const [showAiIntake, setShowAiIntake] = useState(false);
  const [aiName, setAiName] = useState('');
  const [aiPhase, setAiPhase] = useState<GovernedAIModel['phase']>('Phase 1: Assistive');
  const [aiMat, setAiMat] = useState<GovernedAIModel['riskMateriality']>('Medium');
  const [aiOversight, setAiOversight] = useState<GovernedAIModel['oversightMode']>(
    'Mandatory Human Approval'
  );
  const [aiSources, setAiSources] = useState('');
  const [aiIntakeError, setAiIntakeError] = useState<string | null>(null);
  const [modelChangeNoteMap, setModelChangeNoteMap] = useState<Record<string, string>>({});
  const [mktNoteMap, setMktNoteMap] = useState<Record<string, string>>({});
  const [showConductForm, setShowConductForm] = useState(false);
  const [conductCat, setConductCat] = useState<ConductWhistleblowingReport['category']>('Whistleblowing / Confidential');
  const [conductSummary, setConductSummary] = useState('');
  const [conductAnon, setConductAnon] = useState(true);
  const [conductNoteMap, setConductNoteMap] = useState<Record<string, string>>({});

  const selectedReport = reports.find((r) => r.id === selectedReportId) ?? reports[0];
  const compareReport = reports.find((r) => r.id === compareReportId) ?? reports[0];
  const selectedSnapshot = dataSnapshots.find((s) => s.snapshotId === selectedSnapshotId) ?? dataSnapshots[0];
  const reportApprovePerm = canPerformAction(activeRole, 'APPROVE_CLIENT_REPORT');
  const compliancePerm = canPerformAction(activeRole, 'MANAGE_COMPLIANCE_SURVEILLANCE');
  const marketingConductPerm = canPerformAction(activeRole, 'REVIEW_MARKETING_AND_CONDUCT');
  const dataReleasePerm = canPerformAction(activeRole, 'APPROVE_DATA_RELEASE');
  const modelChangePerm = canPerformAction(activeRole, 'PROPOSE_MODEL_CHANGE');
  const clientServicePerm = canPerformAction(activeRole, 'RESPOND_CLIENT_INQUIRY');
  const dqRuleMatrix = calculateDqRuleMatrixSummary(dataSources, dataIssues);

  const pendingSurveillanceCount =
    surveillanceCases.filter((c) => c.status === 'Pending Review').length +
    complaints.filter((c) => c.status === 'Investigating').length +
    marketingReviews.filter((m) => m.complianceStatus === 'Pending Compliance Review').length;

  const handleRunComplianceAnomalyTriage = async () => {
    setTriageLoading(true);
    setTriageError(null);
    try {
      const res = await fetch('/api/ai/compliance-anomaly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exceptions: exceptions.map((e) => ({ id: e.id, limitName: e.limitName, severity: e.severity, status: e.status })),
          surveillanceCases: surveillanceCases.map((s) => ({ id: s.id, category: s.category, severity: s.severity, status: s.status, subject: s.subject })),
          tradeBreaks: tradeBreaks.map((b) => ({ id: b.id, breakType: b.breakType, severity: b.severity, status: b.status })),
          dataIssues: dataIssues.map((d) => ({ id: d.id, issueType: d.issueType, severity: d.severity, status: d.status })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTriageError(data.error ?? 'Failed to run Phase 2 anomaly triage.');
      } else {
        setTriageResult(data);
        if (onLogComplianceAnomalyBrief && data.executiveSummary) {
          onLogComplianceAnomalyBrief(data.executiveSummary);
        }
      }
    } catch (err: unknown) {
      setTriageError(err instanceof Error ? err.message : 'Network error running anomaly triage.');
    } finally {
      setTriageLoading(false);
    }
  };

  const handleDraftNarrativeWithAI = async () => {
    setAiDrafting(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/client-narrative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portfolioName: selectedReport.portfolioName,
          period: selectedReport.period,
          mandateVersion: selectedReport.mandateVersion,
          portfolioReturnPct: selectedReport.portfolioReturnPct,
          benchmarkReturnPct: selectedReport.benchmarkReturnPct,
          activeReturnBps: selectedReport.activeReturnBps,
          attributionBps: selectedReport.attributionBps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? 'Failed to draft AI narrative.');
      } else if (data.narrative) {
        onUpdateReportNarrative(selectedReport.id, data.narrative, data.narrative);
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Network error generating client narrative.');
    } finally {
      setAiDrafting(false);
    }
  };

  const handleDownloadFactsheet = (rpt: ClientReport) => {
    const content = [
      `CO-FIIP OFFICIAL CLIENT FACTSHEET`,
      `Report: ${rpt.title}`,
      `Portfolio: ${rpt.portfolioName} | Period: ${rpt.period}`,
      `Mandate Version: ${rpt.mandateVersion} | Data Snapshot: ${rpt.dataSnapshotId}`,
      `Compliance Status: ${rpt.complianceStatus}${rpt.approvedBy ? ` (Approved by ${rpt.approvedBy})` : ''}`,
      ``,
      `PERFORMANCE & ATTRIBUTION`,
      `Portfolio Return: +${rpt.portfolioReturnPct.toFixed(2)}% | Benchmark: +${rpt.benchmarkReturnPct.toFixed(2)}% | Active: +${rpt.activeReturnBps} bps`,
      `Rates Duration: ${rpt.attributionBps.ratesDuration} bps | Yield Curve: ${rpt.attributionBps.yieldCurve} bps | Credit Spread: ${rpt.attributionBps.creditSpread} bps`,
      `Sector Allocation: ${rpt.attributionBps.sectorAllocation} bps | Security Selection: ${rpt.attributionBps.securitySelection} bps | Carry: ${rpt.attributionBps.carryAndRoll} bps | Costs: ${rpt.attributionBps.transactionCosts} bps`,
      ``,
      `COMPLIANCE-VERIFIED CLIENT COMMENTARY`,
      rpt.aiNarrativeEdited,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rpt.id}_Factsheet.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmitComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddComplaint) return;
    if (!cmpSummary.trim()) {
      setCmpError('Complaint description is required.');
      return;
    }
    setCmpError(null);
    onAddComplaint({
      clientName: cmpClient,
      category: cmpCategory,
      summary: cmpSummary.trim(),
    });
    setCmpSummary('');
    setShowComplaintForm(false);
  };

  const handleCreateAIUseCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitAIUseCase) return;
    if (!aiName.trim() || !aiSources.trim()) {
      setAiIntakeError('AI Use Case Name and Governed Data Sources are required.');
      return;
    }
    setAiIntakeError(null);
    onSubmitAIUseCase({
      name: aiName.trim(),
      phase: aiPhase,
      riskMateriality: aiMat,
      oversightMode: aiOversight,
      dataSources: aiSources.trim(),
    });
    setAiName('');
    setAiSources('');
    setShowAiIntake(false);
  };

  const filteredAudit =
    auditFilter === 'ALL' ? auditEvents : auditEvents.filter((e) => e.module === auditFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Enterprise Data, Compliance, AI Governance &amp; Reporting
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Official books reconciliation · Compliance surveillance · Data lineage &amp; snapshots · MAS AI governance
          </p>
        </div>

        <SectionTabs<SubTab>
          active={subTab}
          onChange={setSubTab}
          tabs={[
            { id: 'reporting', label: 'Client Reporting' },
            { id: 'compliance', label: 'Compliance & Conduct', count: pendingSurveillanceCount },
            { id: 'data', label: 'Data Quality & Lineage', count: dataIssues.filter((d) => d.status === 'Open').length },
            { id: 'aigov', label: 'AI Model Governance', count: aiModels.length },
            {
              id: 'iam_controls',
              label: 'IAM, PAM & Policies',
              count:
                pamRequests.filter((p) => p.status === 'Pending Approval').length +
                notifications.filter((n) => !n.acknowledged).length,
            },
            { id: 'audit', label: 'Audit Trail', count: auditEvents.length },
          ]}
        />
      </div>

      {/* 1. CLIENT REPORTING & ATTRIBUTION */}
      {subTab === 'reporting' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="report-select" className="text-xs font-medium text-slate-600">
                Report Pack
              </label>
              <select
                id="report-select"
                value={selectedReport.id}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.complianceStatus})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleDownloadFactsheet(selectedReport)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
              >
                Download Factsheet (.txt)
              </button>
              {onGenerateCustomReport && portfolios.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomBuilder((v) => !v);
                    setCustomNotice(null);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  {showCustomBuilder ? 'Close Pack Builder' : '+ Custom Report Pack'}
                </button>
              )}
            </div>
            <StatusIndicator
              level={selectedReport.complianceStatus === 'Distributed' ? 'nominal' : 'pending'}
              label={selectedReport.complianceStatus}
            />
          </div>

          {showCustomBuilder && onGenerateCustomReport && (
            <Panel
              title="Custom Institutional Report Pack Builder (RP-01)"
              subtitle={`Generates a mandate-tagged (${mandates.find((m) => m.id === portfolios.find((p) => p.id === customPortId)?.mandateId)?.currentVersion ?? 'v3.2'}) report draft gated for Compliance sign-off`}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customTitle.trim() || customSections.length === 0) return;
                  onGenerateCustomReport({
                    portfolioId: customPortId,
                    title: customTitle.trim(),
                    period: customPeriod.trim() || 'Dec 2026 MTD',
                    sectionsIncluded: customSections,
                  });
                  setShowCustomBuilder(false);
                  setCustomNotice(`Created compliance-gated draft "${customTitle.trim()}" — select it from Report Pack above to review or distribute.`);
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="crpt-port" className="block font-medium text-slate-700 mb-1">
                      Account / Portfolio
                    </label>
                    <select
                      id="crpt-port"
                      value={customPortId}
                      onChange={(e) => setCustomPortId(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      {portfolios.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="crpt-title" className="block font-medium text-slate-700 mb-1">
                      Report Pack Title
                    </label>
                    <input
                      id="crpt-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="crpt-period" className="block font-medium text-slate-700 mb-1">
                      Reporting Period
                    </label>
                    <input
                      id="crpt-period"
                      type="text"
                      value={customPeriod}
                      onChange={(e) => setCustomPeriod(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>
                <div>
                  <div className="font-medium text-slate-700 mb-1.5">Included Analytical Modules</div>
                  <div className="flex flex-wrap gap-3">
                    {REPORT_SECTION_OPTIONS.map((sec) => {
                      const checked = customSections.includes(sec);
                      return (
                        <label key={sec} className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCustomSections((prev) =>
                                checked ? prev.filter((x) => x !== sec) : [...prev, sec]
                              )
                            }
                          />
                          <span>{sec}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!customTitle.trim() || customSections.length === 0}
                    className="px-4 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded"
                  >
                    Create Compliance-Gated Draft
                  </button>
                </div>
              </form>
            </Panel>
          )}

          {customNotice && (
            <div role="status" className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
              {customNotice}
            </div>
          )}

          <Panel
            title={`${selectedReport.title} · ${selectedReport.period}`}
            subtitle={`Mandate ${selectedReport.mandateVersion} · Data Snapshot ${selectedReport.dataSnapshotId} · ${selectedReport.modelVersion}`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-500">Portfolio Return</div>
                    <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      +{selectedReport.portfolioReturnPct.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Benchmark</div>
                    <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      +{selectedReport.benchmarkReturnPct.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Active Return</div>
                    <div className="text-lg font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                      +{selectedReport.activeReturnBps} bps
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    Benchmark-Relative Return Attribution (bps)
                  </div>
                  <AttributionWaterfallChart attributionBps={selectedReport.attributionBps} />
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="report-narrative-box" className="font-semibold text-slate-900">
                    Plain-Language Client Commentary (AI-Assisted · Compliance Gated)
                  </label>
                  {selectedReport.complianceStatus !== 'Distributed' && (
                    <button
                      type="button"
                      onClick={handleDraftNarrativeWithAI}
                      disabled={aiDrafting}
                      className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
                    >
                      {aiDrafting ? 'Drafting...' : 'Draft Narrative via Gemini'}
                    </button>
                  )}
                </div>

                {aiError && (
                  <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                    {aiError}
                  </div>
                )}

                <textarea
                  id="report-narrative-box"
                  rows={5}
                  disabled={selectedReport.complianceStatus === 'Distributed'}
                  value={selectedReport.aiNarrativeEdited}
                  onChange={(e) => onUpdateReportNarrative(selectedReport.id, e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-md leading-relaxed disabled:bg-slate-50"
                />

                <div className="text-slate-500">
                  <span className="font-medium text-slate-700">Recipients: </span>
                  {selectedReport.recipients.join(' · ')}
                </div>

                {selectedReport.complianceStatus !== 'Distributed' ? (
                  <div className="space-y-2.5 pt-1">
                    {!reportApprovePerm.allowed && <PermissionNotice message={reportApprovePerm.reason ?? ''} />}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!reportApprovePerm.allowed}
                        onClick={() => onApproveAndDistributeReport(selectedReport.id)}
                        className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
                      >
                        Approve Compliance &amp; Distribute to Client
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-emerald-900">
                    Approved by {selectedReport.approvedBy} · Distributed {selectedReport.distributedAt}
                  </div>
                )}
              </div>
            </div>
          </Panel>

          {/* RP-04: Side-by-Side Portfolio & Period Performance Comparison */}
          <Panel
            title="Portfolio &amp; Period Attribution Comparison (RP-04)"
            subtitle="Compare net return, benchmark active bps, and factor attribution across accounts or historical quarters"
            action={
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="compare-report-select" className="text-slate-600 font-medium">
                  Compare vs
                </label>
                <select
                  id="compare-report-select"
                  value={compareReport.id}
                  onChange={(e) => setCompareReportId(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.portfolioName} · {r.period}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-4">Attribution Dimension</th>
                    <th className="py-2 pr-4 text-right">
                      {selectedReport.portfolioName} ({selectedReport.period})
                    </th>
                    <th className="py-2 pr-4 text-right">
                      {compareReport.portfolioName} ({compareReport.period})
                    </th>
                    <th className="py-2 text-right">Spread / Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-2 pr-4 font-sans font-medium text-slate-800">Portfolio Net Return</td>
                    <td className="py-2 pr-4 text-right">+{selectedReport.portfolioReturnPct.toFixed(2)}%</td>
                    <td className="py-2 pr-4 text-right">+{compareReport.portfolioReturnPct.toFixed(2)}%</td>
                    <td className="py-2 text-right">
                      {(selectedReport.portfolioReturnPct - compareReport.portfolioReturnPct) >= 0 ? '+' : ''}
                      {(selectedReport.portfolioReturnPct - compareReport.portfolioReturnPct).toFixed(2)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-sans font-medium text-slate-800">Active Return vs Benchmark</td>
                    <td className="py-2 pr-4 text-right text-emerald-700">+{selectedReport.activeReturnBps} bps</td>
                    <td className="py-2 pr-4 text-right text-emerald-700">+{compareReport.activeReturnBps} bps</td>
                    <td className="py-2 text-right">
                      {selectedReport.activeReturnBps - compareReport.activeReturnBps >= 0 ? '+' : ''}
                      {selectedReport.activeReturnBps - compareReport.activeReturnBps} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-sans text-slate-700">Rates Duration Effect</td>
                    <td className="py-2 pr-4 text-right">{selectedReport.attributionBps.ratesDuration} bps</td>
                    <td className="py-2 pr-4 text-right">{compareReport.attributionBps.ratesDuration} bps</td>
                    <td className="py-2 text-right">
                      {selectedReport.attributionBps.ratesDuration - compareReport.attributionBps.ratesDuration} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-sans text-slate-700">Credit Spread Effect</td>
                    <td className="py-2 pr-4 text-right">{selectedReport.attributionBps.creditSpread} bps</td>
                    <td className="py-2 pr-4 text-right">{compareReport.attributionBps.creditSpread} bps</td>
                    <td className="py-2 text-right">
                      {selectedReport.attributionBps.creditSpread - compareReport.attributionBps.creditSpread} bps
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-sans text-slate-700">Security Selection &amp; Carry</td>
                    <td className="py-2 pr-4 text-right">
                      {selectedReport.attributionBps.securitySelection + selectedReport.attributionBps.carryAndRoll} bps
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {compareReport.attributionBps.securitySelection + compareReport.attributionBps.carryAndRoll} bps
                    </td>
                    <td className="py-2 text-right">
                      {selectedReport.attributionBps.securitySelection +
                        selectedReport.attributionBps.carryAndRoll -
                        (compareReport.attributionBps.securitySelection + compareReport.attributionBps.carryAndRoll)}{' '}
                      bps
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Panel>

          {/* RP-06: Report Distribution & Version Audit Log */}
          <Panel
            title="Report Distribution &amp; Version Audit Log (RP-06)"
            subtitle="Complete archive of mandate version, canonical data snapshot, included sections, and compliance release"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Report · Period</th>
                    <th className="py-2 pr-3">Mandate · Snapshot</th>
                    <th className="py-2 pr-3">Sections / Recipients</th>
                    <th className="py-2 pr-3">Compliance Release</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => setSelectedReportId(r.id)}
                          className="font-semibold text-blue-700 hover:underline text-left"
                        >
                          {r.title}
                        </button>
                        <div className="text-[11px] text-slate-500">
                          {r.portfolioName} · {r.period}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                        <div>Mandate {r.mandateVersion}</div>
                        <div className="text-slate-500">{r.dataSnapshotId}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        <div>{r.sectionsIncluded?.join(', ') || 'Standard Attribution & Narrative'}</div>
                        <div className="text-[11px] text-slate-500">{r.recipients.join(' · ')}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                        {r.approvedBy ? `${r.approvedBy} (${r.distributedAt})` : 'Awaiting Compliance Officer'}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <StatusIndicator
                          level={r.complianceStatus === 'Distributed' ? 'nominal' : 'pending'}
                          label={r.complianceStatus}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {reportSchedules.length > 0 && (
            <Phase1ReportSchedulePanel
              schedules={reportSchedules}
              onTriggerScheduledDelivery={onTriggerScheduledDelivery}
            />
          )}

          {serviceInquiries.length > 0 && (
            <Panel
              title="Client Service &amp; Portal Inquiry Queue"
              subtitle="Client questions and redemption notices submitted via Client Portal or Institutional Landing"
            >
              {!clientServicePerm.allowed && (
                <div className="mb-3">
                  <PermissionNotice message={clientServicePerm.reason ?? ''} />
                </div>
              )}
              <div className="space-y-3 text-xs">
                {serviceInquiries.map((inq) => (
                  <div key={inq.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {inq.id} · {inq.topic} · {inq.organization}
                      </span>
                      <StatusIndicator
                        level={inq.status === 'Resolved' ? 'nominal' : 'pending'}
                        label={inq.status}
                      />
                    </div>
                    <p className="text-slate-700">{inq.message}</p>
                    <div className="text-slate-500">
                      From {inq.senderName} ({inq.senderEmail}) · {inq.createdAt}
                    </div>
                    {inq.status !== 'Resolved' && onResolveServiceInquiry ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Service response for ${inq.id}`}
                          value={inqResponseMap[inq.id] ?? ''}
                          onChange={(e) => setInqResponseMap((p) => ({ ...p, [inq.id]: e.target.value }))}
                          placeholder="Enter official client service response..."
                          className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          disabled={!clientServicePerm.allowed}
                          onClick={() =>
                            onResolveServiceInquiry(
                              inq.id,
                              inqResponseMap[inq.id]?.trim() || 'Confirmed reconciliation schedule and notified Client CIO.'
                            )
                          }
                          className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                        >
                          Respond &amp; Resolve
                        </button>
                      </div>
                    ) : (
                      inq.responseNote && (
                        <div className="p-2 bg-emerald-50 text-emerald-900 rounded">
                          Response Sent: {inq.responseNote}
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* 2. COMPLIANCE & CONDUCT (CM-03 to CM-07) */}
      {subTab === 'compliance' && (
        <div className="space-y-5">
          {!compliancePerm.allowed && <PermissionNotice message={compliancePerm.reason ?? ''} />}

          {/* CM-03: Personal Account Dealing, Cross-Trade & Allocation Surveillance */}
          <Panel
            title="Conduct, Personal Account Dealing &amp; Allocation Surveillance (CM-03)"
            subtitle="Compliance adjudication of PA pre-clearance, cross-trade audits, and allocation fairness exceptions"
          >
            <div className="space-y-3 text-xs">
              {surveillanceCases.map((sc) => (
                <div key={sc.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">
                      {sc.id} · {sc.category}
                    </span>
                    <StatusIndicator
                      level={
                        sc.status === 'Cleared'
                          ? 'nominal'
                          : sc.status === 'Restricted'
                            ? 'breach'
                            : 'warning'
                      }
                      label={`${sc.status} (${sc.severity})`}
                    />
                  </div>
                  <div className="font-medium text-slate-800">{sc.subject}</div>
                  <div className="text-slate-500">
                    Owner: {sc.owner} · Flagged {sc.flaggedAt}
                  </div>
                  {sc.status === 'Pending Review' && onResolveSurveillance ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        aria-label={`Surveillance adjudication note for ${sc.id}`}
                        value={survNoteMap[sc.id] ?? ''}
                        onChange={(e) => setSurvNoteMap((p) => ({ ...p, [sc.id]: e.target.value }))}
                        placeholder="Enter compliance determination & blackout verification..."
                        className="flex-1 min-w-[220px] px-2.5 py-1 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        disabled={!compliancePerm.allowed}
                        onClick={() =>
                          onResolveSurveillance(
                            sc.id,
                            'Cleared',
                            survNoteMap[sc.id]?.trim() || 'Verified outside blackout period with zero desk conflict.'
                          )
                        }
                        className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded"
                      >
                        Clear Case
                      </button>
                      <button
                        type="button"
                        disabled={!compliancePerm.allowed}
                        onClick={() =>
                          onResolveSurveillance(
                            sc.id,
                            'Restricted',
                            survNoteMap[sc.id]?.trim() || 'Denied due to active firm watchlist & client order conflict.'
                          )
                        }
                        className="px-2.5 py-1 font-medium text-white bg-red-700 hover:bg-red-800 disabled:bg-slate-300 rounded"
                      >
                        Restrict
                      </button>
                    </div>
                  ) : (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                      Determination: {sc.decisionNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          {/* CM-04 Insider List + CM-06 Regulatory Obligations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Panel
              title="Insider / MNPI Information Barriers (CM-04)"
              subtitle="Wall-crossed desks and cleansing timelines enforced against OMS"
              action={
                onAddInsiderBarrier && (
                  <button
                    type="button"
                    disabled={!compliancePerm.allowed}
                    onClick={() => setShowBarrierForm((v) => !v)}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                  >
                    {showBarrierForm ? 'Cancel' : '+ Activate Barrier'}
                  </button>
                )
              }
            >
              <div className="space-y-3 text-xs">
                {showBarrierForm && onAddInsiderBarrier && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!barrierIssuer.trim() || !barrierContext.trim()) return;
                      onAddInsiderBarrier({
                        issuerName: barrierIssuer.trim(),
                        dealContext: barrierContext.trim(),
                        restrictedTeam: barrierTeam.trim() || 'IG Credit Research',
                        cleanseDateEst: barrierCleanse,
                      });
                      setBarrierIssuer('');
                      setBarrierContext('');
                      setShowBarrierForm(false);
                    }}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="ins-issuer" className="block font-medium text-slate-700 mb-1">
                          Restricted Issuer
                        </label>
                        <input
                          id="ins-issuer"
                          type="text"
                          value={barrierIssuer}
                          onChange={(e) => setBarrierIssuer(e.target.value)}
                          placeholder="e.g. Charter Communications Operating"
                          className="w-full px-2.5 py-1 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-team" className="block font-medium text-slate-700 mb-1">
                          Wall-Crossed Desk / Team
                        </label>
                        <input
                          id="ins-team"
                          type="text"
                          value={barrierTeam}
                          onChange={(e) => setBarrierTeam(e.target.value)}
                          className="w-full px-2.5 py-1 bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div className="md:col-span-2">
                        <label htmlFor="ins-ctx" className="block font-medium text-slate-700 mb-1">
                          Deal / MNPI Context
                        </label>
                        <input
                          id="ins-ctx"
                          type="text"
                          value={barrierContext}
                          onChange={(e) => setBarrierContext(e.target.value)}
                          placeholder="e.g. Pre-sounded 1st lien tender & refinancing wall"
                          className="w-full px-2.5 py-1 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-date" className="block font-medium text-slate-700 mb-1">
                          Est. Cleanse Date
                        </label>
                        <input
                          id="ins-date"
                          type="date"
                          value={barrierCleanse}
                          onChange={(e) => setBarrierCleanse(e.target.value)}
                          className="w-full px-2.5 py-1 bg-white border border-slate-300 rounded font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button type="submit" className="px-3 py-1 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded">
                        Enforce MNPI Barrier
                      </button>
                    </div>
                  </form>
                )}

                {insiderList.map((ins) => (
                  <div key={ins.id} className="p-3 border border-slate-200 rounded-md space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{ins.issuerName}</span>
                      <StatusIndicator
                        level={ins.status === 'Active Barrier' ? 'breach' : 'nominal'}
                        label={ins.status}
                      />
                    </div>
                    <div className="text-slate-700">{ins.dealContext}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                      <span>
                        Scope: {ins.restrictedTeam} · Wall-Crossed: {ins.wallCrossedAt} · Est Cleanse: {ins.cleanseDateEst}
                      </span>
                      {ins.status === 'Active Barrier' && onCleanseInsiderBarrier && (
                        <button
                          type="button"
                          disabled={!compliancePerm.allowed}
                          onClick={() => onCleanseInsiderBarrier(ins.id)}
                          className="px-2 py-0.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:bg-slate-100 disabled:text-slate-400 rounded whitespace-nowrap"
                        >
                          Cleanse Barrier
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel
              title="Regulatory Obligations &amp; Control Testing (CM-06)"
              subtitle="MAS Notice SFA 04-N21, MAS FEAT / AI Risk, SEC 206(4)-7, and GIPS compliance"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Framework · Control</th>
                      <th className="py-2 pr-3">Last Tested</th>
                      <th className="py-2 pr-3">Result</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {regObligations.map((reg) => (
                      <tr key={reg.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">{reg.framework}</div>
                          <div className="text-slate-500">{reg.controlName}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{reg.lastTested}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <StatusIndicator
                            level={reg.result === 'Effective' ? 'nominal' : 'warning'}
                            label={reg.result}
                          />
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {onTestRegControl && (
                            <button
                              type="button"
                              disabled={!compliancePerm.allowed}
                              onClick={() => onTestRegControl(reg.id)}
                              className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 rounded"
                            >
                              Run Control Test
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

          {/* Phase 2 Decision-Support: AI Compliance & Ops Anomaly Triage */}
          <Panel
            title="AI Compliance &amp; Operational Anomaly Triage (Phase 2 Decision-Support)"
            subtitle="Cross-domain synthesis of risk exceptions, surveillance alerts, trade breaks, and DQ anomalies — advisory only"
            action={
              <button
                type="button"
                onClick={handleRunComplianceAnomalyTriage}
                disabled={triageLoading}
                className="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
              >
                {triageLoading ? 'Analyzing Signals...' : 'Run Gemini Anomaly Triage'}
              </button>
            }
          >
            <div className="space-y-3 text-xs">
              {triageError && (
                <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800">
                  {triageError}
                </div>
              )}
              {!triageResult ? (
                <p className="text-slate-500">
                  Synthesize {exceptions.length} risk exception(s), {surveillanceCases.length} surveillance case(s),{' '}
                  {tradeBreaks.length} settlement break(s), and {dataIssues.length} data issue(s) into a prioritized human triage brief.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded text-amber-900">
                    <span className="font-semibold">
                      Advisory Only · Pending Compliance Officer Adjudication ({triageResult.modelVersion})
                    </span>
                    <StatusIndicator level="pending" label="DA-09 Redacted" />
                  </div>
                  <p className="text-slate-700 leading-relaxed">{triageResult.executiveSummary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {triageResult.prioritizedAnomalies.map((an, i) => (
                      <div key={i} className="p-3 border border-slate-200 rounded-md space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{an.title}</span>
                          <span className="font-mono text-[11px] text-amber-800">{an.severity}</span>
                        </div>
                        <div className="text-slate-500">Owner: {an.recommendedOwner}</div>
                        <p className="text-slate-700">{an.nextAction}</p>
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">Limitations: </span>
                    {triageResult.limitations}
                  </div>
                </div>
              )}
            </div>
          </Panel>

          {/* CM-07: Client Complaints Register */}
          <Panel
            title="Client Complaint Register &amp; Resolution SLA (CM-07)"
            subtitle="Formal fiduciary complaint intake, root-cause documentation, and 5-business-day SLA tracking"
            action={
              onAddComplaint && (
                <button
                  type="button"
                  onClick={() => setShowComplaintForm((v) => !v)}
                  className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                >
                  {showComplaintForm ? 'Cancel' : '+ Log Client Complaint'}
                </button>
              )
            }
          >
            <div className="space-y-4 text-xs">
              {showComplaintForm && onAddComplaint && (
                <form onSubmit={handleSubmitComplaint} className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                  {cmpError && <p className="text-red-700">{cmpError}</p>}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="cmp-client" className="block font-medium text-slate-700 mb-1">
                        Client Institution
                      </label>
                      <input
                        id="cmp-client"
                        type="text"
                        value={cmpClient}
                        onChange={(e) => setCmpClient(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="cmp-cat" className="block font-medium text-slate-700 mb-1">
                        Complaint Category
                      </label>
                      <select
                        id="cmp-cat"
                        value={cmpCategory}
                        onChange={(e) => setCmpCategory(e.target.value as ClientComplaintRecord['category'])}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value="Reporting Inquiry">Reporting Inquiry</option>
                        <option value="Execution Quality">Execution Quality</option>
                        <option value="Mandate Restriction">Mandate Restriction</option>
                        <option value="Fee Disclosure">Fee Disclosure</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="cmp-sum" className="block font-medium text-slate-700 mb-1">
                        Issue Summary
                      </label>
                      <input
                        id="cmp-sum"
                        type="text"
                        value={cmpSummary}
                        onChange={(e) => setCmpSummary(e.target.value)}
                        placeholder="Describe client concern & evidence requested..."
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                    >
                      Register Complaint
                    </button>
                  </div>
                </form>
              )}

              {complaints.map((cmp) => (
                <div key={cmp.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">
                      {cmp.id} · {cmp.clientName} ({cmp.category})
                    </span>
                    <StatusIndicator
                      level={cmp.status === 'Resolved' ? 'nominal' : 'warning'}
                      label={`${cmp.status} · SLA ${cmp.slaDeadline}`}
                    />
                  </div>
                  <p className="text-slate-700">{cmp.summary}</p>
                  {cmp.status === 'Investigating' && onResolveComplaint ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        aria-label={`Complaint resolution summary for ${cmp.id}`}
                        value={cmpResolutionMap[cmp.id] ?? ''}
                        onChange={(e) => setCmpResolutionMap((p) => ({ ...p, [cmp.id]: e.target.value }))}
                        placeholder="Document resolution evidence sent to client..."
                        className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        disabled={!compliancePerm.allowed}
                        onClick={() =>
                          onResolveComplaint(
                            cmp.id,
                            cmpResolutionMap[cmp.id]?.trim() || 'Delivered multi-dealer RFQ trace & reconciliation pack to client committee.'
                          )
                        }
                        className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                      >
                        Resolve Complaint
                      </button>
                    </div>
                  ) : (
                    <div className="p-2 bg-emerald-50 text-emerald-900 rounded">
                      Resolution: {cmp.resolutionSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          {/* CM-05: Marketing & Client Communication Review + Conflicts Register + Confidential Whistleblowing */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {marketingReviews.length > 0 && (
              <Panel
                title="Marketing &amp; Client Communication Review (CM-05)"
                subtitle="Compliance pre-clearance of factsheets, performance claims, and AI commentary disclosures"
              >
                {!marketingConductPerm.allowed && (
                  <div className="mb-3">
                    <PermissionNotice message={marketingConductPerm.reason ?? ''} />
                  </div>
                )}
                <div className="space-y-3 text-xs">
                  {marketingReviews.map((item) => (
                    <div key={item.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {item.id} · {item.assetType}
                        </span>
                        <StatusIndicator
                          level={
                            item.complianceStatus === 'Approved'
                              ? 'nominal'
                              : item.complianceStatus === 'Revision Requested'
                                ? 'breach'
                                : 'pending'
                          }
                          label={item.complianceStatus}
                        />
                      </div>
                      <div className="font-medium text-slate-800">{item.title}</div>
                      <div className="text-slate-500">
                        Owner: {item.owner} · Submitted {item.submittedAt} · Disclosures Verified:{' '}
                        {item.disclosureChecked ? 'Yes' : 'Pending'}
                      </div>
                      {item.reviewerNote && (
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                          Reviewer Note: {item.reviewerNote}
                        </div>
                      )}
                      {item.complianceStatus !== 'Approved' && onReviewMarketingItem && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            aria-label={`Marketing review note for ${item.id}`}
                            value={mktNoteMap[item.id] ?? ''}
                            onChange={(e) => setMktNoteMap((p) => ({ ...p, [item.id]: e.target.value }))}
                            placeholder="Enter GIPS / fee disclosure attestation note..."
                            className="flex-1 min-w-[180px] px-2.5 py-1 border border-slate-300 rounded text-xs"
                          />
                          <button
                            type="button"
                            disabled={!marketingConductPerm.allowed}
                            onClick={() =>
                              onReviewMarketingItem(
                                item.id,
                                'Approved',
                                mktNoteMap[item.id]?.trim() || 'Verified balanced risk/yield disclosures & net-of-fee metrics.'
                              )
                            }
                            className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={!marketingConductPerm.allowed}
                            onClick={() =>
                              onReviewMarketingItem(
                                item.id,
                                'Revision Requested',
                                mktNoteMap[item.id]?.trim() || 'Attach benchmark period comparison and drawdown footnote.'
                              )
                            }
                            className="px-2.5 py-1 font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:text-slate-400 rounded whitespace-nowrap"
                          >
                            Request Revision
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Panel>
            )}

            {conflictsRegister.length > 0 && (
              <Panel
                title="Conflicts-of-Interest Register &amp; Revenue-Sharing Policy"
                subtitle="Institutional controls preventing soft-dollar inducements, affiliated bias, and unfair trade allocation"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Conflict Area · Owner</th>
                        <th className="py-2 pr-3">Mitigation Control</th>
                        <th className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {conflictsRegister.map((cf) => (
                        <tr key={cf.id}>
                          <td className="py-2.5 pr-3 align-top">
                            <div className="font-medium text-slate-900">{cf.category}</div>
                            <div className="text-[11px] text-slate-500">
                              {cf.owner} · Audited {cf.lastAuditedAt}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 align-top text-slate-600">
                            <div>{cf.mitigationControl}</div>
                            <div className="text-[11px] font-mono text-emerald-700 mt-0.5">
                              Revenue Sharing: {cf.revenueSharingAllowed ? 'Permitted' : 'Prohibited (0 bps)'}
                            </div>
                          </td>
                          <td className="py-2.5 align-top text-right whitespace-nowrap">
                            <StatusIndicator
                              level={cf.status === 'Controlled' ? 'nominal' : cf.status === 'Monitoring' ? 'warning' : 'breach'}
                              label={cf.status}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            )}
          </div>

          {/* CM-08: Confidential Whistleblowing & Conduct Escalation Channel */}
          <Panel
            title="Confidential Whistleblowing &amp; Conduct Escalation (CM-08)"
            subtitle="Protected intake channel for policy breaches, allocation concerns, and marketing anomalies with Compliance investigation tracking"
            action={
              onSubmitConductReport && (
                <button
                  type="button"
                  onClick={() => setShowConductForm((v) => !v)}
                  className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                >
                  {showConductForm ? 'Cancel' : '+ Submit Protected Report'}
                </button>
              )
            }
          >
            <div className="space-y-3 text-xs">
              {showConductForm && onSubmitConductReport && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!conductSummary.trim()) return;
                    onSubmitConductReport({
                      category: conductCat,
                      summary: conductSummary.trim(),
                      anonymous: conductAnon,
                    });
                    setConductSummary('');
                    setShowConductForm(false);
                  }}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="wb-cat" className="block font-medium text-slate-700 mb-1">Escalation Category</label>
                      <select
                        id="wb-cat"
                        value={conductCat}
                        onChange={(e) => setConductCat(e.target.value as ConductWhistleblowingReport['category'])}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      >
                        <option value="Whistleblowing / Confidential">Whistleblowing / Confidential</option>
                        <option value="Conduct Breach">Conduct Breach</option>
                        <option value="Allocation Anomaly">Allocation Anomaly</option>
                        <option value="Marketing Claim">Marketing Claim</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="wb-sum" className="block font-medium text-slate-700 mb-1">Protected Report Details</label>
                      <input
                        id="wb-sum"
                        type="text"
                        required
                        value={conductSummary}
                        onChange={(e) => setConductSummary(e.target.value)}
                        placeholder="Describe observed conduct concern, order reference, or policy breach..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={conductAnon}
                        onChange={(e) => setConductAnon(e.target.checked)}
                      />
                      <span>Route as Anonymous / Restricted-Access Whistleblowing Intake</span>
                    </label>
                    <button type="submit" className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded">
                      Route to Compliance Officer
                    </button>
                  </div>
                </form>
              )}

              {conductReports.map((rep) => (
                <div key={rep.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {rep.id} · {rep.category}
                    </span>
                    <StatusIndicator
                      level={rep.status === 'Closed' ? 'nominal' : rep.status === 'Escalated' ? 'breach' : 'warning'}
                      label={`${rep.status} · ${rep.confidentialityLevel}`}
                    />
                  </div>
                  <p className="text-slate-700">{rep.summary}</p>
                  <div className="text-slate-500">
                    Lead Investigator: {rep.investigator} · Logged {rep.submittedAt}
                  </div>
                  {rep.resolutionNote && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                      Investigation Outcome: {rep.resolutionNote}
                    </div>
                  )}
                  {rep.status !== 'Closed' && onUpdateConductReport && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        aria-label={`Conduct investigation note for ${rep.id}`}
                        value={conductNoteMap[rep.id] ?? ''}
                        onChange={(e) => setConductNoteMap((p) => ({ ...p, [rep.id]: e.target.value }))}
                        placeholder="Enter Compliance investigation findings..."
                        className="flex-1 min-w-[200px] px-2.5 py-1 border border-slate-300 rounded text-xs"
                      />
                      {rep.status === 'Open Investigation' && (
                        <button
                          type="button"
                          disabled={!marketingConductPerm.allowed}
                          onClick={() =>
                            onUpdateConductReport(
                              rep.id,
                              'Escalated',
                              conductNoteMap[rep.id]?.trim() || 'Escalated to Independent Audit Committee Chair.'
                            )
                          }
                          className="px-2.5 py-1 font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 rounded whitespace-nowrap"
                        >
                          Escalate to Board
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!marketingConductPerm.allowed}
                        onClick={() =>
                          onUpdateConductReport(
                            rep.id,
                            'Closed',
                            conductNoteMap[rep.id]?.trim() || 'Remediation verified and closed by Compliance Officer.'
                          )
                        }
                        className="px-2.5 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                      >
                        Close Case
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* 3. DATA QUALITY & LINEAGE */}
      {subTab === 'data' && (
        <div className="space-y-5">
          <Panel
            title="Enterprise Data Lineage: Source to Golden Master to Client Output"
            subtitle="End-to-end traceability with DA-09 confidential data guardrails"
          >
            <DataLineageDiagram />
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Panel
              title="Domain Data-Quality Scorecards (DA-05)"
              subtitle="Freshness SLAs, completeness & accuracy scores"
              action={
                onRunDataValidationSweep && (
                  <button
                    type="button"
                    disabled={!dataReleasePerm.allowed}
                    title={dataReleasePerm.reason}
                    onClick={onRunDataValidationSweep}
                    className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 rounded whitespace-nowrap"
                  >
                    Run DQ Ingestion Sweep
                  </button>
                )
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Domain · Vendor</th>
                      <th className="py-2 pr-3 text-right">Freshness</th>
                      <th className="py-2 pr-3 text-right">Complete</th>
                      <th className="py-2 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dataSources.map((ds) => (
                      <tr key={ds.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">{ds.domain}</div>
                          <div className="text-slate-500">{ds.vendor}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                          {ds.freshnessMinutes}m / {ds.slaMinutes}m
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{ds.completenessPct}%</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {ds.accuracyScore.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title="Data-Quality Exception Queue (DA-06)" subtitle="Stale prices, missing ratings & custodian recon breaks">
              <div className="space-y-3 text-xs">
                {dataIssues.map((iss) => (
                  <div key={iss.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        {iss.id} · {iss.issueType}
                      </span>
                      <StatusIndicator
                        level={iss.status === 'Remediated' ? 'nominal' : iss.severity === 'High' ? 'breach' : 'warning'}
                        label={`${iss.status} (${iss.severity})`}
                      />
                    </div>
                    <div className="text-slate-800 font-medium">{iss.securityDesc}</div>
                    <div className="text-slate-500">
                      Owner: {iss.owner} · Detected: {iss.detectedAt}
                    </div>
                    {iss.status === 'Open' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Remediation note for ${iss.id}`}
                          value={issueEvidenceMap[iss.id] ?? ''}
                          onChange={(e) => setIssueEvidenceMap((p) => ({ ...p, [iss.id]: e.target.value }))}
                          placeholder="Override vendor quote / closure evidence..."
                          className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onRemediateDataIssue(
                              iss.id,
                              issueEvidenceMap[iss.id]?.trim() || 'Verified secondary dealer quote in golden master.'
                            )
                          }
                          className="px-2.5 py-1 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                        >
                          Remediate
                        </button>
                      </div>
                    ) : (
                      <div className="text-emerald-800 bg-emerald-50 p-2 rounded">
                        Closure Evidence: {iss.closureEvidence}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* 8-Rule Data Quality Validation Matrix (DA-05) */}
          <Panel
            title="8-Rule Data Quality Validation Engine Matrix (DA-05)"
            subtitle="Automated completeness, format, range, duplicate, stale-price, outlier, cross-field, and custodian reconciliation checks"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Validation Rule</th>
                    <th className="py-2 pr-3 text-right">Records Evaluated</th>
                    <th className="py-2 pr-3 text-right">Open Failures</th>
                    <th className="py-2 pr-3 text-right">Pass Rate</th>
                    <th className="py-2 text-right">Gate State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dqRuleMatrix.map((rule) => (
                    <tr key={rule.ruleName} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-medium text-slate-900">{rule.ruleName}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {rule.recordsEvaluated.toLocaleString()}
                      </td>
                      <td className={`py-2 pr-3 text-right font-mono tabular-nums ${rule.failuresOpen > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'}`}>
                        {rule.failuresOpen}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {rule.passRatePct.toFixed(2)}%
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <StatusIndicator
                          level={rule.status === 'Pass' ? 'nominal' : rule.status === 'Warning' ? 'warning' : 'breach'}
                          label={rule.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* DA-07 Snapshots & DA-08 Access Control */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Panel
              title="Immutable Data Snapshot Registry &amp; Restatement (DA-07)"
              subtitle="Historical point-in-time reconstruction & restatement locked for GIPS attribution and regulatory audit"
            >
              <div className="space-y-3 text-xs">
                {!dataReleasePerm.allowed && <PermissionNotice message={dataReleasePerm.reason ?? ''} />}
                {dataSnapshots.map((snap) => {
                  const isSel = snap.snapshotId === selectedSnapshotId;
                  return (
                    <div
                      key={snap.snapshotId}
                      onClick={() => setSelectedSnapshotId(snap.snapshotId)}
                      className={`p-3 border rounded-md cursor-pointer transition-colors ${
                        isSel ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-900">{snap.snapshotId}</span>
                        <span className="font-mono text-emerald-700">
                          {snap.completenessPct.toFixed(1)}% · {snap.restatementStatus ?? 'Canonical'}
                        </span>
                      </div>
                      <div className="font-medium text-slate-800 mt-0.5">{snap.label}</div>
                      <div className="text-slate-500 mt-0.5">
                        {snap.capturedAt} · {snap.reconciledPortfolios} Accounts · {snap.custodianSignOff}
                      </div>
                      {snap.restatementNote && (
                        <div className="mt-1 text-amber-800 bg-amber-50 px-2 py-1 rounded">
                          Restatement: {snap.restatementNote}
                        </div>
                      )}
                    </div>
                  );
                })}
                {selectedSnapshot && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Reconstructed State ({selectedSnapshot.snapshotId})
                      </span>
                      <span className="font-mono text-slate-700">
                        NAV ${(selectedSnapshot.reconstructedNavUsdM ?? 632.94).toFixed(2)}M · Dur{' '}
                        {(selectedSnapshot.reconstructedDurationYrs ?? 8.64).toFixed(2)} yrs
                      </span>
                    </div>
                    {onRestateDataSnapshot && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label="Restatement audit reason"
                          value={restatementNote}
                          onChange={(e) => setRestatementNote(e.target.value)}
                          placeholder="Reason for snapshot restatement / pricing adjustment..."
                          className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          disabled={!dataReleasePerm.allowed}
                          onClick={() => {
                            onRestateDataSnapshot(
                              selectedSnapshot.snapshotId,
                              restatementNote.trim() || 'Applied T+0 custodian accrued-interest restatement.'
                            );
                            setRestatementNote('');
                          }}
                          className="px-2.5 py-1 font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                        >
                          Restate Snapshot
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Panel>

            <Panel
              title="Data Classification, Residency &amp; Role Access Policy (DA-08 / DA-09)"
              subtitle="Jurisdictional residency, retention enforcement, and PII masking guardrails"
            >
              <div className="space-y-4 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Classification Tier</th>
                      <th className="py-2 pr-3">Authorized Roles</th>
                      <th className="py-2">AI / Egress Guardrail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Restricted Client PII &amp; Account IDs</td>
                      <td className="py-2.5 pr-3 text-slate-600">Compliance, Client Portal, Executive</td>
                      <td className="py-2.5 text-red-700 font-medium">Blocked &amp; Redacted (DA-09)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Confidential Position Books &amp; Orders</td>
                      <td className="py-2.5 pr-3 text-slate-600">PM, Trader (Blotter), Risk, Ops</td>
                      <td className="py-2.5 text-slate-600">Aggregated attribution metrics only</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Public Issuer Filings &amp; Market Curves</td>
                      <td className="py-2.5 pr-3 text-slate-600">All Fiduciary Desk Roles</td>
                      <td className="py-2.5 text-emerald-700 font-medium">Permitted with citation trace</td>
                    </tr>
                  </tbody>
                </table>

                {onUpdateResidencyPolicy && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">Jurisdictional Residency &amp; Retention Policy</span>
                      <span className="text-[11px] text-slate-500">
                        Last reviewed {policyDraft.lastReviewedAt} by {policyDraft.reviewedBy}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="res-region" className="block font-medium text-slate-700 mb-1">
                          Primary Data Residency
                        </label>
                        <select
                          id="res-region"
                          value={policyDraft.primaryRegion}
                          onChange={(e) =>
                            setPolicyDraft((p) => ({
                              ...p,
                              primaryRegion: e.target.value as DataResidencyPolicy['primaryRegion'],
                            }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="Singapore (ap-southeast-1 · MAS Notice)">Singapore (ap-southeast-1 · MAS Notice)</option>
                          <option value="EU / Norway (eu-north-1 · GDPR)">EU / Norway (eu-north-1 · GDPR)</option>
                          <option value="United States (us-east-1 · SEC)">United States (us-east-1 · SEC)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="res-ret" className="block font-medium text-slate-700 mb-1">
                          Immutable Archive Retention (Years)
                        </label>
                        <input
                          id="res-ret"
                          type="number"
                          min={5}
                          max={15}
                          value={policyDraft.retentionYears}
                          onChange={(e) =>
                            setPolicyDraft((p) => ({ ...p, retentionYears: Math.max(5, Number(e.target.value) || 7) }))
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={policyDraft.strictAiPiiMasking}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({ ...p, strictAiPiiMasking: e.target.checked }))
                            }
                          />
                          <span>Strict DA-09 AI PII Masking</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={policyDraft.immutableAuditLock}
                            onChange={(e) =>
                              setPolicyDraft((p) => ({ ...p, immutableAuditLock: e.target.checked }))
                            }
                          />
                          <span>WORM Audit Lock</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={!dataReleasePerm.allowed}
                        onClick={() => {
                          onUpdateResidencyPolicy(policyDraft);
                          setPolicySavedNote(`Saved policy (${policyDraft.primaryRegion}, ${policyDraft.retentionYears}y retention).`);
                        }}
                        className="px-3 py-1 font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                      >
                        Save Residency Policy
                      </button>
                    </div>
                    {policySavedNote && (
                      <div role="status" className="text-emerald-800">
                        {policySavedNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Panel>
          </div>

          <Phase1DataFoundationPanels
            activeRole={activeRole}
            securities={securities}
            researchDocs={researchDocs}
            onIngestResearchDoc={onIngestResearchDoc}
            onUpdateDocRetentionStatus={onUpdateDocRetentionStatus}
          />
        </div>
      )}

      {/* 4. AI & MODEL GOVERNANCE */}
      {subTab === 'aigov' && (
        <div className="space-y-5">
          <Panel
            title="AI &amp; Quantitative Model Governance Inventory (AI-01 to AI-09)"
            subtitle="MAS lifecycle controls: Use case submission, non-self-approval validation, drift monitoring & safe retirement"
            action={
              onSubmitAIUseCase && (
                <button
                  type="button"
                  onClick={() => setShowAiIntake((v) => !v)}
                  className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                >
                  {showAiIntake ? 'Cancel' : '+ Submit AI Use Case'}
                </button>
              )
            }
          >
            <div className="space-y-4">
              {showAiIntake && onSubmitAIUseCase && (
                <form
                  onSubmit={handleCreateAIUseCase}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs"
                >
                  <div className="font-semibold text-slate-900">
                    Register New AI / Quantitative Use Case (Enters Staging Pending Independent Validation)
                  </div>
                  {aiIntakeError && <p className="text-red-700">{aiIntakeError}</p>}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label htmlFor="ai-uc-name" className="block font-medium text-slate-700 mb-1">
                        Model / AI System Name
                      </label>
                      <input
                        id="ai-uc-name"
                        type="text"
                        value={aiName}
                        onChange={(e) => setAiName(e.target.value)}
                        placeholder="e.g. Prepayment & Convexity Regime Classifier"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label htmlFor="ai-uc-phase" className="block font-medium text-slate-700 mb-1">
                        Deployment Phase
                      </label>
                      <select
                        id="ai-uc-phase"
                        value={aiPhase}
                        onChange={(e) => setAiPhase(e.target.value as GovernedAIModel['phase'])}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      >
                        <option value="Phase 1: Assistive">Phase 1: Assistive</option>
                        <option value="Phase 2: Decision-Support">Phase 2: Decision-Support</option>
                        <option value="Phase 3: High-Impact">Phase 3: High-Impact</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ai-uc-mat" className="block font-medium text-slate-700 mb-1">
                        Materiality Tier
                      </label>
                      <select
                        id="ai-uc-mat"
                        value={aiMat}
                        onChange={(e) => setAiMat(e.target.value as GovernedAIModel['riskMateriality'])}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ai-uc-over" className="block font-medium text-slate-700 mb-1">
                        Human Oversight Mode
                      </label>
                      <select
                        id="ai-uc-over"
                        value={aiOversight}
                        onChange={(e) => setAiOversight(e.target.value as GovernedAIModel['oversightMode'])}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      >
                        <option value="Mandatory Human Approval">Mandatory Human Approval</option>
                        <option value="Sampled Review (20%)">Sampled Review (20%)</option>
                        <option value="Dual Sign-off + Hard Guardrails">Dual Sign-off + Hard Guardrails</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ai-uc-src" className="block font-medium text-slate-700 mb-1">
                        Approved Data Sources (Comma-Separated)
                      </label>
                      <input
                        id="ai-uc-src"
                        type="text"
                        value={aiSources}
                        onChange={(e) => setAiSources(e.target.value)}
                        placeholder="e.g. Agency MBS Factor Feed, Treasury Key-Rate Curve"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                    >
                      Register AI Use Case
                    </button>
                  </div>
                </form>
              )}

              {!canPerformAction(activeRole, 'APPROVE_HIGH_RISK_AI_MODEL', { isHighRiskModel: true }).allowed && (
                <PermissionNotice
                  message={
                    canPerformAction(activeRole, 'APPROVE_HIGH_RISK_AI_MODEL', { isHighRiskModel: true }).reason ?? ''
                  }
                />
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Model / AI System</th>
                      <th className="py-2 pr-3">Phase · Materiality</th>
                      <th className="py-2 pr-3">Accountable Owners</th>
                      <th className="py-2 pr-3 text-right">Acc / Drift / Override</th>
                      <th className="py-2 pr-3">Validation · State</th>
                      <th className="py-2 text-right">Lifecycle Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {aiModels.map((mod) => {
                      const isHighRisk = mod.riskMateriality === 'High';
                      const approvePerm = canPerformAction(activeRole, 'APPROVE_AI_USE_CASE', {
                        isHighRiskModel: isHighRisk,
                      });
                      const isRetired = mod.deploymentStatus === 'Retired';

                      return (
                        <tr key={mod.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 align-top">
                            <div className="font-semibold text-slate-900">
                              {mod.name} <span className="font-mono font-normal text-slate-500">{mod.version}</span>
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              Oversight: {mod.oversightMode}
                              {mod.useRestriction ? ` · Boundary: ${mod.useRestriction}` : ''}
                            </div>
                            {mod.fairnessAssessment && (
                              <div className="text-[11px] text-emerald-700 mt-0.5">
                                Fairness ({mod.fairnessAssessment.status}): {mod.fairnessAssessment.scope}
                              </div>
                            )}
                            {mod.validationDimensions && (
                              <div className="text-[11px] text-slate-500 mt-1">
                                7-Dim Val: {mod.validationDimensions.conceptualSoundness.split(';')[0]} · Backtest: {mod.validationDimensions.backtesting} · Challenge: {mod.validationDimensions.independentChallenge}
                              </div>
                            )}
                            {mod.lastChangeNote && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                Change: {mod.lastChangeNote} {mod.postImplReviewStatus ? `(${mod.postImplReviewStatus})` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-3 align-top whitespace-nowrap">
                            <div className="text-slate-800">{mod.phase}</div>
                            <div className={isHighRisk ? 'text-amber-700 font-medium' : 'text-slate-500'}>
                              Materiality: {mod.riskMateriality}
                            </div>
                          </td>
                          <td className="py-3 pr-3 align-top text-slate-600">
                            <div>Biz: {mod.businessOwner}</div>
                            <div>Val: {mod.independentValidator}</div>
                          </td>
                          <td className="py-3 pr-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{mod.accuracyPct.toFixed(1)}% Acc</div>
                            <div className={mod.driftScore > 0.15 ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                              Drift {mod.driftScore.toFixed(2)} · Ovr {mod.overrideRatePct}%
                            </div>
                          </td>
                          <td className="py-3 pr-3 align-top whitespace-nowrap">
                            <StatusIndicator
                              level={
                                isRetired
                                  ? 'breach'
                                  : mod.validationStatus === 'Validated'
                                    ? 'nominal'
                                    : 'warning'
                              }
                              label={`${mod.validationStatus} · ${mod.deploymentStatus}`}
                            />
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              Validated: {mod.lastValidatedAt}
                            </div>
                          </td>
                          <td className="py-3 align-top text-right">
                            <div className="space-y-1.5">
                              {!isRetired && onProposeAIModelChange && (
                                <input
                                  type="text"
                                  aria-label={`Version change note for ${mod.id}`}
                                  value={modelChangeNoteMap[mod.id] ?? ''}
                                  onChange={(e) =>
                                    setModelChangeNoteMap((p) => ({ ...p, [mod.id]: e.target.value }))
                                  }
                                  placeholder="Change note for next release..."
                                  className="w-full min-w-[160px] px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                                />
                              )}
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {!isRetired && onRunAIValidation && (
                                  <button
                                    type="button"
                                    onClick={() => onRunAIValidation(mod.id)}
                                    className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded whitespace-nowrap"
                                  >
                                    Run Validation
                                  </button>
                                )}
                                {!isRetired && onProposeAIModelChange && (
                                  <button
                                    type="button"
                                    disabled={!modelChangePerm.allowed}
                                    title={modelChangePerm.reason}
                                    onClick={() =>
                                      onProposeAIModelChange(
                                        mod.id,
                                        `${mod.version}-rc1`,
                                        modelChangeNoteMap[mod.id]?.trim() || 'Prompt & covariance parameter recalibration'
                                      )
                                    }
                                    className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded whitespace-nowrap"
                                  >
                                    Bump Version
                                  </button>
                                )}
                                {!isRetired && mod.postImplReviewStatus === 'Scheduled' && onCompletePostImplReview && (
                                  <button
                                    type="button"
                                    disabled={!approvePerm.allowed && !modelChangePerm.allowed}
                                    onClick={() => onCompletePostImplReview(mod.id)}
                                    className="px-2 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 rounded whitespace-nowrap"
                                  >
                                    Complete Post-Impl Review
                                  </button>
                                )}
                                {!isRetired && mod.previousVersion && onRollbackAIModel && (
                                  <button
                                    type="button"
                                    disabled={!modelChangePerm.allowed}
                                    onClick={() => onRollbackAIModel(mod.id)}
                                    className="px-2 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:text-slate-400 rounded whitespace-nowrap"
                                  >
                                    Rollback
                                  </button>
                                )}
                                {!isRetired && mod.validationStatus !== 'Validated' && (
                                  <button
                                    type="button"
                                    disabled={!approvePerm.allowed}
                                    title={approvePerm.reason}
                                    onClick={() => onValidateAIModel(mod.id)}
                                    className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                                  >
                                    Approve &amp; Promote
                                  </button>
                                )}
                                {!isRetired && (
                                  <button
                                    type="button"
                                    onClick={() => onRetireAIModel(mod.id)}
                                    className="px-2 py-1 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded whitespace-nowrap"
                                  >
                                    Retire
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>

          {/* AI-10: Prompt, Retrieved Context & Human Oversight Log */}
          <Panel
            title="AI Prompt, Retrieved Context &amp; Human Oversight Log (AI-10)"
            subtitle="Complete inference traceability proving PII redaction and accountable human review"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Use Case · Model</th>
                    <th className="py-2 pr-3">Retrieved Context</th>
                    <th className="py-2 pr-3">DA-09 Redaction</th>
                    <th className="py-2 pr-3">Human Reviewer</th>
                    <th className="py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aiPromptLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-slate-500 whitespace-nowrap">{log.timestamp}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{log.useCase}</div>
                        <div className="font-mono text-[11px] text-slate-500">{log.modelVersion}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{log.retrievedContext}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusIndicator
                          level={log.piiRedacted ? 'nominal' : 'breach'}
                          label={log.piiRedacted ? 'PII Redacted' : 'Alert'}
                        />
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{log.humanReviewer}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <StatusIndicator
                          level={
                            log.decision === 'Approved' || log.decision === 'Edited & Approved'
                              ? 'nominal'
                              : log.decision === 'Rejected'
                                ? 'breach'
                                : 'pending'
                          }
                          label={log.decision}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Phase1AiGuardrailsPanel aiFoundationAssets={aiFoundationAssets} />
        </div>
      )}

      {/* 5. IAM, PAM, POLICY REPOSITORY, CONTROL TESTS & NOTIFICATIONS */}
      {subTab === 'iam_controls' && (
        <Phase1IamPolicyTab
          activeRole={activeRole}
          iamPolicies={iamPolicies}
          pamRequests={pamRequests}
          firmPolicies={firmPolicies}
          controlTests={controlTests}
          notifications={notifications}
          onCertifyAccessReview={onCertifyAccessReview}
          onCreatePamRequest={onCreatePamRequest}
          onApprovePamRequest={onApprovePamRequest}
          onRevokePamRequest={onRevokePamRequest}
          onRotatePamCredentials={onRotatePamCredentials}
          onApproveFirmPolicy={onApproveFirmPolicy}
          onRunControlTest={onRunControlTest}
          onAcknowledgeNotification={onAcknowledgeNotification}
        />
      )}

      {/* 6. GLOBAL IMMUTABLE AUDIT TRAIL */}
      {subTab === 'audit' && (
        <Panel
          title="Immutable Platform Decision &amp; Action Audit Trail"
          subtitle="Traceable record of mandate edits, AI human reviews, trade promotions, fills, surveillance, and resilience drills"
          action={
            <select
              aria-label="Filter audit events by module"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
            >
              <option value="ALL">All Modules</option>
              <option value="Client Portal">Client Portal</option>
              <option value="Mandate">Mandate</option>
              <option value="Research & AI">Research &amp; AI</option>
              <option value="Portfolio">Portfolio</option>
              <option value="Trading">Trading</option>
              <option value="Risk & ERM">Risk &amp; ERM</option>
              <option value="Compliance">Compliance</option>
              <option value="Operations">Operations</option>
              <option value="Data">Data</option>
              <option value="AI Governance">AI Governance</option>
              <option value="Reporting">Reporting</option>
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Module</th>
                  <th className="py-2 pr-3">Actor · Role</th>
                  <th className="py-2 pr-3">Action &amp; Entity</th>
                  <th className="py-2">Trace Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudit.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {ev.timestamp}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800 whitespace-nowrap">{ev.module}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{ev.actorName}</span>{' '}
                      <span className="text-slate-500">({ev.actorRole})</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{ev.action}</div>
                      <div className="font-mono text-[11px] text-slate-500">{ev.entityRef}</div>
                    </td>
                    <td className="py-2.5 text-slate-600">{ev.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

