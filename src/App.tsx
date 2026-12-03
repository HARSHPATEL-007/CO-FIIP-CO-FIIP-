import React, { useEffect, useMemo, useState } from 'react';
import {
  AIBrief,
  AiCopilotInteraction,
  AIPromptAuditLog,
  ApiCatalogEndpoint,
  ApiIntegrationConnection,
  AppSurfaceMode,
  BcpDrillRecord,
  CashFlowInputs,
  ClientComplaintRecord,
  ClientCouncilResolution,
  ClientMandateRequest,
  ClientRecord,
  ClientReport,
  ClientServiceInquiry,
  ComplianceSurveillanceCase,
  ConductWhistleblowingReport,
  ConflictsRegisterEntry,
  CorporateActionEvent,
  CounterpartyExposure,
  CreditRating,
  CustomerWorkspaceId,
  CyberSecurityEvent,
  DataQualityIssue,
  DataResidencyPolicy,
  DataSnapshotRecord,
  DataSourceHealth,
  DerivativeOverlayPosition,
  ErmRiskRegisterItem,
  GlobalAuditEvent,
  GovernedAIModel,
  InsiderListEntry,
  InvestmentDecisionRecord,
  Issuer,
  JurisdictionRuleMapping,
  Mandate,
  MandateRules,
  MarketingReviewItem,
  OperatingCadenceTask,
  OperationalIncident,
  OptimizationProposal,
  OptimizationRunRecord,
  Order,
  PlatformFeatureRecord,
  Position,
  RegulatoryObligation,
  ReportTranslationRecord,
  ResearchNote,
  RiskAppetiteReviewRecord,
  RiskException,
  SubPortfolioSleeve,
  TradeBreak,
  TradeIntent,
  UserRole,
  WatchlistEntry,
  WhatIfSimulationResult,
  ResearchDocumentRecord,
  IamAbacPolicyEntry,
  PrivilegedAccessRequest,
  ReportScheduleItem,
  FirmPolicyRecord,
  ControlTestEvidenceRecord,
  GovernanceNotification,
  AiFoundationAsset,
} from './domain/types';
import {
  SEED_AI_BRIEFS,
  SEED_AI_COPILOT_INTERACTIONS,
  SEED_AI_MODELS,
  SEED_AI_PROMPT_LOGS,
  SEED_API_CATALOG,
  SEED_API_INTEGRATIONS,
  SEED_AUDIT_EVENTS,
  SEED_BCP_DRILLS,
  SEED_CLIENTS,
  SEED_CLIENT_COMPLAINTS,
  SEED_CLIENT_COUNCIL_RESOLUTIONS,
  SEED_CLIENT_REPORTS,
  SEED_CONDUCT_REPORTS,
  SEED_CONFLICTS_REGISTER,
  SEED_CORPORATE_ACTIONS,
  SEED_COUNTERPARTIES,
  SEED_CYBER_EVENTS,
  SEED_DATA_ISSUES,
  SEED_DATA_SNAPSHOTS,
  SEED_DATA_SOURCES,
  SEED_DEALER_AXES,
  SEED_DECISION_RECORDS,
  SEED_DERIVATIVE_OVERLAYS,
  SEED_ERM_RISK_REGISTER,
  SEED_ESCALATION_MATRIX,
  SEED_FEE_GOVERNANCE,
  SEED_INSIDER_LIST,
  SEED_ISSUERS,
  SEED_JURISDICTION_RULES,
  SEED_MACRO_INDICATORS,
  SEED_MANDATES,
  SEED_MARKETING_REVIEWS,
  SEED_OPERATING_CADENCE,
  SEED_OPERATIONAL_INCIDENTS,
  SEED_ORDERS,
  SEED_PLATFORM_FEATURES,
  SEED_PORTFOLIOS,
  SEED_POSITIONS,
  SEED_PRIMARY_ISSUANCE,
  SEED_PRODUCT_SHELF,
  SEED_REGULATORY_OBLIGATIONS,
  SEED_REPORT_TRANSLATIONS,
  SEED_RESEARCH_NOTES,
  SEED_RESIDENCY_POLICY,
  SEED_RISK_APPETITE_REVIEWS,
  SEED_RISK_EXCEPTIONS,
  SEED_RISK_LIMITS,
  SEED_SECTOR_RESEARCH,
  SEED_SECURITIES,
  SEED_STRESS_SCENARIOS,
  SEED_SURVEILLANCE_CASES,
  SEED_TRADE_BREAKS,
  SEED_VENDORS,
  SEED_WATCHLIST,
  SEED_RESEARCH_DOCUMENTS,
  SEED_IAM_ABAC_POLICIES,
  SEED_PRIVILEGED_ACCESS_REQUESTS,
  SEED_REPORT_SCHEDULES,
  SEED_FIRM_POLICIES,
  SEED_CONTROL_TESTS,
  SEED_GOVERNANCE_NOTIFICATIONS,
  SEED_AI_FOUNDATION_ASSETS,
} from './domain/seedData';
import {
  calculateLiquidityStress,
  calculatePlatformKpis,
  calculatePortfolioMetrics,
  runMultiAccountOptimization,
  simulateWhatIfTrade,
} from './domain/analytics';
import { evaluateLimitBreachState } from './domain/compliance';
import { Sidebar, WorkspaceId } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ExecutiveErmView } from './components/views/ExecutiveErmView';
import { MandatesView } from './components/views/MandatesView';
import { ResearchView } from './components/views/ResearchView';
import { PortfolioConstructionView } from './components/views/PortfolioConstructionView';
import { TradingView } from './components/views/TradingView';
import { RiskLabView } from './components/views/RiskLabView';
import { GovernanceReportingView } from './components/views/GovernanceReportingView';
import { PlatformScaleView } from './components/views/PlatformScaleView';
import { CustomerLandingPage } from './components/customer/CustomerLandingPage';
import { CustomerPortalShell } from './components/customer/CustomerPortalShell';
import { CustomerPortalViews } from './components/customer/CustomerPortalViews';

function nowUtc(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

const WORKSPACE_LABELS: Record<WorkspaceId, string> = {
  overview: 'Enterprise Risk & Fiduciary Overview',
  mandates: 'Mandates & Client Governance',
  research: 'Fixed-Income Research & AI Briefs',
  portfolio: 'Portfolio Construction & What-If Simulator',
  trading: 'Trading, RFQ Execution & Post-Trade',
  risk: 'Market, Credit & Liquidity Risk Lab',
  governance: 'Enterprise Data, Compliance, AI Governance & Reporting',
  platform: 'Multi-Strategy Scale, AI Copilots, API Gateway & Feature Governance',
};

function getInitialSurfaceMode(): AppSurfaceMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('desk') === 'fiduciary') return 'fiduciary_desk';
    if (params.get('autostart') === '1' || params.get('portal') === 'client') return 'client_portal';
  }
  return 'landing';
}

export default function App() {
  const [surfaceMode, setSurfaceMode] = useState<AppSurfaceMode>(getInitialSurfaceMode);
  const [customerTab, setCustomerTab] = useState<CustomerWorkspaceId>('portfolio');
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('overview');
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.PortfolioManager);
  const [activePortfolioId, setActivePortfolioId] = useState<string>(SEED_PORTFOLIOS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [surfaceMode, customerTab, activeWorkspace]);

  const [mandateRequests, setMandateRequests] = useState<ClientMandateRequest[]>([
    {
      id: 'MREQ-2026-08',
      clientId: 'cli-01',
      mandateId: 'mnd-01',
      requestedBy: 'H. Lindqvist (Chief Investment Officer)',
      createdAt: '2026-11-28 10:15 UTC',
      summary: 'Evaluate raising ESG thermal coal exclusion threshold from 15% revenue to 10% for 2027 annual review.',
      proposedDurationMaxYears: 7.2,
      proposedMaxHighYieldPct: 3.0,
      status: 'Under Compliance Review',
    },
  ]);

  const [serviceInquiries, setServiceInquiries] = useState<ClientServiceInquiry[]>([
    {
      id: 'INQ-2026-42',
      clientId: 'cli-01',
      senderName: 'H. Lindqvist',
      senderEmail: 'h.lindqvist@nset-endowment.org',
      organization: 'Nordic Sovereign Endowment Trust',
      topic: 'Statement Question',
      message: 'Confirm Q4 interim attribution reconciliation date prior to December trustee briefing.',
      createdAt: '2026-12-01 11:20 UTC',
      status: 'Assigned to Client Service',
    },
  ]);

  // Governed platform state
  const [clients, setClients] = useState<ClientRecord[]>(SEED_CLIENTS);
  const [mandates, setMandates] = useState<Mandate[]>(SEED_MANDATES);
  const [issuers, setIssuers] = useState<Issuer[]>(SEED_ISSUERS);
  const [portfolios, setPortfolios] = useState(SEED_PORTFOLIOS);
  const [positions, setPositions] = useState<Position[]>(SEED_POSITIONS);
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [counterparties, setCounterparties] = useState<CounterpartyExposure[]>(SEED_COUNTERPARTIES);
  const [tradeBreaks, setTradeBreaks] = useState<TradeBreak[]>(SEED_TRADE_BREAKS);
  const [corporateActions, setCorporateActions] = useState<CorporateActionEvent[]>(SEED_CORPORATE_ACTIONS);
  const [decisionRecords, setDecisionRecords] = useState<InvestmentDecisionRecord[]>(SEED_DECISION_RECORDS);
  const [cashFlowInputs, setCashFlowInputs] = useState<CashFlowInputs>({ clientFlowUsdM: 0, marginCallUsdM: 0 });
  const [exceptions, setExceptions] = useState<RiskException[]>(SEED_RISK_EXCEPTIONS);
  const [riskAppetiteReviews, setRiskAppetiteReviews] = useState<RiskAppetiteReviewRecord[]>(SEED_RISK_APPETITE_REVIEWS);
  const [researchNotes, setResearchNotes] = useState<ResearchNote[]>(SEED_RESEARCH_NOTES);
  const [aiBriefs, setAiBriefs] = useState<AIBrief[]>(SEED_AI_BRIEFS);
  const [dataSources, setDataSources] = useState<DataSourceHealth[]>(SEED_DATA_SOURCES);
  const [dataIssues, setDataIssues] = useState<DataQualityIssue[]>(SEED_DATA_ISSUES);
  const [dataSnapshots, setDataSnapshots] = useState<DataSnapshotRecord[]>(SEED_DATA_SNAPSHOTS);
  const [residencyPolicy, setResidencyPolicy] = useState<DataResidencyPolicy>(SEED_RESIDENCY_POLICY);
  const [aiModels, setAiModels] = useState<GovernedAIModel[]>(SEED_AI_MODELS);
  const [reports, setReports] = useState<ClientReport[]>(SEED_CLIENT_REPORTS);
  const [auditEvents, setAuditEvents] = useState<GlobalAuditEvent[]>(SEED_AUDIT_EVENTS);

  // Additional PRD module states (Optimizer, Ops/Cyber/BCP, Compliance/Conduct, AI Prompt Log)
  const [optimizationRuns, setOptimizationRuns] = useState<OptimizationRunRecord[]>(() => [
    runMultiAccountOptimization(
      SEED_PORTFOLIOS,
      SEED_MANDATES,
      SEED_POSITIONS,
      SEED_SECURITIES,
      'Duration & LDI Matching'
    ),
  ]);
  const [cyberEvents, setCyberEvents] = useState<CyberSecurityEvent[]>(SEED_CYBER_EVENTS);
  const [bcpDrills, setBcpDrills] = useState<BcpDrillRecord[]>(SEED_BCP_DRILLS);
  const [opIncidents, setOpIncidents] = useState<OperationalIncident[]>(SEED_OPERATIONAL_INCIDENTS);
  const [surveillanceCases, setSurveillanceCases] = useState<ComplianceSurveillanceCase[]>(SEED_SURVEILLANCE_CASES);
  const [insiderList, setInsiderList] = useState<InsiderListEntry[]>(SEED_INSIDER_LIST);
  const [regObligations, setRegObligations] = useState<RegulatoryObligation[]>(SEED_REGULATORY_OBLIGATIONS);
  const [complaints, setComplaints] = useState<ClientComplaintRecord[]>(SEED_CLIENT_COMPLAINTS);
  const [aiPromptLogs, setAiPromptLogs] = useState<AIPromptAuditLog[]>(SEED_AI_PROMPT_LOGS);
  const [councilResolutions, setCouncilResolutions] = useState<ClientCouncilResolution[]>(
    SEED_CLIENT_COUNCIL_RESOLUTIONS
  );
  const [conflictsRegister] = useState<ConflictsRegisterEntry[]>(SEED_CONFLICTS_REGISTER);
  const [derivativeOverlays, setDerivativeOverlays] = useState<DerivativeOverlayPosition[]>(
    SEED_DERIVATIVE_OVERLAYS
  );
  const [operatingCadence, setOperatingCadence] = useState<OperatingCadenceTask[]>(SEED_OPERATING_CADENCE);
  const [marketingReviews, setMarketingReviews] = useState<MarketingReviewItem[]>(SEED_MARKETING_REVIEWS);
  const [conductReports, setConductReports] = useState<ConductWhistleblowingReport[]>(SEED_CONDUCT_REPORTS);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(SEED_WATCHLIST);
  const [riskRegister, setRiskRegister] = useState<ErmRiskRegisterItem[]>(SEED_ERM_RISK_REGISTER);
  const [copilotInteractions, setCopilotInteractions] = useState<AiCopilotInteraction[]>(SEED_AI_COPILOT_INTERACTIONS);
  const [jurisdictionRules, setJurisdictionRules] = useState<JurisdictionRuleMapping[]>(SEED_JURISDICTION_RULES);
  const [reportTranslations, setReportTranslations] = useState<ReportTranslationRecord[]>(SEED_REPORT_TRANSLATIONS);
  const [apiCatalog, setApiCatalog] = useState<ApiCatalogEndpoint[]>(SEED_API_CATALOG);
  const [apiIntegrations, setApiIntegrations] = useState<ApiIntegrationConnection[]>(SEED_API_INTEGRATIONS);
  const [platformFeatures, setPlatformFeatures] = useState<PlatformFeatureRecord[]>(SEED_PLATFORM_FEATURES);
  const [researchDocs, setResearchDocs] = useState<ResearchDocumentRecord[]>(SEED_RESEARCH_DOCUMENTS);
  const [iamPolicies, setIamPolicies] = useState<IamAbacPolicyEntry[]>(SEED_IAM_ABAC_POLICIES);
  const [pamRequests, setPamRequests] = useState<PrivilegedAccessRequest[]>(SEED_PRIVILEGED_ACCESS_REQUESTS);
  const [reportSchedules, setReportSchedules] = useState<ReportScheduleItem[]>(SEED_REPORT_SCHEDULES);
  const [firmPolicies, setFirmPolicies] = useState<FirmPolicyRecord[]>(SEED_FIRM_POLICIES);
  const [controlTests, setControlTests] = useState<ControlTestEvidenceRecord[]>(SEED_CONTROL_TESTS);
  const [notifications, setNotifications] = useState<GovernanceNotification[]>(SEED_GOVERNANCE_NOTIFICATIONS);
  const [aiFoundationAssets] = useState<AiFoundationAsset[]>(SEED_AI_FOUNDATION_ASSETS);

  const activePortfolio = portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0];
  const activeMandate = mandates.find((m) => m.id === activePortfolio.mandateId) ?? mandates[0];
  const activeClient = clients.find((c) => c.id === activeMandate.clientId) ?? clients[0];

  const activeMetrics = useMemo(
    () => calculatePortfolioMetrics(activePortfolio, positions, SEED_SECURITIES),
    [activePortfolio, positions]
  );

  const liveRiskLimits = useMemo(() => {
    const corpConcentrations = activeMetrics.issuerConcentrations.filter(
      (c) => c.issuerId !== 'iss-01' && c.issuerId !== 'iss-02' && c.issuerId !== 'iss-07'
    );
    const peakCorpPct = corpConcentrations.length > 0 ? Number(corpConcentrations[0].weightPct.toFixed(2)) : 0;
    const liq20 = calculateLiquidityStress(activePortfolio, positions, SEED_SECURITIES, 20);
    const unreviewedPublishedReports = reports.filter(
      (r) => r.complianceStatus === 'Distributed' && !r.approvedBy
    ).length;
    const aiGateCompliancePct = unreviewedPublishedReports === 0 ? 100 : 0;
    const mbsWeightPct = activeMetrics.sectorWeights['Agency MBS'] ?? 0;
    const mbsSleeveTarget = activeMandate.sleeves?.find((s) => s.sectorGroup === 'Securitized / MBS')?.targetWeightPct ?? 24;
    const mbsDriftPct = Number(Math.abs(mbsWeightPct - mbsSleeveTarget).toFixed(2));

    return SEED_RISK_LIMITS.map((lim) => {
      if (lim.id === 'LIM-MKT-01') return { ...lim, currentUtilization: activeMetrics.var99_10dPct };
      if (lim.id === 'LIM-MKT-02') {
        return {
          ...lim,
          warningThreshold: Math.round(activeMandate.rules.trackingErrorBudgetBps * 0.85),
          hardLimit: activeMandate.rules.trackingErrorBudgetBps,
          currentUtilization: activeMetrics.trackingErrorBps,
        };
      }
      if (lim.id === 'LIM-CRD-01') {
        return {
          ...lim,
          warningThreshold: Number((activeMandate.rules.maxHighYieldPct * 0.85).toFixed(2)),
          hardLimit: activeMandate.rules.maxHighYieldPct,
          currentUtilization: activeMetrics.highYieldPct,
        };
      }
      if (lim.id === 'LIM-CON-01') {
        return {
          ...lim,
          warningThreshold: Number((activeMandate.rules.maxSingleIssuerPct * 0.85).toFixed(2)),
          hardLimit: activeMandate.rules.maxSingleIssuerPct,
          currentUtilization: peakCorpPct,
        };
      }
      if (lim.id === 'LIM-LIQ-01') return { ...lim, currentUtilization: liq20.t5CoverageRatio };
      if (lim.id === 'LIM-AI-01') return { ...lim, currentUtilization: aiGateCompliancePct };
      if (lim.id === 'LIM-FND-01') return { ...lim, currentUtilization: activeMetrics.cashPct };
      if (lim.id === 'LIM-SLV-01') return { ...lim, currentUtilization: mbsDriftPct };
      return lim;
    });
  }, [activeMetrics, activePortfolio, activeMandate, positions, reports]);

  const platformKpis = useMemo(() => {
    const liq20 = calculateLiquidityStress(activePortfolio, positions, SEED_SECURITIES, 20);
    const repeatedBreachCount = liveRiskLimits.filter(
      (lim) => evaluateLimitBreachState(lim, exceptions) === 'Repeated Breach'
    ).length;
    return calculatePlatformKpis({
      metrics: activeMetrics,
      mandate: activeMandate,
      exceptions,
      repeatedBreachCount,
      stressScenariosCount: SEED_STRESS_SCENARIOS.length,
      t5LiquidityCoverageX: liq20.t5CoverageRatio,
      dataSources,
      orders,
      tradeBreaks,
      aiLogs: aiPromptLogs,
      clientReports: reports,
      complaints,
    });
  }, [
    activeMetrics,
    activeMandate,
    activePortfolio,
    positions,
    liveRiskLimits,
    exceptions,
    dataSources,
    orders,
    tradeBreaks,
    aiPromptLogs,
    reports,
    complaints,
  ]);

  const appendAudit = (
    module: GlobalAuditEvent['module'],
    action: string,
    entityRef: string,
    details: string
  ) => {
    setAuditEvents((prev) => [
      {
        id: `AUD-${Date.now().toString().slice(-5)}`,
        timestamp: nowUtc(),
        module,
        actorRole: activeRole,
        actorName: `${activeRole} User`,
        action,
        entityRef,
        details,
      },
      ...prev,
    ]);
  };

  // Mandate Creation & Versioning (CL-01 to CL-07)
  const handleCreateClientMandate = (payload: {
    clientName: string;
    clientType: ClientRecord['type'];
    jurisdiction: string;
    baseCurrency: ClientRecord['baseCurrency'];
    riskTolerance: ClientRecord['riskTolerance'];
    horizonYears: number;
    liquidityNeed: ClientRecord['liquidityNeed'];
    governanceOwner: string;
    feeScheduleBps: number;
    mandateName: string;
    fundCode: string;
    accountCode: string;
    reportingPreferences: string;
    initialCashUsdM: number;
  }) => {
    const cliId = `cli-0${clients.length + 1}`;
    const mndId = `mnd-0${mandates.length + 1}`;
    const portId = `port-0${portfolios.length + 1}`;
    const baseRules: MandateRules = { ...mandates[0].rules };

    const newClient: ClientRecord = {
      id: cliId,
      name: payload.clientName,
      type: payload.clientType,
      jurisdiction: payload.jurisdiction,
      baseCurrency: payload.baseCurrency,
      riskTolerance: payload.riskTolerance,
      horizonYears: payload.horizonYears,
      liquidityNeed: payload.liquidityNeed,
      governanceOwner: payload.governanceOwner,
      feeScheduleBps: payload.feeScheduleBps,
      conflictsDisclosure: 'No affiliated dealer soft-dollar arrangements; independent custody.',
      investorRightsSummary: 'Full pre-trade transparency, audit logs, and T+5 liquidity attestations.',
      reportingPreferences: payload.reportingPreferences,
    };

    const newMandate: Mandate = {
      id: mndId,
      clientId: cliId,
      name: payload.mandateName,
      fundCode: payload.fundCode,
      accountCode: payload.accountCode,
      currentVersion: 'v1.0',
      status: 'Active',
      rules: baseRules,
      history: [
        {
          version: 'v1.0',
          effectiveDate: new Date().toISOString().slice(0, 10),
          approvedBy: `${activeRole} User`,
          changeSummary: `Initial mandate onboarding for ${payload.clientName} (${payload.feeScheduleBps} bps fee).`,
          rules: baseRules,
        },
      ],
    };

    const newPortfolio = {
      id: portId,
      mandateId: mndId,
      name: payload.mandateName,
      cashUsdM: payload.initialCashUsdM,
      benchmarkDuration: 6.0,
      benchmarkYieldPct: 4.55,
      benchmarkOasBps: 42,
    };

    setClients((prev) => [...prev, newClient]);
    setMandates((prev) => [...prev, newMandate]);
    setPortfolios((prev) => [...prev, newPortfolio]);
    setPositions((prev) => [
      ...prev,
      {
        portfolioId: portId,
        securityId: 'sec-02',
        parUsdM: Math.max(10, payload.initialCashUsdM * 0.5),
        bookCostClean: 99.6,
        accruedInterestUsdM: 0.1,
      },
    ]);
    appendAudit(
      'Mandate',
      `Onboarded Client & Mandate ${payload.fundCode}`,
      payload.clientName,
      `Created mandate ${payload.mandateName} v1.0 with $${payload.initialCashUsdM}M funded cash.`
    );
  };

  const handleSaveMandateVersion = (mandateId: string, nextRules: MandateRules, changeSummary: string) => {
    setMandates((prev) =>
      prev.map((m) => {
        if (m.id !== mandateId) return m;
        const parts = m.currentVersion.replace('v', '').split('.');
        const major = Number(parts[0]) || 1;
        const minor = (Number(parts[1]) || 0) + 1;
        const nextVersion = `v${major}.${minor}`;
        return {
          ...m,
          currentVersion: nextVersion,
          rules: nextRules,
          history: [
            {
              version: nextVersion,
              effectiveDate: new Date().toISOString().slice(0, 10),
              approvedBy: `${activeRole} User`,
              changeSummary,
              rules: nextRules,
            },
            ...m.history,
          ],
        };
      })
    );
    appendAudit('Mandate', 'Published New Mandate Version', mandateId, changeSummary);
  };

  const handleUpdateClientPreferences = (clientId: string, reportingPreferences: string) => {
    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? { ...c, reportingPreferences } : c))
    );
    appendAudit('Mandate', 'Updated Client Reporting Preferences', clientId, reportingPreferences);
  };

  const handleUpdateMandateSleeves = (mandateId: string, sleeves: SubPortfolioSleeve[]) => {
    setMandates((prev) =>
      prev.map((m) => (m.id === mandateId ? { ...m, sleeves } : m))
    );
    appendAudit(
      'Mandate',
      'Updated Sub-Portfolio Sleeve Targets',
      mandateId,
      sleeves.map((s) => `${s.name}: ${s.targetWeightPct}%`).join(' | ')
    );
  };

  // Risk Exception Raising, Approval & Remediation (ER-04 / ER-05)
  const handleRaiseException = (exc: {
    limitId: string;
    limitName: string;
    severity: 'Warning' | 'Hard Breach';
    rationale: string;
    dueDate: string;
  }) => {
    const excId = `EXC-2026-${Math.floor(20 + Math.random() * 79)}`;
    const nextExc: RiskException = {
      id: excId,
      limitId: exc.limitId,
      limitName: exc.limitName,
      severity: exc.severity,
      owner: 'A. Kapoor (Portfolio Manager)',
      raisedBy: activeRole,
      raisedAt: nowUtc(),
      dueDate: exc.dueDate,
      status: 'Open',
      rationale: exc.rationale,
    };
    setExceptions((prev) => [nextExc, ...prev]);
    appendAudit('Risk & ERM', `Raised Risk Exception ${excId}`, exc.limitName, exc.rationale);
  };

  const handleApproveException = (
    exceptionId: string,
    rationale: string,
    controls: string,
    expiryDate: string
  ) => {
    setExceptions((prev) =>
      prev.map((ex) =>
        ex.id === exceptionId
          ? {
              ...ex,
              status: 'Approved Exception',
              approver: `${activeRole} User`,
              rationale,
              compensatingControls: controls,
              expiryDate,
            }
          : ex
      )
    );
    appendAudit('Risk & ERM', `Approved Exception ${exceptionId}`, exceptionId, `${rationale} (Controls: ${controls})`);
  };

  const handleRemediateException = (exceptionId: string) => {
    setExceptions((prev) =>
      prev.map((ex) => (ex.id === exceptionId ? { ...ex, status: 'Remediated' } : ex))
    );
    appendAudit('Risk & ERM', `Remediated Exception ${exceptionId}`, exceptionId, 'Marked remediated within SLA.');
  };

  const handleRecordRiskAppetiteReview = (outcome: RiskAppetiteReviewRecord['outcome'], notes: string) => {
    const rec: RiskAppetiteReviewRecord = {
      id: `RAR-${Date.now().toString().slice(-4)}`,
      reviewCycle: 'Q4 2026 Periodic Risk Appetite Review',
      reviewedAt: nowUtc(),
      attestedBy: `${activeRole} User`,
      outcome,
      notes,
    };
    setRiskAppetiteReviews((prev) => [rec, ...prev]);
    appendAudit('Risk & ERM', `Recorded Periodic Risk Appetite Review (${outcome})`, rec.id, notes);
  };

  // Research & AI Brief Human Gate
  const handleAddResearchNote = (note: Omit<ResearchNote, 'id' | 'createdAt'>) => {
    const newNote: ResearchNote = {
      ...note,
      id: `rn-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setResearchNotes((prev) => [newNote, ...prev]);
    appendAudit('Research & AI', 'Published Analyst Credit Note', note.issuerName, `${note.conviction} @ ${note.targetSpreadBps} bps`);
  };

  const handleAddAIBrief = (brief: AIBrief) => {
    setAiBriefs((prev) => [brief, ...prev]);
    setAiPromptLogs((prev) => [
      {
        id: `PLOG-${Date.now().toString().slice(-4)}`,
        timestamp: nowUtc(),
        useCase: 'Credit Filing & Covenant Summarizer (MOD-AI-01)',
        modelVersion: brief.modelVersion,
        retrievedContext: `${brief.issuerName} filings (redacted PII)`,
        piiRedacted: true,
        humanReviewer: 'Pending Credit Analyst Sign-Off',
        decision: 'Pending Review',
      },
      ...prev,
    ]);
    appendAudit(
      'Research & AI',
      `Generated AI Brief ${brief.id} (Pending Review)`,
      brief.issuerName,
      `Model ${brief.modelVersion}; gated pending analyst approval.`
    );
  };

  const handleReviewAIBrief = (
    briefId: string,
    decision: 'Approved for IC' | 'Rejected',
    editedSummary: string,
    reviewNotes: string
  ) => {
    const ts = nowUtc();
    let issuerName = briefId;
    let wasEdited = false;
    setAiBriefs((prev) =>
      prev.map((b) => {
        if (b.id !== briefId) return b;
        issuerName = b.issuerName;
        wasEdited = b.originalSummary !== editedSummary;
        return {
          ...b,
          editedSummary,
          reviewStatus: decision,
          reviewer: `${activeRole} User`,
          reviewedAt: ts,
          reviewNotes,
        };
      })
    );
    setAiPromptLogs((prev) => [
      {
        id: `PLOG-${Date.now().toString().slice(-4)}`,
        timestamp: ts,
        useCase: `Credit Brief Gate · ${issuerName}`,
        modelVersion: 'gemini-4-hydrogen (Prompt v2.3)',
        retrievedContext: `${issuerName} 10-Q / Covenants`,
        piiRedacted: true,
        humanReviewer: `${activeRole} User`,
        decision: decision === 'Rejected' ? 'Rejected' : wasEdited ? 'Edited & Approved' : 'Approved',
      },
      ...prev,
    ]);
    appendAudit('Research & AI', `AI Brief ${decision}`, issuerName, reviewNotes);
  };

  const handleLogCreditEvent = (
    issuerId: string,
    payload: {
      rating: Issuer['rating'];
      outlook: Issuer['outlook'];
      eventText: string;
      pd1YrPct: number;
    }
  ) => {
    let issName = issuerId;
    setIssuers((prev) =>
      prev.map((iss) => {
        if (iss.id !== issuerId) return iss;
        issName = iss.name;
        return {
          ...iss,
          rating: payload.rating,
          outlook: payload.outlook,
          pd1YrPct: payload.pd1YrPct,
          recentCreditEvents: [`[${new Date().toISOString().slice(0, 10)}] ${payload.eventText}`, ...iss.recentCreditEvents],
        };
      })
    );
    appendAudit(
      'Research & AI',
      `Logged Credit Event (${payload.rating} / ${payload.outlook})`,
      issName,
      payload.eventText
    );
  };

  const handleLogDisclosureCompare = (issuerAName: string, issuerBName: string, summary: string) => {
    const ts = nowUtc();
    setAiPromptLogs((prev) => [
      {
        id: `PLOG-${Date.now().toString().slice(-4)}`,
        timestamp: ts,
        useCase: `Issuer Disclosure Comparison (${issuerAName} vs ${issuerBName})`,
        modelVersion: 'gemini-4-hydrogen (Compare v1.2)',
        retrievedContext: `${issuerAName} & ${issuerBName} Covenants / 10-Q Excerpts`,
        piiRedacted: true,
        humanReviewer: `${activeRole} User`,
        decision: 'Approved',
      },
      ...prev,
    ]);
    appendAudit(
      'Research & AI',
      `Ran AI Disclosure Compare: ${issuerAName} vs ${issuerBName}`,
      `${issuerAName} / ${issuerBName}`,
      summary.slice(0, 180)
    );
  };

  // Multi-Account Optimization (PC-02 / PC-06 / PC-07)
  const handleRunOptimization = (objective: OptimizationRunRecord['objective']) => {
    const run = runMultiAccountOptimization(
      portfolios,
      mandates,
      positions,
      SEED_SECURITIES,
      objective
    );
    setOptimizationRuns((prev) => [run, ...prev]);
    appendAudit(
      'Portfolio',
      `Ran Multi-Account Optimizer (${objective})`,
      run.id,
      `Generated ${run.proposals.length} mandate-checked trade proposals.`
    );
  };

  // Promote What-If Trade or Optimizer Proposal to OMS
  const handlePromoteOrder = (
    intent: TradeIntent,
    _sim: WhatIfSimulationResult,
    exceptionOverride?: { approver: string; rationale: string }
  ) => {
    const sec = SEED_SECURITIES.find((s) => s.id === intent.securityId);
    if (!sec) return;
    const orderId = `ORD-2026-${Math.floor(4420 + Math.random() * 500)}`;
    const ts = nowUtc();
    const targetMandate =
      mandates.find((m) => m.id === portfolios.find((p) => p.id === intent.portfolioId)?.mandateId) ?? activeMandate;

    const newOrder: Order = {
      id: orderId,
      portfolioId: intent.portfolioId,
      securityId: intent.securityId,
      securityDesc: sec.description,
      side: intent.side,
      parUsdM: intent.parUsdM,
      limitPrice: sec.cleanPrice,
      status: 'Approved for Routing',
      complianceStatus: exceptionOverride ? 'EXCEPTION_APPROVED' : 'PASS',
      exceptionApprover: exceptionOverride?.approver,
      exceptionRationale: exceptionOverride?.rationale,
      rationale: intent.rationale,
      createdAt: ts,
      executionChannel: 'Electronic RFQ',
      allocationSplit: `100% ${targetMandate.fundCode}`,
      rfqQuotes: [
        {
          dealer: 'JPMorgan',
          bidPrice: Number((sec.cleanPrice - 0.08).toFixed(2)),
          askPrice: Number((sec.cleanPrice + 0.04).toFixed(2)),
          spreadBps: sec.oasBps,
          sizeUsdM: Math.max(intent.parUsdM, 10),
          timestamp: ts,
        },
        {
          dealer: 'Goldman Sachs',
          bidPrice: Number((sec.cleanPrice - 0.06).toFixed(2)),
          askPrice: Number((sec.cleanPrice + 0.06).toFixed(2)),
          spreadBps: sec.oasBps + 1,
          sizeUsdM: Math.max(intent.parUsdM, 8),
          timestamp: ts,
        },
        {
          dealer: 'Bank of America',
          bidPrice: Number((sec.cleanPrice - 0.09).toFixed(2)),
          askPrice: Number((sec.cleanPrice + 0.03).toFixed(2)),
          spreadBps: sec.oasBps,
          sizeUsdM: Math.max(intent.parUsdM, 12),
          timestamp: ts,
        },
      ],
      auditTrail: [
        {
          timestamp: ts,
          actorRole: activeRole,
          actorName: `${activeRole} User`,
          action: 'Order Promoted from What-If / Optimizer',
          details: exceptionOverride
            ? `Exception override by ${exceptionOverride.approver}: ${exceptionOverride.rationale}`
            : `Passed Mandate ${targetMandate.currentVersion} pre-trade compliance. Rationale: ${intent.rationale}`,
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev]);
    const targetPortfolio = portfolios.find((p) => p.id === intent.portfolioId) ?? activePortfolio;
    const decRecord: InvestmentDecisionRecord = {
      id: `DEC-${Date.now().toString().slice(-4)}`,
      timestamp: ts,
      portfolioId: intent.portfolioId,
      portfolioName: targetPortfolio.name,
      mandateVersion: targetMandate.currentVersion,
      dataSnapshotId: dataSnapshots[0]?.snapshotId ?? 'SNAP-20261202-1430Z',
      rationale: intent.rationale,
      constraintsChecked: _sim.complianceCheck.violations.length
        ? `${_sim.complianceCheck.violations.map((v) => v.ruleId).join(', ')} (Override Attested)`
        : `All ${targetMandate.currentVersion} mandate & concentration rules passed`,
      alternativesConsidered: `Compared OAS/KRD fit across ${sec.sector} peers prior to routing`,
      humanApprover: exceptionOverride ? `${exceptionOverride.approver} (Override)` : `${activeRole} User`,
      finalAllocation: `${intent.side} $${intent.parUsdM}M par ${sec.description} -> ${orderId}`,
      status: exceptionOverride ? 'Approved Override' : 'Executed / Routed',
    };
    setDecisionRecords((prev) => [decRecord, ...prev]);
    appendAudit('Portfolio', `Promoted Order ${orderId}`, `${intent.side} $${intent.parUsdM}M ${sec.description}`, intent.rationale);
  };

  const handlePromoteProposal = (proposal: OptimizationProposal) => {
    const port = portfolios.find((p) => p.id === proposal.portfolioId) ?? activePortfolio;
    const mnd = mandates.find((m) => m.id === port.mandateId) ?? activeMandate;
    const intent: TradeIntent = {
      portfolioId: port.id,
      securityId: proposal.securityId,
      side: proposal.side,
      parUsdM: proposal.parUsdM,
      rationale: proposal.rationale,
    };
    const sim = simulateWhatIfTrade(port, positions, SEED_SECURITIES, mnd, intent);
    handlePromoteOrder(intent, sim);
  };

  // Voice / Electronic Ticket Capture (TR-03) & Order Amendment (TR-01 / TR-08)
  const handleCreateVoiceTicket = (ticket: {
    portfolioId: string;
    securityId: string;
    side: 'BUY' | 'SELL';
    parUsdM: number;
    limitPrice: number;
    executionChannel: 'Voice Ticket' | 'Electronic RFQ' | 'Multi-Dealer Algo';
    allocationSplit: string;
    rationale: string;
  }): { ok: boolean; error?: string } => {
    const sec = SEED_SECURITIES.find((s) => s.id === ticket.securityId);
    const port = portfolios.find((p) => p.id === ticket.portfolioId);
    const mnd = port ? mandates.find((m) => m.id === port.mandateId) : undefined;
    if (!sec || !port || !mnd) return { ok: false, error: 'Account or security not found.' };

    const sim = simulateWhatIfTrade(port, positions, SEED_SECURITIES, mnd, {
      portfolioId: port.id,
      securityId: sec.id,
      side: ticket.side,
      parUsdM: ticket.parUsdM,
      rationale: ticket.rationale,
    });
    if (sim.complianceCheck.status === 'HARD_BREACH') {
      const first = sim.complianceCheck.violations[0];
      appendAudit(
        'Trading',
        'Pre-Trade Blocked Voice/Electronic Ticket',
        sec.description,
        first?.message ?? 'Breached mandate hard rule.'
      );
      return { ok: false, error: `Pre-trade compliance block (${first?.ruleId}): ${first?.message}` };
    }

    const orderId = `ORD-2026-${Math.floor(4500 + Math.random() * 499)}`;
    const ts = nowUtc();

    const newOrder: Order = {
      id: orderId,
      portfolioId: ticket.portfolioId,
      securityId: ticket.securityId,
      securityDesc: sec.description,
      side: ticket.side,
      parUsdM: ticket.parUsdM,
      limitPrice: ticket.limitPrice,
      status: 'Approved for Routing',
      complianceStatus: sim.complianceCheck.status === 'WARNING' ? 'WARNING' : 'PASS',
      rationale: ticket.rationale,
      createdAt: ts,
      executionChannel: ticket.executionChannel,
      allocationSplit: ticket.allocationSplit,
      rfqQuotes: [
        {
          dealer: 'Bank of America',
          bidPrice: Number((ticket.limitPrice - 0.04).toFixed(2)),
          askPrice: Number(ticket.limitPrice.toFixed(2)),
          spreadBps: sec.oasBps,
          sizeUsdM: Math.max(ticket.parUsdM, 10),
          timestamp: ts,
        },
        {
          dealer: 'JPMorgan',
          bidPrice: Number((ticket.limitPrice - 0.06).toFixed(2)),
          askPrice: Number((ticket.limitPrice + 0.02).toFixed(2)),
          spreadBps: sec.oasBps + 1,
          sizeUsdM: Math.max(ticket.parUsdM, 8),
          timestamp: ts,
        },
      ],
      auditTrail: [
        {
          timestamp: ts,
          actorRole: activeRole,
          actorName: `${activeRole} User`,
          action: `Captured ${ticket.executionChannel}`,
          details: `${ticket.side} $${ticket.parUsdM}M @ ${ticket.limitPrice.toFixed(2)} (${ticket.allocationSplit}) · Pre-trade ${sim.complianceCheck.status}. ${ticket.rationale}`,
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev]);
    appendAudit('Trading', `Captured ${ticket.executionChannel} ${orderId}`, sec.description, ticket.rationale);
    return { ok: true };
  };

  const handleAmendOrder = (
    orderId: string,
    nextParUsdM: number,
    nextLimitPrice: number,
    allocationSplit: string,
    amendReason: string
  ) => {
    const ts = nowUtc();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              parUsdM: nextParUsdM,
              limitPrice: nextLimitPrice,
              allocationSplit,
              auditTrail: [
                ...o.auditTrail,
                {
                  timestamp: ts,
                  actorRole: activeRole,
                  actorName: `${activeRole} User`,
                  action: 'Order Amended',
                  details: `Amended Par to $${nextParUsdM}M, Limit to ${nextLimitPrice.toFixed(2)}, Allocation [${allocationSplit}]. Reason: ${amendReason}`,
                },
              ],
            }
          : o
      )
    );
    appendAudit('Trading', `Amended Order ${orderId}`, orderId, `Par $${nextParUsdM}M @ ${nextLimitPrice.toFixed(2)}: ${amendReason}`);
  };

  // Trader RFQ Route & Fill (also updates Positions & Cash!)
  const handleRouteAndFillOrder = (orderId: string, dealer: string, fillPrice: number, shortfallBps: number) => {
    const ts = nowUtc();
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    setOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId
          ? {
              ...ord,
              status: 'Filled',
              dealer,
              executedPrice: fillPrice,
              implementationShortfallBps: shortfallBps,
              auditTrail: [
                ...ord.auditTrail,
                {
                  timestamp: ts,
                  actorRole: activeRole,
                  actorName: `${activeRole} User`,
                  action: 'RFQ Routed & Filled',
                  details: `Executed ${ord.side} $${ord.parUsdM}M via ${dealer} @ ${fillPrice.toFixed(2)} (IS ${shortfallBps} bps).`,
                },
              ],
            }
          : ord
      )
    );

    const tradeMv = (targetOrder.parUsdM * fillPrice) / 100;
    setPortfolios((prev) =>
      prev.map((p) =>
        p.id === targetOrder.portfolioId
          ? {
              ...p,
              cashUsdM: Number(
                (targetOrder.side === 'BUY' ? p.cashUsdM - tradeMv : p.cashUsdM + tradeMv).toFixed(2)
              ),
            }
          : p
      )
    );

    setPositions((prev) => {
      const idx = prev.findIndex(
        (pos) => pos.portfolioId === targetOrder.portfolioId && pos.securityId === targetOrder.securityId
      );
      if (idx >= 0) {
        return prev.map((pos, i) =>
          i === idx
            ? {
                ...pos,
                parUsdM:
                  targetOrder.side === 'BUY'
                    ? pos.parUsdM + targetOrder.parUsdM
                    : Math.max(0, pos.parUsdM - targetOrder.parUsdM),
              }
            : pos
        );
      }
      if (targetOrder.side === 'BUY') {
        return [
          ...prev,
          {
            portfolioId: targetOrder.portfolioId,
            securityId: targetOrder.securityId,
            parUsdM: targetOrder.parUsdM,
            bookCostClean: fillPrice,
            accruedInterestUsdM: 0.05,
          },
        ];
      }
      return prev;
    });

    setCounterparties((prev) =>
      prev.map((cp) =>
        cp.dealerName === dealer
          ? { ...cp, currentExposureUsdM: Number((cp.currentExposureUsdM + tradeMv).toFixed(1)) }
          : cp
      )
    );

    appendAudit('Trading', `Filled Order ${orderId}`, `${targetOrder.securityDesc} @ ${fillPrice.toFixed(2)}`, `Dealer: ${dealer}, IS: ${shortfallBps} bps`);
  };

  const handleSettleOrder = (orderId: string) => {
    const ts = nowUtc();
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Settled',
              auditTrail: [
                ...o.auditTrail,
                {
                  timestamp: ts,
                  actorRole: activeRole,
                  actorName: `${activeRole} User`,
                  action: 'Confirmed T+2 Custodian Settlement',
                  details: `Matched SSI and State Street cash/position confirmation for $${o.parUsdM}M par.`,
                },
              ],
            }
          : o
      )
    );
    appendAudit('Operations', `Settled Order ${orderId} (T+2)`, targetOrder.securityDesc, `Confirmed custodian settlement via ${targetOrder.dealer ?? 'Dealer SSI'}.`);
  };

  const handleCancelOrder = (orderId: string) => {
    const ts = nowUtc();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Cancelled',
              auditTrail: [
                ...o.auditTrail,
                {
                  timestamp: ts,
                  actorRole: activeRole,
                  actorName: `${activeRole} User`,
                  action: 'Order Cancelled',
                  details: 'Cancelled on trading desk prior to fill.',
                },
              ],
            }
          : o
      )
    );
    appendAudit('Trading', `Cancelled Order ${orderId}`, orderId, 'Order cancelled prior to execution.');
  };

  const handleResolveBreak = (breakId: string, evidence: string) => {
    setTradeBreaks((prev) =>
      prev.map((b) => (b.id === breakId ? { ...b, status: 'Resolved', closureEvidence: evidence } : b))
    );
    appendAudit('Trading', `Resolved Trade Break ${breakId}`, breakId, evidence);
  };

  const handleProcessCorporateAction = (actionId: string) => {
    const target = corporateActions.find((a) => a.id === actionId);
    if (!target || target.status === 'Verified & Posted') return;
    setCorporateActions((prev) =>
      prev.map((a) =>
        a.id === actionId
          ? { ...a, status: 'Verified & Posted', verifiedBy: `${activeRole} User` }
          : a
      )
    );
    setPortfolios((prev) =>
      prev.map((p) =>
        p.id === target.portfolioId
          ? { ...p, cashUsdM: Number((p.cashUsdM + target.cashImpactUsdM).toFixed(2)) }
          : p
      )
    );
    appendAudit(
      'Operations',
      `Posted Corporate Action ${actionId} (+$${target.cashImpactUsdM}M Cash)`,
      target.securityDesc,
      `${target.actionType} verified and credited to custody cash.`
    );
  };

  // Operational, Cyber & BCP Resilience (OR-02 to OR-05)
  const handleRemediateCyberEvent = (eventId: string, note: string) => {
    setCyberEvents((prev) =>
      prev.map((c) => (c.id === eventId ? { ...c, status: 'Remediated', remediationNote: note } : c))
    );
    appendAudit('Operations', `Remediated Cyber Event ${eventId}`, eventId, note);
  };

  const handleAddCyberEvent = (evt: {
    title: string;
    category: CyberSecurityEvent['category'];
    severity: CyberSecurityEvent['severity'];
  }) => {
    const id = `CYB-2026-${Math.floor(20 + Math.random() * 79)}`;
    setCyberEvents((prev) => [
      {
        id,
        title: evt.title,
        category: evt.category,
        severity: evt.severity,
        owner: `${activeRole} User`,
        detectedAt: nowUtc(),
        status: 'Open',
      },
      ...prev,
    ]);
    appendAudit('Operations', `Logged Cyber / DLP Event ${id}`, evt.title, `${evt.category} (${evt.severity})`);
  };

  const handleCloseOpIncident = (incidentId: string, evidence: string) => {
    setOpIncidents((prev) =>
      prev.map((o) => (o.id === incidentId ? { ...o, status: 'Closed', closureEvidence: evidence } : o))
    );
    appendAudit('Operations', `Closed Operational Incident ${incidentId}`, incidentId, evidence);
  };

  const handleAddOpIncident = (inc: {
    title: string;
    category: OperationalIncident['category'];
    severity: OperationalIncident['severity'];
    rootCause: string;
  }) => {
    const id = `OPS-2026-${Math.floor(40 + Math.random() * 59)}`;
    setOpIncidents((prev) => [
      {
        id,
        title: inc.title,
        category: inc.category,
        severity: inc.severity,
        owner: `${activeRole} User`,
        rootCause: inc.rootCause,
        status: 'Open',
      },
      ...prev,
    ]);
    appendAudit('Operations', `Logged Operational Incident ${id}`, inc.title, inc.rootCause);
  };

  const handleRunBcpDrill = (drillId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setBcpDrills((prev) =>
      prev.map((d) =>
        d.id === drillId
          ? {
              ...d,
              lastTestedAt: today,
              achievedRtoMinutes: Math.max(8, Math.round(d.rtoTargetMinutes * 0.6)),
              achievedRpoMinutes: Math.max(1, Math.round(d.rpoTargetMinutes * 0.4)),
              status: 'Passed',
            }
          : d
      )
    );
    appendAudit('Operations', `Executed BCP Failover Test ${drillId}`, drillId, `Failover passed within RTO/RPO SLA on ${today}.`);
  };

  // Compliance Surveillance & Complaints (CM-03 to CM-07)
  const handleResolveSurveillance = (caseId: string, status: 'Cleared' | 'Restricted', note: string) => {
    setSurveillanceCases((prev) =>
      prev.map((c) => (c.id === caseId ? { ...c, status, decisionNote: note } : c))
    );
    appendAudit('Compliance', `Surveillance Case ${status}: ${caseId}`, caseId, note);
  };

  const handleAddInsiderBarrier = (entry: Omit<InsiderListEntry, 'id' | 'wallCrossedAt' | 'status'>) => {
    const id = `INS-2026-${Math.floor(10 + Math.random() * 89)}`;
    const today = new Date().toISOString().slice(0, 10);
    setInsiderList((prev) => [
      {
        ...entry,
        id,
        wallCrossedAt: today,
        status: 'Active Barrier',
      },
      ...prev,
    ]);
    appendAudit('Compliance', `Activated Insider Wall-Crossing ${id}`, entry.issuerName, entry.dealContext);
  };

  const handleCleanseInsiderBarrier = (entryId: string) => {
    setInsiderList((prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, status: 'Cleansed' } : e))
    );
    appendAudit('Compliance', `Cleansed MNPI Barrier ${entryId}`, entryId, 'Marked Cleansed after public disclosure.');
  };

  const handleTestRegControl = (regId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setRegObligations((prev) =>
      prev.map((r) => (r.id === regId ? { ...r, lastTested: today, result: 'Effective' } : r))
    );
    appendAudit('Compliance', `Tested Regulatory Control ${regId}`, regId, `Control validated Effective on ${today}.`);
  };

  const handleAddComplaint = (c: {
    clientName: string;
    category: ClientComplaintRecord['category'];
    summary: string;
  }) => {
    const id = `CMP-2026-${Math.floor(10 + Math.random() * 89)}`;
    setComplaints((prev) => [
      {
        id,
        clientName: c.clientName,
        category: c.category,
        receivedAt: nowUtc(),
        slaDeadline: '2026-12-09',
        owner: 'Compliance Officer',
        summary: c.summary,
        status: 'Investigating',
      },
      ...prev,
    ]);
    appendAudit('Compliance', `Logged Client Complaint ${id}`, c.clientName, c.summary);
  };

  const handleResolveComplaint = (complaintId: string, resolution: string) => {
    setComplaints((prev) =>
      prev.map((c) => (c.id === complaintId ? { ...c, status: 'Resolved', resolutionSummary: resolution } : c))
    );
    appendAudit('Compliance', `Resolved Client Complaint ${complaintId}`, complaintId, resolution);
  };

  // Data Issues & Snapshot Restatement (DA-06 / DA-07) + AI Model Governance (AI-04 / AI-08)
  const handleRemediateDataIssue = (issueId: string, closureEvidence: string) => {
    setDataIssues((prev) =>
      prev.map((d) => (d.id === issueId ? { ...d, status: 'Remediated', closureEvidence } : d))
    );
    appendAudit('Data', `Remediated Data Issue ${issueId}`, issueId, closureEvidence);
  };

  const handleRunDataValidationSweep = () => {
    const snapId = `SNAP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${new Date().toISOString().slice(11, 16).replace(':', '')}Z`;
    setDataSources((prev) =>
      prev.map((ds) => ({
        ...ds,
        freshnessMinutes: Math.max(1, Math.min(ds.freshnessMinutes, 3)),
        completenessPct: Number(Math.min(100, ds.completenessPct + 0.05).toFixed(2)),
        snapshotId: snapId,
      }))
    );
    setDataSnapshots((prev) => [
      {
        snapshotId: snapId,
        capturedAt: nowUtc(),
        label: 'Ad-Hoc Data Quality & Golden-Source Validation Sweep',
        completenessPct: 100.0,
        reconciledPortfolios: portfolios.length,
        custodianSignOff: `Validated by ${activeRole}`,
        reconstructedNavUsdM: Number(totalAumUsdM.toFixed(2)),
        reconstructedDurationYrs: activeMetrics.effectiveDuration,
        restatementStatus: 'Canonical',
      },
      ...prev,
    ]);
    appendAudit('Data', `Executed Data Ingestion & DQ Sweep ${snapId}`, 'All 5 Data Domains', 'Verified freshness SLAs and golden-source completeness.');
  };

  const handleUpdateResidencyPolicy = (next: DataResidencyPolicy) => {
    setResidencyPolicy({
      ...next,
      lastReviewedAt: new Date().toISOString().slice(0, 10),
      reviewedBy: `${activeRole} User`,
    });
    appendAudit(
      'Data',
      `Updated Data Residency & Retention Policy`,
      next.primaryRegion,
      `Retention ${next.retentionYears}y, Strict PII Masking: ${next.strictAiPiiMasking}, Immutable Lock: ${next.immutableAuditLock}`
    );
  };

  const handleRestateDataSnapshot = (snapshotId: string, note: string) => {
    setDataSnapshots((prev) =>
      prev.map((snap) =>
        snap.snapshotId === snapshotId
          ? {
              ...snap,
              completenessPct: 100.0,
              restatementStatus: 'Restated',
              restatementNote: note,
              custodianSignOff: `Restated & Verified by ${activeRole}`,
            }
          : snap
      )
    );
    appendAudit('Data', `Restated Snapshot ${snapshotId}`, snapshotId, note);
  };

  const handleValidateAIModel = (modelId: string) => {
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? {
              ...m,
              validationStatus: 'Validated',
              deploymentStatus: 'Production',
              postImplReviewStatus: 'Completed',
              lastValidatedAt: new Date().toISOString().slice(0, 10),
              driftScore: 0.05,
            }
          : m
      )
    );
    appendAudit('AI Governance', `Validated & Promoted ${modelId}`, modelId, 'Independent validation approved production promotion.');
  };

  const handleRunAIValidation = (modelId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? {
              ...m,
              lastValidatedAt: today,
              driftScore: Number(Math.max(0.02, m.driftScore - 0.03).toFixed(2)),
              lastChangeNote: `Reproducibility & backtest validation passed (${today})`,
            }
          : m
      )
    );
    appendAudit('AI Governance', `Executed Validation & Reproducibility Check ${modelId}`, modelId, `Backtest accuracy & drift re-verified on ${today}.`);
  };

  const handleProposeAIModelChange = (modelId: string, nextVersion: string, changeNote: string) => {
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? {
              ...m,
              previousVersion: m.version,
              version: nextVersion,
              validationStatus: 'Pending Re-validation',
              deploymentStatus: 'Staging',
              postImplReviewStatus: 'Scheduled',
              lastChangeNote: changeNote,
            }
          : m
      )
    );
    appendAudit('AI Governance', `Proposed Model Version ${nextVersion} (${modelId})`, modelId, `${changeNote} — routed for mandatory revalidation.`);
  };

  const handleRollbackAIModel = (modelId: string) => {
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId && m.previousVersion
          ? {
              ...m,
              version: m.previousVersion,
              previousVersion: undefined,
              validationStatus: 'Validated',
              deploymentStatus: 'Production',
              postImplReviewStatus: 'Rolled Back',
              lastChangeNote: `Rolled back cleanly to prior validated version ${m.previousVersion}.`,
            }
          : m
      )
    );
    appendAudit('AI Governance', `Rolled Back AI Model ${modelId}`, modelId, 'Reverted production inference to prior validated release.');
  };

  const handleCompletePostImplReview = (modelId: string) => {
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? { ...m, postImplReviewStatus: 'Completed' }
          : m
      )
    );
    appendAudit('AI Governance', `Completed Post-Implementation Review ${modelId}`, modelId, 'Post-deployment monitoring review signed off.');
  };

  const handleRetireAIModel = (modelId: string) => {
    setAiModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? { ...m, validationStatus: 'Retired', deploymentStatus: 'Retired' }
          : m
      )
    );
    appendAudit('AI Governance', `Retired Model ${modelId}`, modelId, 'Access revoked and archived per MAS AI-09.');
  };

  const handleSubmitAIUseCase = (model: {
    name: string;
    phase: GovernedAIModel['phase'];
    riskMateriality: GovernedAIModel['riskMateriality'];
    oversightMode: GovernedAIModel['oversightMode'];
    dataSources: string;
  }) => {
    const id = `MOD-AI-0${aiModels.length + 1}`;
    const newMod: GovernedAIModel = {
      id,
      name: model.name,
      phase: model.phase,
      riskMateriality: model.riskMateriality,
      version: 'v0.1-staging',
      businessOwner: `${activeRole} User`,
      modelOwner: 'K. Tan (Lead AI Engineer)',
      riskOwner: 'S. Patel (Risk Manager)',
      independentValidator: 'J. Okafor (Model Validation)',
      validationStatus: 'Pending Re-validation',
      deploymentStatus: 'Staging',
      oversightMode: model.oversightMode,
      accuracyPct: 92.5,
      driftScore: 0.02,
      overrideRatePct: 0,
      lastValidatedAt: new Date().toISOString().slice(0, 10),
      dataSourcesUsed: model.dataSources.split(',').map((s) => s.trim()).filter(Boolean),
    };
    setAiModels((prev) => [newMod, ...prev]);
    appendAudit('AI Governance', `Registered AI Use Case ${id}`, model.name, `Submitted to Staging (${model.riskMateriality} materiality).`);
  };

  // Client Reporting
  const handleUpdateReportNarrative = (reportId: string, editedNarrative: string, originalNarrative?: string) => {
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              aiNarrativeEdited: editedNarrative,
              aiNarrativeOriginal: originalNarrative ?? r.aiNarrativeOriginal,
            }
          : r
      )
    );
    if (originalNarrative) {
      setAiPromptLogs((prev) => [
        {
          id: `PLOG-${Date.now().toString().slice(-4)}`,
          timestamp: nowUtc(),
          useCase: 'Client Report Narrative Drafter (MOD-AI-02)',
          modelVersion: 'gemini-4-hydrogen',
          retrievedContext: `Attribution metrics for ${reportId} (PII sanitized)`,
          piiRedacted: true,
          humanReviewer: 'Pending Compliance Officer Release',
          decision: 'Pending Review',
        },
        ...prev,
      ]);
    }
  };

  const handleApproveAndDistributeReport = (reportId: string) => {
    const ts = nowUtc();
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              complianceStatus: 'Distributed',
              approvedBy: `${activeRole} User`,
              distributedAt: ts,
            }
          : r
      )
    );
    setAiPromptLogs((prev) => [
      {
        id: `PLOG-${Date.now().toString().slice(-4)}`,
        timestamp: ts,
        useCase: `Client Commentary Release · ${reportId}`,
        modelVersion: 'gemini-4-hydrogen (MOD-AI-02)',
        retrievedContext: `Official Attribution Snapshot (${reportId})`,
        piiRedacted: true,
        humanReviewer: `${activeRole} User`,
        decision: 'Approved',
      },
      ...prev,
    ]);
    appendAudit('Reporting', `Approved & Distributed Report ${reportId}`, reportId, 'Compliance verified narrative & official books reconciliation.');
  };

  const handleGenerateCustomReport = (payload: {
    portfolioId: string;
    title: string;
    period: string;
    sectionsIncluded: string[];
  }) => {
    const port = portfolios.find((p) => p.id === payload.portfolioId) ?? activePortfolio;
    const mnd = mandates.find((m) => m.id === port.mandateId) ?? activeMandate;
    const cli = clients.find((c) => c.id === mnd.clientId) ?? activeClient;
    const portMetrics = calculatePortfolioMetrics(port, positions, SEED_SECURITIES);
    const id = `RPT-${Date.now().toString().slice(-5)}`;
    const activeBps = Math.round((portMetrics.yieldToMaturityPct - port.benchmarkYieldPct) * 100 + 28);
    const defaultNarrative = `Custom fiduciary pack for ${port.name} (${payload.period}) under Mandate ${mnd.currentVersion} and Snapshot ${dataSnapshots[0]?.snapshotId ?? 'SNAP-20261202-1430Z'}. Included sections: ${payload.sectionsIncluded.join(', ')}. Portfolio effective duration stands at ${portMetrics.effectiveDuration.toFixed(2)}y with ${portMetrics.yieldToMaturityPct.toFixed(2)}% YTM. Distribution remains gated pending Compliance sign-off.`;

    const newReport: ClientReport = {
      id,
      portfolioId: port.id,
      portfolioName: port.name,
      title: payload.title,
      period: payload.period,
      mandateVersion: mnd.currentVersion,
      dataSnapshotId: dataSnapshots[0]?.snapshotId ?? 'SNAP-20261202-1430Z',
      modelVersion: 'Attribution Engine v3.4 / Narrative v1.8',
      portfolioReturnPct: 2.24,
      benchmarkReturnPct: 1.92,
      activeReturnBps: activeBps,
      attributionBps: {
        ratesDuration: 10,
        yieldCurve: 6,
        creditSpread: 11,
        sectorAllocation: 7,
        securitySelection: 4,
        carryAndRoll: 5,
        transactionCosts: -11,
      },
      aiNarrativeOriginal: defaultNarrative,
      aiNarrativeEdited: defaultNarrative,
      complianceStatus: 'Draft - Pending Compliance',
      recipients: [cli.governanceOwner, `${cli.name} Committee`],
      sectionsIncluded: payload.sectionsIncluded,
    };

    setReports((prev) => [newReport, ...prev]);
    appendAudit('Reporting', `Created Custom Client Report Draft ${id}`, payload.title, `Sections: ${payload.sectionsIncluded.join(', ')}`);
  };

  const handleLogComplianceAnomalyBrief = (summary: string) => {
    const ts = nowUtc();
    setAiPromptLogs((prev) => [
      {
        id: `PLOG-${Date.now().toString().slice(-4)}`,
        timestamp: ts,
        useCase: 'Phase 2 Compliance & Ops Anomaly Triage',
        modelVersion: 'gemini-4-hydrogen (Anomaly Triage v1.0)',
        retrievedContext: 'Active Risk Exceptions, Surveillance Cases, Trade Breaks & DQ Issues (Redacted)',
        piiRedacted: true,
        humanReviewer: `${activeRole} User`,
        decision: 'Pending Review',
      },
      ...prev,
    ]);
    appendAudit('Compliance', 'Ran AI Phase 2 Anomaly Triage', 'Compliance & Ops Surveillance', summary.slice(0, 180));
  };

  const handleSubmitMandateRequest = (
    req: Omit<ClientMandateRequest, 'id' | 'createdAt' | 'status'>
  ) => {
    const nextId = `MREQ-2026-${Math.floor(10 + Math.random() * 89)}`;
    setMandateRequests((prev) => [
      {
        ...req,
        id: nextId,
        createdAt: nowUtc(),
        status: 'Submitted',
      },
      ...prev,
    ]);
    appendAudit('Client Portal', `Submitted Mandate Amendment Request ${nextId}`, req.mandateId, req.summary);
  };

  const handleSubmitServiceInquiry = (
    inq: Omit<ClientServiceInquiry, 'id' | 'createdAt' | 'status'>
  ): string => {
    const nextId = `INQ-2026-${Math.floor(50 + Math.random() * 49)}`;
    setServiceInquiries((prev) => [
      {
        ...inq,
        id: nextId,
        createdAt: nowUtc(),
        status: 'Received',
      },
      ...prev,
    ]);
    appendAudit('Client Portal', `Logged Client Inquiry ${nextId}`, inq.topic, `${inq.organization}: ${inq.message}`);
    return nextId;
  };

  const handleUpdateMandateRequestStatus = (
    requestId: string,
    status: ClientMandateRequest['status'],
    reviewNote?: string
  ) => {
    setMandateRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status, reviewNote: reviewNote ?? r.reviewNote } : r))
    );
    appendAudit('Mandate', `Updated Client Mandate Request ${requestId}`, requestId, `Status set to ${status}${reviewNote ? `: ${reviewNote}` : '.'}`);
  };

  const handleResolveServiceInquiry = (inquiryId: string, responseNote: string) => {
    setServiceInquiries((prev) =>
      prev.map((i) => (i.id === inquiryId ? { ...i, status: 'Resolved', responseNote } : i))
    );
    appendAudit('Reporting', `Resolved Client Inquiry ${inquiryId}`, inquiryId, responseNote);
  };

  // Blueprint feature handlers: Client Council, Derivative Overlays, Operating Cadence, Marketing & Conduct
  const handleVoteCouncilResolution = (resolutionId: string, vote: 'for' | 'against') => {
    setCouncilResolutions((prev) =>
      prev.map((res) =>
        res.id === resolutionId
          ? {
              ...res,
              votesFor: vote === 'for' ? res.votesFor + 1 : res.votesFor,
              votesAgainst: vote === 'against' ? res.votesAgainst + 1 : res.votesAgainst,
            }
          : res
      )
    );
    appendAudit(
      'Mandate',
      `Cast Client Council Vote (${vote.toUpperCase()})`,
      resolutionId,
      `Member investor vote recorded by ${activeRole}.`
    );
  };

  const handleAdoptCouncilResolution = (resolutionId: string) => {
    setCouncilResolutions((prev) =>
      prev.map((res) => (res.id === resolutionId ? { ...res, status: 'Adopted' } : res))
    );
    appendAudit(
      'Mandate',
      `Adopted Client Council Resolution ${resolutionId}`,
      resolutionId,
      'Entered into client-owned governance charter.'
    );
  };

  const handleCreateCouncilResolution = (payload: {
    title: string;
    category: ClientCouncilResolution['category'];
    targetScope: string;
    summary: string;
  }) => {
    const nextId = `CCR-2026-${String(councilResolutions.length + 4).padStart(2, '0')}`;
    setCouncilResolutions((prev) => [
      {
        id: nextId,
        title: payload.title,
        category: payload.category,
        proposedBy: `${activeClient.name} (${activeRole})`,
        targetScope: payload.targetScope,
        status: 'Open Vote',
        votesFor: 1,
        votesAgainst: 0,
        summary: payload.summary,
      },
      ...prev,
    ]);
    appendAudit('Mandate', `Proposed Client Council Resolution ${nextId}`, payload.title, payload.summary);
  };

  const handleToggleDerivativeOverlay = (overlayId: string) => {
    const target = derivativeOverlays.find((d) => d.id === overlayId);
    setDerivativeOverlays((prev) =>
      prev.map((d) => (d.id === overlayId ? { ...d, active: !d.active } : d))
    );
    if (target) {
      appendAudit(
        'Portfolio',
        `${target.active ? 'Deactivated' : 'Activated'} Hedge / Repo Overlay ${overlayId}`,
        target.instrument,
        `${target.direction} · ${target.notionalUsdM.toFixed(1)}M (${target.durationContributionYears >= 0 ? '+' : ''}${target.durationContributionYears.toFixed(2)}y dur)`
      );
    }
  };

  const handleExecuteOperatingCadenceTask = (taskId: string) => {
    const ts = nowUtc();
    setOperatingCadence((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, status: 'Completed', lastExecutedAt: ts } : task
      )
    );
    const target = operatingCadence.find((t) => t.id === taskId);
    appendAudit(
      'Risk & ERM',
      `Attested ${target?.frequency ?? ''} Operating Cadence Control (${taskId})`,
      taskId,
      target?.activities ?? 'Periodic ERM & Governance Cadence Attestation'
    );
  };

  const handleReviewMarketingItem = (
    itemId: string,
    status: 'Approved' | 'Revision Requested',
    note: string
  ) => {
    setMarketingReviews((prev) =>
      prev.map((m) =>
        m.id === itemId
          ? {
              ...m,
              complianceStatus: status,
              disclosureChecked: status === 'Approved' ? true : m.disclosureChecked,
              reviewerNote: note,
            }
          : m
      )
    );
    appendAudit('Compliance', `Marketing Review (${status}): ${itemId}`, itemId, note);
  };

  const handleSubmitConductReport = (payload: {
    category: ConductWhistleblowingReport['category'];
    summary: string;
    anonymous: boolean;
  }) => {
    const nextId = `WB-2026-${String(conductReports.length + 1).padStart(2, '0')}`;
    setConductReports((prev) => [
      {
        id: nextId,
        category: payload.category,
        summary: payload.summary,
        submittedAt: nowUtc(),
        confidentialityLevel: payload.anonymous ? 'Anonymous / Restricted Access' : 'Confidential Protected',
        investigator: 'E. Chen (Compliance Officer)',
        status: 'Open Investigation',
      },
      ...prev,
    ]);
    appendAudit(
      'Compliance',
      `Logged Conduct / Whistleblowing Case ${nextId}`,
      payload.category,
      payload.anonymous ? 'Anonymous confidential intake routed directly to Compliance.' : payload.summary
    );
  };

  const handleUpdateConductReport = (
    reportId: string,
    status: ConductWhistleblowingReport['status'],
    note: string
  ) => {
    setConductReports((prev) =>
      prev.map((c) => (c.id === reportId ? { ...c, status, resolutionNote: note } : c))
    );
    appendAudit('Compliance', `Conduct Investigation ${status}: ${reportId}`, reportId, note);
  };

  // Phase 2-5 & FT-01..FT-10 Blueprint Handlers
  const handleAddWatchlistEntry = (entry: {
    targetType: 'Issuer' | 'Security';
    targetId: string;
    targetName: string;
    rating: CreditRating;
    reason: string;
  }) => {
    const nextId = `WL-2026-${String(watchlist.length + 1).padStart(2, '0')}`;
    setWatchlist((prev) => [
      {
        id: nextId,
        targetType: entry.targetType,
        targetId: entry.targetId,
        targetName: entry.targetName,
        rating: entry.rating,
        reason: entry.reason,
        owner: `${activeRole} User`,
        version: 'v1.0',
        status: 'Pending Approval',
        updatedAt: nowUtc(),
      },
      ...prev,
    ]);
    appendAudit('Research & AI', `Submitted Watchlist Entry ${nextId}`, entry.targetName, entry.reason);
  };

  const handleApproveWatchlistEntry = (entryId: string) => {
    const target = watchlist.find((w) => w.id === entryId);
    setWatchlist((prev) =>
      prev.map((w) => {
        if (w.id !== entryId) return w;
        const minor = Number((w.version.split('.')[1] ?? '0')) + 1;
        return {
          ...w,
          status: 'Watchlist Active',
          version: `v1.${minor}`,
          updatedAt: nowUtc(),
        };
      })
    );
    appendAudit('Research & AI', `Approved Watchlist Target ${entryId}`, target?.targetName ?? entryId, 'Watchlist activated & version incremented.');
  };

  const handleRemoveWatchlistEntry = (entryId: string) => {
    const target = watchlist.find((w) => w.id === entryId);
    setWatchlist((prev) =>
      prev.map((w) => (w.id === entryId ? { ...w, status: 'Removed', updatedAt: nowUtc() } : w))
    );
    appendAudit('Research & AI', `Removed Watchlist Entry ${entryId}`, target?.targetName ?? entryId, 'Moved to Removed state.');
  };

  const handleAddRiskRegisterItem = (item: {
    riskTitle: string;
    category: ErmRiskRegisterItem['category'];
    likelihood: ErmRiskRegisterItem['likelihood'];
    impact: ErmRiskRegisterItem['impact'];
    treatmentPlan: string;
    linkedControl: string;
    nextReviewDate: string;
  }) => {
    const nextId = `RSK-ERM-${String(riskRegister.length + 1).padStart(2, '0')}`;
    const residualSeverity: ErmRiskRegisterItem['residualSeverity'] =
      item.likelihood === 'High' && item.impact === 'High'
        ? 'Critical'
        : item.likelihood === 'Low' && item.impact === 'Low'
          ? 'Nominal'
          : 'Elevated';
    setRiskRegister((prev) => [
      {
        id: nextId,
        riskTitle: item.riskTitle,
        category: item.category,
        owner: `${activeRole} User`,
        likelihood: item.likelihood,
        impact: item.impact,
        residualSeverity,
        treatmentPlan: item.treatmentPlan,
        linkedControl: item.linkedControl,
        nextReviewDate: item.nextReviewDate,
        status: 'Active',
      },
      ...prev,
    ]);
    appendAudit('Risk & ERM', `Added ERM Risk Register Item ${nextId}`, item.riskTitle, item.treatmentPlan);
  };

  const handleUpdateRiskRegisterStatus = (riskId: string, status: ErmRiskRegisterItem['status']) => {
    setRiskRegister((prev) =>
      prev.map((r) =>
        r.id === riskId
          ? {
              ...r,
              status,
              residualSeverity: status === 'Mitigated' ? 'Nominal' : status === 'Escalated' ? 'Critical' : r.residualSeverity,
            }
          : r
      )
    );
    appendAudit('Risk & ERM', `Updated ERM Risk ${riskId} -> ${status}`, riskId, `ERM status transitioned to ${status}.`);
  };

  const handleAddCopilotInteraction = (item: AiCopilotInteraction) => {
    setCopilotInteractions((prev) => [item, ...prev]);
    appendAudit('AI Governance', `Generated ${item.domain} Copilot Advisory (${item.id})`, item.modelVersion, item.question);
  };

  const handleReviewCopilotInteraction = (id: string, decision: 'Approved' | 'Rejected') => {
    const ts = nowUtc();
    setCopilotInteractions((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, reviewStatus: decision, reviewer: `${activeRole} User`, reviewedAt: ts } : c
      )
    );
    appendAudit('AI Governance', `${decision} AI Copilot Advisory ${id}`, id, `Human reviewer sign-off recorded by ${activeRole}.`);
  };

  const handleUpdateJurisdictionStatus = (id: string, status: JurisdictionRuleMapping['crossBorderStatus']) => {
    const today = new Date().toISOString().slice(0, 10);
    setJurisdictionRules((prev) =>
      prev.map((j) =>
        j.id === id
          ? { ...j, crossBorderStatus: status, approvedBy: `${activeRole} User`, lastReviewedAt: today }
          : j
      )
    );
    appendAudit('Compliance', `Updated Cross-Border Rule ${id} -> ${status}`, id, `Compliance status set to ${status}.`);
  };

  const handleAddReportTranslation = (payload: {
    reportId: string;
    language: ReportTranslationRecord['language'];
    translatedSummary: string;
  }) => {
    const nextId = `TRN-2026-${String(reportTranslations.length + 1).padStart(2, '0')}`;
    setReportTranslations((prev) => [
      {
        id: nextId,
        reportId: payload.reportId,
        language: payload.language,
        translatedSummary: payload.translatedSummary,
        translatorEngine: 'AI Draft + Compliance Bilingual Review',
        reviewStatus: 'Pending Review',
      },
      ...prev,
    ]);
    appendAudit('Reporting', `Drafted ${payload.language} Localization (${nextId})`, payload.reportId, 'Queued for Compliance review.');
  };

  const handleApproveTranslation = (id: string) => {
    const ts = nowUtc();
    setReportTranslations((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, reviewStatus: 'Approved', reviewedBy: `${activeRole} User`, approvedAt: ts } : t
      )
    );
    appendAudit('Reporting', `Approved Localized Report ${id}`, id, 'Bilingual client summary approved for portal release.');
  };

  const handleToggleApiFlag = (id: string) => {
    const target = apiCatalog.find((a) => a.id === id);
    setApiCatalog((prev) =>
      prev.map((a) => (a.id === id ? { ...a, featureFlagEnabled: !a.featureFlagEnabled } : a))
    );
    appendAudit(
      'Operations',
      `${target?.featureFlagEnabled ? 'Disabled' : 'Enabled'} API Gateway Endpoint ${id}`,
      target?.path ?? id,
      'Gateway feature flag toggled.'
    );
  };

  const handleSimulateApiRateTest = (id: string) => {
    const target = apiCatalog.find((a) => a.id === id);
    setApiCatalog((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              calls24h: a.calls24h + 250,
              blockedViolations24h: a.blockedViolations24h + 1,
              status: 'Rate-Limited',
            }
          : a
      )
    );
    appendAudit(
      'Operations',
      `Executed API Burst Rate-Limit Test on ${id}`,
      target?.path ?? id,
      'RPM cap verified; 1 synthetic burst throttled and logged.'
    );
  };

  const handleTriggerIntegrationSync = (id: string) => {
    const ts = nowUtc();
    const target = apiIntegrations.find((c) => c.id === id);
    setApiIntegrations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'Connected', lastSyncAt: ts } : c))
    );
    appendAudit('Operations', `Verified Partner Integration Sync ${id}`, target?.partnerName ?? id, `Synced at ${ts}`);
  };

  const handleToggleFeatureFlag = (id: string) => {
    const target = platformFeatures.find((f) => f.id === id);
    const nextEnabled = !(target?.featureFlagEnabled ?? true);
    setPlatformFeatures((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              featureFlagEnabled: nextEnabled,
              status: nextEnabled ? (f.releaseApprovedBy ? 'Released' : 'Staging / Testing') : 'Rolled Back',
            }
          : f
      )
    );
    appendAudit(
      'Operations',
      `${nextEnabled ? 'Enabled Feature Flag' : 'Rolled Back Feature Flag'} ${id}`,
      target?.name ?? id,
      nextEnabled ? 'FT-07 Flag enabled.' : 'FT-07 Safe instant rollback executed.'
    );
  };

  const handleMarkFeatureTestPassed = (id: string) => {
    setPlatformFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, testStatus: 'Passed', status: f.status === 'Backlog' ? 'Staging / Testing' : f.status } : f))
    );
    appendAudit('Operations', `Marked Feature QA Passed (${id})`, id, 'FT-04 acceptance criteria & automated tests verified.');
  };

  const handleApproveFeatureRelease = (id: string) => {
    const target = platformFeatures.find((f) => f.id === id);
    if (!target || target.testStatus !== 'Passed') return;
    setPlatformFeatures((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              status: 'Released',
              featureFlagEnabled: true,
              releaseApprovedBy: `${activeRole} User`,
            }
          : f
      )
    );
    appendAudit('Operations', `Approved Feature Release ${id}`, target.name, `FT-05 production release gate signed off (${target.version}).`);
  };

  const handleAttestFeatureQuarterlyReview = (id: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setPlatformFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, lastQuarterlyReview: today } : f))
    );
    appendAudit('Compliance', `Attested FT-09 Quarterly Feature Review (${id})`, id, `Reviewed at ${today}`);
  };

  const handleRegisterPlatformFeature = (payload: {
    phase: PlatformFeatureRecord['phase'];
    name: string;
    priority: PlatformFeatureRecord['priority'];
    acceptanceCriteria: string;
    linkedControlAndObligation: string;
    version: string;
  }) => {
    const nextId = `FEAT-${600 + platformFeatures.length + 1}`;
    setPlatformFeatures((prev) => [
      {
        id: nextId,
        phase: payload.phase,
        name: payload.name,
        owner: `${activeRole} User`,
        priority: payload.priority,
        status: 'Backlog',
        acceptanceCriteria: payload.acceptanceCriteria,
        linkedControlAndObligation: payload.linkedControlAndObligation,
        testStatus: 'Pending',
        version: payload.version,
        releaseNotes: 'Registered in FT-01 platform feature backlog awaiting QA validation.',
        featureFlagEnabled: false,
        usage24h: 0,
        p95LatencyMs: 0,
        errorRatePct: 0,
        lastQuarterlyReview: new Date().toISOString().slice(0, 10),
        evidenceRef: 'FT-01 Backlog Intake',
      },
      ...prev,
    ]);
    appendAudit('Operations', `Registered Platform Feature ${nextId}`, payload.name, payload.acceptanceCriteria);
  };

  // Phase 1 Foundation Handlers (Research Docs, IAM/PAM, Report Schedules, Policies, Controls, Notifications)
  const handleIngestResearchDoc = (doc: Omit<ResearchDocumentRecord, 'id' | 'ingestedAt' | 'status'>) => {
    const id = `DOC-RS-${String(researchDocs.length + 1).padStart(2, '0')}`;
    setResearchDocs((prev) => [
      { ...doc, id, ingestedAt: nowUtc(), status: 'Retained' },
      ...prev,
    ]);
    appendAudit('Data', `Ingested Research Document ${id}`, doc.title, `${doc.issuerName} · ${doc.classification}`);
  };

  const handleUpdateDocRetentionStatus = (docId: string, status: ResearchDocumentRecord['status']) => {
    setResearchDocs((prev) => prev.map((d) => (d.id === docId ? { ...d, status } : d)));
    appendAudit('Data', `Updated Document Retention (${status})`, docId, `Document transitioned to ${status}.`);
  };

  const handleTriggerScheduledDelivery = (scheduleId: string) => {
    const ts = nowUtc();
    const target = reportSchedules.find((s) => s.id === scheduleId);
    setReportSchedules((prev) =>
      prev.map((s) => (s.id === scheduleId ? { ...s, lastDeliveredAt: ts, status: 'Delivered' } : s))
    );
    appendAudit('Reporting', `Executed Scheduled Delivery ${scheduleId}`, target?.reportName ?? scheduleId, `Distributed to ${target?.recipients ?? 'Recipients'} at ${ts}.`);
  };

  const handleCertifyAccessReview = (policyId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setIamPolicies((prev) =>
      prev.map((p) => (p.id === policyId ? { ...p, lastQuarterlyAccessReview: today, reviewStatus: 'Certified' } : p))
    );
    appendAudit('Compliance', `Certified Quarterly Access Review ${policyId}`, policyId, `Role & ABAC scope attested on ${today}.`);
  };

  const handleCreatePamRequest = (payload: {
    accessType: PrivilegedAccessRequest['accessType'];
    targetSystem: string;
    incidentRef?: string;
    timeWindowMinutes: number;
    justification: string;
  }) => {
    const id = `PAM-2026-${String(pamRequests.length + 10).padStart(2, '0')}`;
    setPamRequests((prev) => [
      {
        id,
        requester: `${activeRole} User`,
        role: activeRole,
        accessType: payload.accessType,
        targetSystem: payload.targetSystem,
        incidentRef: payload.incidentRef,
        timeWindowMinutes: payload.timeWindowMinutes,
        justification: payload.justification,
        status: 'Pending Approval',
        sessionRecorded: true,
        credentialRotatedAt: nowUtc(),
      },
      ...prev,
    ]);
    appendAudit('Compliance', `Submitted ${payload.accessType} Request ${id}`, payload.targetSystem, payload.justification);
  };

  const handleApprovePamRequest = (requestId: string) => {
    const exp = new Date(Date.now() + 45 * 60000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    setPamRequests((prev) =>
      prev.map((r) =>
        r.id === requestId ? { ...r, status: 'Active Window', approvedBy: `${activeRole} User`, expiresAt: exp } : r
      )
    );
    appendAudit('Compliance', `Approved Privileged Access Window ${requestId}`, requestId, `Time-bound window granted until ${exp} with immutable recording.`);
  };

  const handleRevokePamRequest = (requestId: string) => {
    setPamRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'Expired / Revoked', expiresAt: nowUtc() } : r))
    );
    appendAudit('Compliance', `Revoked Privileged Access ${requestId}`, requestId, 'Privileged token terminated.');
  };

  const handleRotatePamCredentials = (requestId: string) => {
    const ts = nowUtc();
    setPamRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, credentialRotatedAt: ts } : r))
    );
    appendAudit('Operations', `Rotated Privileged Vault Credentials (${requestId})`, requestId, `Secret rotated cleanly at ${ts}.`);
  };

  const handleApproveFirmPolicy = (policyId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    setFirmPolicies((prev) =>
      prev.map((p) => (p.id === policyId ? { ...p, approvalStatus: 'Approved', effectiveDate: today } : p))
    );
    appendAudit('Compliance', `Approved Firm Policy ${policyId}`, policyId, `Policy version approved and activated effective ${today}.`);
  };

  const handleRunControlTest = (testId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const target = controlTests.find((t) => t.id === testId);
    setControlTests((prev) =>
      prev.map((t) =>
        t.id === testId
          ? {
              ...t,
              lastTestedAt: today,
              result: 'Pass',
              evidenceSummary: `Control test executed & verified Pass by ${activeRole} on ${today}.`,
            }
          : t
      )
    );
    appendAudit('Compliance', `Executed Control Test ${target?.controlId ?? testId}`, target?.policyId ?? testId, `Evidence logged Pass on ${today}.`);
  };

  const handleAcknowledgeNotification = (notifId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, acknowledged: true } : n))
    );
    appendAudit('Compliance', `Acknowledged Governance Alert ${notifId}`, notifId, `Alert acknowledged by ${activeRole}.`);
  };

  const portfolioNavs = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of portfolios) {
      map[p.id] = calculatePortfolioMetrics(p, positions, SEED_SECURITIES).totalNavUsdM;
    }
    return map;
  }, [portfolios, positions]);

  const totalAumUsdM = useMemo(
    () => Object.values(portfolioNavs).reduce((sum, val) => sum + val, 0),
    [portfolioNavs]
  );

  const openExceptionCount = exceptions.filter((e) => e.status === 'Open').length;
  const pendingReviewCount = aiBriefs.filter((b) => b.reviewStatus === 'Pending Analyst Review').length;

  if (surfaceMode === 'landing') {
    return (
      <CustomerLandingPage
        clients={clients}
        portfolios={portfolios}
        totalAumUsdM={totalAumUsdM}
        portfolioNavs={portfolioNavs}
        onEnterClientPortal={(portfolioId, initialTab = 'portfolio') => {
          setActivePortfolioId(portfolioId);
          setCustomerTab(initialTab);
          setSurfaceMode('client_portal');
        }}
        onEnterFiduciaryDesk={(role) => {
          setActiveRole(role);
          setSurfaceMode('fiduciary_desk');
        }}
        onSubmitInquiry={handleSubmitServiceInquiry}
      />
    );
  }

  if (surfaceMode === 'client_portal') {
    return (
      <CustomerPortalShell
        activeTab={customerTab}
        onSelectTab={setCustomerTab}
        portfolios={portfolios}
        activePortfolio={activePortfolio}
        activeClient={activeClient}
        activeMandate={activeMandate}
        onSelectPortfolio={setActivePortfolioId}
        onSwitchToFiduciaryDesk={() => setSurfaceMode('fiduciary_desk')}
        onSignOut={() => setSurfaceMode('landing')}
      >
        <CustomerPortalViews
          activeTab={customerTab}
          onSelectTab={setCustomerTab}
          client={activeClient}
          mandate={activeMandate}
          portfolio={activePortfolio}
          metrics={activeMetrics}
          positions={positions}
          securities={SEED_SECURITIES}
          issuers={SEED_ISSUERS}
          orders={orders}
          scenarios={SEED_STRESS_SCENARIOS}
          reports={reports}
          mandateRequests={mandateRequests.filter((r) => r.clientId === activeClient.id)}
          serviceInquiries={serviceInquiries.filter((i) => i.clientId === activeClient.id)}
          onSubmitMandateRequest={handleSubmitMandateRequest}
          onSubmitServiceInquiry={handleSubmitServiceInquiry}
        />
      </CustomerPortalShell>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={setActiveWorkspace}
        portfolios={portfolios}
        activePortfolioId={activePortfolio.id}
        onSelectPortfolio={setActivePortfolioId}
        openExceptionCount={openExceptionCount}
        pendingReviewCount={pendingReviewCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          breadcrumb={`${activePortfolio.name} / ${WORKSPACE_LABELS[activeWorkspace]}`}
          activeRole={activeRole}
          onChangeRole={setActiveRole}
          onPrimaryAction={() => setActiveWorkspace('portfolio')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSwitchToClientPortal={() => setSurfaceMode('client_portal')}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1400px] w-full mx-auto">
          {activeWorkspace === 'overview' && (
            <ExecutiveErmView
              activeRole={activeRole}
              client={activeClient}
              mandate={activeMandate}
              portfolio={activePortfolio}
              metrics={activeMetrics}
              limits={liveRiskLimits}
              exceptions={exceptions}
              platformKpis={platformKpis}
              riskAppetiteReviews={riskAppetiteReviews}
              escalationMatrix={SEED_ESCALATION_MATRIX}
              operatingCadence={operatingCadence}
              riskRegister={riskRegister}
              onExecuteCadenceTask={handleExecuteOperatingCadenceTask}
              onRecordRiskAppetiteReview={handleRecordRiskAppetiteReview}
              onAddRiskRegisterItem={handleAddRiskRegisterItem}
              onUpdateRiskRegisterStatus={handleUpdateRiskRegisterStatus}
              onApproveException={handleApproveException}
              onRemediateException={handleRemediateException}
              onRaiseException={handleRaiseException}
              onNavigate={(ws) => setActiveWorkspace(ws)}
            />
          )}

          {activeWorkspace === 'mandates' && (
            <MandatesView
              activeRole={activeRole}
              clients={clients}
              mandates={mandates}
              securities={SEED_SECURITIES}
              issuers={issuers}
              activeMandateId={activeMandate.id}
              mandateRequests={mandateRequests}
              productShelf={SEED_PRODUCT_SHELF}
              councilResolutions={councilResolutions}
              conflictsRegister={conflictsRegister}
              feeGovernance={SEED_FEE_GOVERNANCE}
              onVoteCouncilResolution={handleVoteCouncilResolution}
              onAdoptCouncilResolution={handleAdoptCouncilResolution}
              onCreateCouncilResolution={handleCreateCouncilResolution}
              onSaveMandateVersion={handleSaveMandateVersion}
              onUpdateClientPreferences={handleUpdateClientPreferences}
              onUpdateMandateSleeves={handleUpdateMandateSleeves}
              onUpdateMandateRequestStatus={handleUpdateMandateRequestStatus}
              onCreateClientMandate={handleCreateClientMandate}
            />
          )}

          {activeWorkspace === 'research' && (
            <ResearchView
              activeRole={activeRole}
              issuers={issuers}
              securities={SEED_SECURITIES}
              researchNotes={researchNotes}
              aiBriefs={aiBriefs}
              macroIndicators={SEED_MACRO_INDICATORS}
              sectorResearch={SEED_SECTOR_RESEARCH}
              primaryIssuance={SEED_PRIMARY_ISSUANCE}
              watchlist={watchlist}
              onAddResearchNote={handleAddResearchNote}
              onAddAIBrief={handleAddAIBrief}
              onReviewAIBrief={handleReviewAIBrief}
              onLogCreditEvent={handleLogCreditEvent}
              onLogDisclosureCompare={handleLogDisclosureCompare}
              onAddWatchlistEntry={handleAddWatchlistEntry}
              onApproveWatchlistEntry={handleApproveWatchlistEntry}
              onRemoveWatchlistEntry={handleRemoveWatchlistEntry}
            />
          )}

          {activeWorkspace === 'portfolio' && (
            <PortfolioConstructionView
              activeRole={activeRole}
              portfolio={activePortfolio}
              mandate={activeMandate}
              positions={positions}
              securities={SEED_SECURITIES}
              orders={orders}
              metrics={activeMetrics}
              optimizationRuns={optimizationRuns}
              decisionRecords={decisionRecords}
              cashFlowInputs={cashFlowInputs}
              derivativeOverlays={derivativeOverlays}
              onToggleDerivativeOverlay={handleToggleDerivativeOverlay}
              onChangeCashFlowInputs={setCashFlowInputs}
              onPromoteOrder={handlePromoteOrder}
              onRunOptimization={handleRunOptimization}
              onPromoteProposal={handlePromoteProposal}
            />
          )}

          {activeWorkspace === 'trading' && (
            <TradingView
              activeRole={activeRole}
              orders={orders}
              counterparties={counterparties}
              tradeBreaks={tradeBreaks}
              dealerAxes={SEED_DEALER_AXES}
              corporateActions={corporateActions}
              portfolios={portfolios}
              securities={SEED_SECURITIES}
              onRouteAndFillOrder={handleRouteAndFillOrder}
              onSettleOrder={handleSettleOrder}
              onCancelOrder={handleCancelOrder}
              onResolveBreak={handleResolveBreak}
              onCreateVoiceTicket={handleCreateVoiceTicket}
              onAmendOrder={handleAmendOrder}
              onProcessCorporateAction={handleProcessCorporateAction}
            />
          )}

          {activeWorkspace === 'risk' && (
            <RiskLabView
              activeRole={activeRole}
              portfolio={activePortfolio}
              positions={positions}
              securities={SEED_SECURITIES}
              issuers={issuers}
              scenarios={SEED_STRESS_SCENARIOS}
              vendors={SEED_VENDORS}
              cyberEvents={cyberEvents}
              bcpDrills={bcpDrills}
              opIncidents={opIncidents}
              onRemediateCyberEvent={handleRemediateCyberEvent}
              onAddCyberEvent={handleAddCyberEvent}
              onCloseOpIncident={handleCloseOpIncident}
              onAddOpIncident={handleAddOpIncident}
              onRunBcpDrill={handleRunBcpDrill}
            />
          )}

          {activeWorkspace === 'governance' && (
            <GovernanceReportingView
              activeRole={activeRole}
              portfolios={portfolios}
              mandates={mandates}
              reports={reports}
              dataSources={dataSources}
              dataIssues={dataIssues}
              aiModels={aiModels}
              auditEvents={auditEvents}
              surveillanceCases={surveillanceCases}
              insiderList={insiderList}
              regObligations={regObligations}
              complaints={complaints}
              serviceInquiries={serviceInquiries}
              aiPromptLogs={aiPromptLogs}
              dataSnapshots={dataSnapshots}
              residencyPolicy={residencyPolicy}
              exceptions={exceptions}
              tradeBreaks={tradeBreaks}
              conflictsRegister={conflictsRegister}
              marketingReviews={marketingReviews}
              conductReports={conductReports}
              onReviewMarketingItem={handleReviewMarketingItem}
              onSubmitConductReport={handleSubmitConductReport}
              onUpdateConductReport={handleUpdateConductReport}
              onUpdateReportNarrative={handleUpdateReportNarrative}
              onApproveAndDistributeReport={handleApproveAndDistributeReport}
              onGenerateCustomReport={handleGenerateCustomReport}
              onRemediateDataIssue={handleRemediateDataIssue}
              onRunDataValidationSweep={handleRunDataValidationSweep}
              onUpdateResidencyPolicy={handleUpdateResidencyPolicy}
              onRestateDataSnapshot={handleRestateDataSnapshot}
              onValidateAIModel={handleValidateAIModel}
              onRunAIValidation={handleRunAIValidation}
              onProposeAIModelChange={handleProposeAIModelChange}
              onCompletePostImplReview={handleCompletePostImplReview}
              onRollbackAIModel={handleRollbackAIModel}
              onRetireAIModel={handleRetireAIModel}
              onResolveSurveillance={handleResolveSurveillance}
              onAddInsiderBarrier={handleAddInsiderBarrier}
              onCleanseInsiderBarrier={handleCleanseInsiderBarrier}
              onTestRegControl={handleTestRegControl}
              onAddComplaint={handleAddComplaint}
              onResolveComplaint={handleResolveComplaint}
              onResolveServiceInquiry={handleResolveServiceInquiry}
              onSubmitAIUseCase={handleSubmitAIUseCase}
              onLogComplianceAnomalyBrief={handleLogComplianceAnomalyBrief}
              securities={SEED_SECURITIES}
              researchDocs={researchDocs}
              iamPolicies={iamPolicies}
              pamRequests={pamRequests}
              reportSchedules={reportSchedules}
              firmPolicies={firmPolicies}
              controlTests={controlTests}
              notifications={notifications}
              aiFoundationAssets={aiFoundationAssets}
              onIngestResearchDoc={handleIngestResearchDoc}
              onUpdateDocRetentionStatus={handleUpdateDocRetentionStatus}
              onTriggerScheduledDelivery={handleTriggerScheduledDelivery}
              onCertifyAccessReview={handleCertifyAccessReview}
              onCreatePamRequest={handleCreatePamRequest}
              onApprovePamRequest={handleApprovePamRequest}
              onRevokePamRequest={handleRevokePamRequest}
              onRotatePamCredentials={handleRotatePamCredentials}
              onApproveFirmPolicy={handleApproveFirmPolicy}
              onRunControlTest={handleRunControlTest}
              onAcknowledgeNotification={handleAcknowledgeNotification}
            />
          )}

          {activeWorkspace === 'platform' && (
            <PlatformScaleView
              activeRole={activeRole}
              portfolios={portfolios}
              positions={positions}
              mandates={mandates}
              securities={SEED_SECURITIES}
              reports={reports}
              copilotInteractions={copilotInteractions}
              jurisdictionRules={jurisdictionRules}
              reportTranslations={reportTranslations}
              apiCatalog={apiCatalog}
              apiIntegrations={apiIntegrations}
              platformFeatures={platformFeatures}
              onAddCopilotInteraction={handleAddCopilotInteraction}
              onReviewCopilotInteraction={handleReviewCopilotInteraction}
              onUpdateJurisdictionStatus={handleUpdateJurisdictionStatus}
              onAddReportTranslation={handleAddReportTranslation}
              onApproveTranslation={handleApproveTranslation}
              onToggleApiFlag={handleToggleApiFlag}
              onSimulateApiRateTest={handleSimulateApiRateTest}
              onTriggerIntegrationSync={handleTriggerIntegrationSync}
              onToggleFeatureFlag={handleToggleFeatureFlag}
              onMarkFeatureTestPassed={handleMarkFeatureTestPassed}
              onApproveFeatureRelease={handleApproveFeatureRelease}
              onAttestFeatureQuarterlyReview={handleAttestFeatureQuarterlyReview}
              onRegisterPlatformFeature={handleRegisterPlatformFeature}
            />
          )}
        </main>
      </div>
    </div>
  );
}

