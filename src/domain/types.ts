export enum UserRole {
  PortfolioManager = 'Portfolio Manager',
  CreditAnalyst = 'Credit Analyst',
  Trader = 'Trader',
  RiskManager = 'Risk Manager',
  ComplianceOfficer = 'Compliance Officer',
  Operations = 'Operations',
  DataEngineer = 'Data Engineer',
  AIModelOwner = 'AI / Model Owner',
  ClientService = 'Client Service',
  Executive = 'Executive',
}

export type CreditRating =
  | 'AAA'
  | 'AA+'
  | 'AA'
  | 'AA-'
  | 'A+'
  | 'A'
  | 'A-'
  | 'BBB+'
  | 'BBB'
  | 'BBB-'
  | 'BB+'
  | 'BB'
  | 'B+'
  | 'CCC';

export type FixedIncomeSector =
  | 'US Treasury'
  | 'Sovereign & Supra'
  | 'Agency MBS'
  | 'IG Financials'
  | 'IG Technology'
  | 'IG Industrials'
  | 'IG Utilities'
  | 'High Yield'
  | 'Municipals'
  | 'EM Debt'
  | 'ABS / CMBS'
  | 'Cash & T-Bills';

export interface ClientRecord {
  id: string;
  name: string;
  type:
    | 'Sovereign Wealth'
    | 'Endowment'
    | 'Pension Fund'
    | 'Insurance General Account'
    | 'Adviser'
    | 'Family Office'
    | 'Retail';
  jurisdiction: string;
  baseCurrency: 'USD' | 'EUR' | 'GBP';
  riskTolerance: 'Conservative' | 'Moderate' | 'Opportunistic';
  horizonYears: number;
  liquidityNeed: 'High (T+1)' | 'Standard (T+3)' | 'Long-Term LDI';
  governanceOwner: string;
  feeScheduleBps: number;
  conflictsDisclosure: string;
  investorRightsSummary: string;
  reportingPreferences?: string;
}

export interface MandateRules {
  // 20+ configurable restriction & guideline types (PRD CL-02 / Acceptance Criteria)
  benchmarkName: string;
  durationMinYears: number;
  durationMaxYears: number;
  targetDurationYears: number;
  spreadDurationMaxYears: number;
  minAvgRating: CreditRating;
  minSecurityRating: CreditRating;
  maxHighYieldPct: number;
  maxSingleIssuerPct: number;
  maxSectorPct: number;
  minSovereignTreasuryPct: number;
  minCorporatePct: number;
  maxCorporatePct: number;
  maxNonUsdPct: number;
  minCurrencyHedgePct: number;
  minLiquidityScore: number;
  minCashFloorPct: number;
  maxCashPct: number;
  maxTurnoverAnnualPct: number;
  minYieldTargetPct: number;
  trackingErrorBudgetBps: number;
  esgExclusions: string[];
  excludedCountries: string[];
  restrictedSecurityIds: string[];
  restrictedIssuerIds: string[];
  allowUnratedSecurities: boolean;
  requirePreTradeCompliance: boolean;
}

export interface MandateVersion {
  version: string;
  effectiveDate: string;
  approvedBy: string;
  changeSummary: string;
  rules: MandateRules;
}

export interface SubPortfolioSleeve {
  id: string;
  name: string;
  sectorGroup: 'Rates & Sovereign' | 'Securitized / MBS' | 'IG Credit' | 'High Yield' | 'Liquidity Buffer';
  targetWeightPct: number;
  toleranceBps: number;
}

export interface Mandate {
  id: string;
  clientId: string;
  name: string;
  fundCode: string;
  accountCode: string;
  currentVersion: string;
  status: 'Active' | 'Under Review';
  rules: MandateRules;
  sleeves?: SubPortfolioSleeve[];
  history: MandateVersion[];
}

export interface Issuer {
  id: string;
  name: string;
  ticker: string;
  obligorGroup: string;
  sector: FixedIncomeSector;
  country: string;
  rating: CreditRating;
  outlook: 'Stable' | 'Positive' | 'Negative' | 'Watchlist Negative';
  leverageRatio: number; // Net Debt / EBITDA
  interestCoverage: number; // EBITDA / Interest
  liquidityHeadroomUsdM: number;
  nextMaturityWallYear: number;
  maturityWallUsdM: number;
  pd1YrPct: number;
  lgdPct: number;
  esgFlags: string[];
  covenants: string[];
  recentCreditEvents: string[];
  filingExcerpt: string;
}

export interface Security {
  id: string;
  isin: string;
  cusip: string;
  issuerId: string;
  issuerName: string;
  description: string;
  sector: FixedIncomeSector;
  country: string;
  currency: 'USD' | 'EUR' | 'GBP';
  rating: CreditRating;
  seniority: 'Sovereign' | 'Senior Secured' | 'Senior Unsecured' | 'Subordinated';
  collateral: string;
  couponPct: number;
  maturityDate: string;
  maturityYears: number;
  cleanPrice: number;
  yieldToMaturityPct: number;
  oasBps: number;
  effectiveDuration: number;
  spreadDuration: number;
  convexity: number;
  keyRateDurations: {
    y2: number;
    y5: number;
    y10: number;
    y30: number;
  };
  liquidityScore: number; // 0-100
  bidAskBps: number;
  dailyVolumeUsdM: number;
  issueSizeUsdM: number;
  benchmarkWeightPct: number;
  esgScore?: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'Excluded';
  figi?: string;
  callFeature?: string;
  lifecycleStatus?: 'Active' | 'Maturing < 12M' | 'Called / Redeemed';
}

export interface Position {
  securityId: string;
  portfolioId: string;
  parUsdM: number;
  bookCostClean: number;
  accruedInterestUsdM: number;
}

export interface Portfolio {
  id: string;
  mandateId: string;
  name: string;
  cashUsdM: number;
  benchmarkDuration: number;
  benchmarkYieldPct: number;
  benchmarkOasBps: number;
}

export interface KeyRateBreakdown {
  y2: number;
  y5: number;
  y10: number;
  y30: number;
}

export interface PortfolioMetrics {
  totalNavUsdM: number;
  investedMarketValueUsdM: number;
  cashUsdM: number;
  cashPct: number;
  effectiveDuration: number;
  spreadDuration: number;
  convexity: number;
  yieldToMaturityPct: number;
  oasBps: number;
  avgRatingScore: number;
  avgRatingLabel: CreditRating;
  highYieldPct: number;
  sovereignTreasuryPct: number;
  corporatePct: number;
  nonUsdPct: number;
  weightedLiquidityScore: number;
  trackingErrorBps: number;
  var99_10dPct: number;
  expectedShortfallPct: number;
  expectedCreditLossBps: number;
  keyRateDurations: KeyRateBreakdown;
  sectorWeights: Record<string, number>;
  issuerConcentrations: Array<{ issuerId: string; issuerName: string; weightPct: number }>;
  ratingWeights: Record<string, number>;
}

export interface ComplianceViolation {
  ruleId: string;
  ruleLabel: string;
  severity: 'HARD_BREACH' | 'WARNING';
  currentValue: string;
  limitValue: string;
  message: string;
}

export interface PreTradeCheckResult {
  status: 'PASS' | 'WARNING' | 'HARD_BREACH';
  violations: ComplianceViolation[];
  checkedAt: string;
  mandateVersion: string;
}

export interface TradeIntent {
  portfolioId: string;
  securityId: string;
  side: 'BUY' | 'SELL';
  parUsdM: number;
  rationale: string;
}

export interface WhatIfSimulationResult {
  before: PortfolioMetrics;
  after: PortfolioMetrics;
  estimatedTradeValueUsdM: number;
  estimatedTransactionCostBps: number;
  complianceCheck: PreTradeCheckResult;
}

export interface RFQQuote {
  dealer: string;
  bidPrice: number;
  askPrice: number;
  spreadBps: number;
  sizeUsdM: number;
  timestamp: string;
}

export interface OrderAuditStep {
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  details: string;
}

export interface Order {
  id: string;
  portfolioId: string;
  securityId: string;
  securityDesc: string;
  side: 'BUY' | 'SELL';
  parUsdM: number;
  limitPrice: number;
  executedPrice?: number;
  dealer?: string;
  implementationShortfallBps?: number;
  status:
    | 'Pending Compliance'
    | 'Approved for Routing'
    | 'Working RFQ'
    | 'Filled'
    | 'Settled'
    | 'Trade Break'
    | 'Cancelled';
  complianceStatus: 'PASS' | 'WARNING' | 'EXCEPTION_APPROVED';
  exceptionApprover?: string;
  exceptionRationale?: string;
  rationale: string;
  createdAt: string;
  executionChannel?: 'Electronic RFQ' | 'Voice Ticket' | 'Multi-Dealer Algo';
  allocationSplit?: string;
  rfqQuotes: RFQQuote[];
  auditTrail: OrderAuditStep[];
}

export interface CounterpartyExposure {
  dealerName: string;
  rating: CreditRating;
  creditLimitUsdM: number;
  currentExposureUsdM: number;
  settlementT2Status: 'Normal' | 'Watch';
  avgExecutionShortfallBps: number;
  approved: boolean;
  settlementInstruction?: string;
}

export interface TradeBreak {
  id: string;
  orderId: string;
  securityDesc: string;
  breakType: 'Price Tolerance' | 'Settlement Instruction' | 'Custodian Cash Diff' | 'Accrued Interest';
  severity: 'High' | 'Medium' | 'Low';
  amountDiffUsdK: number;
  owner: string;
  rootCause: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  closureEvidence?: string;
}

export interface RiskLimit {
  id: string;
  hierarchyLevel: 'Firm' | 'Strategy' | 'Fund' | 'Sleeve' | 'Portfolio' | 'Sector' | 'Issuer' | 'Security';
  riskType: 'Market' | 'Credit' | 'Liquidity' | 'Concentration' | 'Operational' | 'AI & Model';
  name: string;
  appetiteStatement: string;
  owner: string;
  warningThreshold: number;
  hardLimit: number;
  currentUtilization: number;
  unit: string;
  measurementFrequency: 'Real-Time' | 'Daily' | 'Weekly';
  escalationPath: string;
}

export interface RiskException {
  id: string;
  limitId: string;
  limitName: string;
  severity: 'Warning' | 'Hard Breach';
  owner: string;
  raisedBy: string;
  raisedAt: string;
  dueDate: string;
  status: 'Open' | 'Escalated' | 'Approved Exception' | 'Remediated';
  approver?: string;
  rationale?: string;
  compensatingControls?: string;
  expiryDate?: string;
}

export interface StressScenario {
  id: string;
  name: string;
  description: string;
  rateShift2yBps: number;
  rateShift10yBps: number;
  rateShift30yBps: number;
  igSpreadShockBps: number;
  hySpreadShockBps: number;
}

export interface StressResult {
  scenarioName: string;
  pnlUsdM: number;
  pnlPct: number;
  postStressNavUsdM: number;
  postStressDuration: number;
  postStressYieldPct: number;
  postStressVarPct: number;
  sectorImpacts: Array<{ sector: string; pnlUsdM: number; pnlPct: number }>;
  triggeredBreaches: string[];
}

export interface ReverseStressResult {
  targetLossPct: number;
  minParallelRateShockBps: number;
  minSpreadWideningBps: number;
  combinedScenarioLabel: string;
  achievedLossPct: number;
  breachedLimits: string[];
}

export interface LiquidityStressResult {
  redemptionPct: number;
  redemptionCashRequiredUsdM: number;
  buckets: Array<{
    horizon: '1 Day' | '2-5 Days' | '6-20 Days' | '> 20 Days';
    marketValueUsdM: number;
    pctOfNav: number;
    haircutBps: number;
  }>;
  t5CoverageRatio: number;
  estimatedFireSaleLossUsdM: number;
  estimatedFireSaleLossBps: number;
  status: 'Nominal' | 'Warning' | 'Breach';
}

export interface ResearchNote {
  id: string;
  issuerId: string;
  issuerName: string;
  author: string;
  authorRole: UserRole;
  conviction: 'Overweight' | 'Neutral' | 'Underweight';
  targetSpreadBps: number;
  thesis: string;
  catalysts: string;
  keyRisks: string;
  reviewDate: string;
  createdAt: string;
}

export interface AIBrief {
  id: string;
  issuerId: string;
  issuerName: string;
  modelVersion: string;
  generatedAt: string;
  originalSummary: string;
  editedSummary: string;
  covenantHighlights: string[];
  keyRisks: string[];
  citedSources: string[];
  confidenceScore: number;
  limitations: string;
  reviewStatus: 'Pending Analyst Review' | 'Approved for IC' | 'Rejected';
  reviewer?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface DataSourceHealth {
  id: string;
  domain: 'Security Master' | 'Pricing & Curves' | 'Ratings & Credit' | 'Custodian Positions' | 'Benchmarks';
  vendor: string;
  freshnessMinutes: number;
  slaMinutes: number;
  completenessPct: number;
  accuracyScore: number;
  snapshotId: string;
  owner: string;
  downstreamConsumers: string[];
}

export interface DataQualityIssue {
  id: string;
  sourceId: string;
  domain: string;
  severity: 'Critical' | 'High' | 'Medium';
  issueType: 'Stale Price' | 'Missing Rating' | 'Duplicate Identifier' | 'Custodian Recon Break';
  securityDesc: string;
  owner: string;
  detectedAt: string;
  status: 'Open' | 'Remediated';
  closureEvidence?: string;
}

export interface GovernedAIModel {
  id: string;
  name: string;
  phase: 'Phase 1: Assistive' | 'Phase 2: Decision-Support' | 'Phase 3: High-Impact';
  riskMateriality: 'Low' | 'Medium' | 'High';
  version: string;
  previousVersion?: string;
  businessOwner: string;
  modelOwner: string;
  riskOwner: string;
  independentValidator: string;
  validationStatus: 'Validated' | 'Pending Re-validation' | 'Suspended' | 'Retired';
  deploymentStatus: 'Production' | 'Staging' | 'Retired';
  oversightMode: 'Mandatory Human Approval' | 'Sampled Review (20%)' | 'Dual Sign-off + Hard Guardrails';
  accuracyPct: number;
  driftScore: number; // 0-1, >0.15 triggers alert
  overrideRatePct: number;
  lastValidatedAt: string;
  dataSourcesUsed: string[];
  lastChangeNote?: string;
  postImplReviewStatus?: 'Completed' | 'Scheduled' | 'Rolled Back';
  useRestriction?: 'Inform' | 'Support' | 'Trigger';
  validationDimensions?: {
    conceptualSoundness: string;
    dataQuality: string;
    implementationTest: string;
    benchmarking: string;
    sensitivityAnalysis: string;
    backtesting: string;
    independentChallenge: string;
  };
  fairnessAssessment?: {
    status: 'Passed' | 'Review Due';
    scope: string;
    lastTested: string;
  };
}

export interface ClientReport {
  id: string;
  portfolioId: string;
  portfolioName: string;
  title: string;
  period: string;
  mandateVersion: string;
  dataSnapshotId: string;
  modelVersion: string;
  portfolioReturnPct: number;
  benchmarkReturnPct: number;
  activeReturnBps: number;
  attributionBps: {
    ratesDuration: number;
    yieldCurve: number;
    creditSpread: number;
    sectorAllocation: number;
    securitySelection: number;
    carryAndRoll: number;
    transactionCosts: number;
  };
  aiNarrativeOriginal: string;
  aiNarrativeEdited: string;
  complianceStatus: 'Draft - Pending Compliance' | 'Compliance Approved' | 'Distributed';
  approvedBy?: string;
  distributedAt?: string;
  recipients: string[];
  sectionsIncluded?: string[];
}

export interface GlobalAuditEvent {
  id: string;
  timestamp: string;
  module:
    | 'Mandate'
    | 'Research & AI'
    | 'Portfolio'
    | 'Trading'
    | 'Risk & ERM'
    | 'Data'
    | 'AI Governance'
    | 'Reporting'
    | 'Compliance'
    | 'Operations'
    | 'Client Portal';
  actorRole: UserRole;
  actorName: string;
  action: string;
  entityRef: string;
  details: string;
}

export type AppSurfaceMode = 'landing' | 'client_portal' | 'fiduciary_desk';

export type CustomerWorkspaceId = 'portfolio' | 'holdings' | 'mandate' | 'stress' | 'reports';

export interface ClientMandateRequest {
  id: string;
  clientId: string;
  mandateId: string;
  requestedBy: string;
  createdAt: string;
  summary: string;
  proposedDurationMaxYears?: number;
  proposedMaxHighYieldPct?: number;
  status: 'Submitted' | 'Under Compliance Review' | 'Incorporated' | 'Rejected';
  reviewNote?: string;
}

export interface ClientServiceInquiry {
  id: string;
  clientId: string;
  senderName: string;
  senderEmail: string;
  organization: string;
  topic: 'Mandate Consultation' | 'Redemption / Cash Notice' | 'Statement Question' | 'Onboarding';
  message: string;
  createdAt: string;
  status: 'Received' | 'Assigned to Client Service' | 'Resolved';
  responseNote?: string;
}

// RS-02: Macro research monitor
export interface MacroIndicator {
  id: string;
  category: 'Rates & Curve' | 'Inflation' | 'Central Banks' | 'Growth & Labor' | 'Issuance & Flows';
  metric: string;
  currentValue: string;
  priorValue: string;
  regimeSignal: 'Accommodative' | 'Neutral' | 'Restrictive' | 'Watch';
  commentary: string;
}

// PC-02 / PC-06 / PC-07: Multi-account optimizer & LDI matching
export interface OptimizationProposal {
  portfolioId: string;
  portfolioName: string;
  mandateVersion: string;
  securityId: string;
  securityDesc: string;
  side: 'BUY' | 'SELL';
  parUsdM: number;
  beforeDuration: number;
  afterDuration: number;
  beforeYieldPct: number;
  afterYieldPct: number;
  beforeFundedRatioPct?: number;
  afterFundedRatioPct?: number;
  estCostBps: number;
  complianceStatus: 'PASS' | 'WARNING' | 'HARD_BREACH';
  rationale: string;
}

export interface OptimizationRunRecord {
  id: string;
  timestamp: string;
  objective: 'Duration & LDI Matching' | 'Risk-Adjusted Yield Maximization' | 'Turnover-Minimized Rebalance';
  modelVersion: string;
  dataSnapshotId: string;
  constraintsSummary: string;
  proposals: OptimizationProposal[];
}

// OR-02 to OR-05: Operational, Vendor, Cyber & BCP Resilience
export interface VendorRiskRecord {
  id: string;
  vendorName: string;
  category: 'Custodian & Admin' | 'Market Data' | 'Dealer / Execution' | 'Cloud & Infra' | 'AI Model Vendor';
  criticality: 'Tier 1 Critical' | 'Tier 2 Important';
  riskRating: 'Low' | 'Moderate' | 'Elevated';
  lastDueDiligence: string;
  exitPlanStatus: 'Tested' | 'Annual Review Due';
  primaryControl: string;
}

export interface CyberSecurityEvent {
  id: string;
  title: string;
  category: 'Access Anomaly' | 'Vulnerability' | 'DLP Guardrail' | 'Pen-Test Finding';
  severity: 'High' | 'Medium' | 'Low';
  owner: string;
  detectedAt: string;
  status: 'Open' | 'Remediated';
  remediationNote?: string;
}

export interface BcpDrillRecord {
  id: string;
  scenario: string;
  systemScope: string;
  rtoTargetMinutes: number;
  rpoTargetMinutes: number;
  lastTestedAt: string;
  achievedRtoMinutes: number;
  achievedRpoMinutes: number;
  status: 'Passed' | 'Scheduled';
}

export interface OperationalIncident {
  id: string;
  title: string;
  category: 'Corporate Action' | 'Pricing Exception' | 'NAV Recon' | 'Vendor SLA';
  severity: 'High' | 'Medium' | 'Low';
  owner: string;
  rootCause: string;
  status: 'Open' | 'Closed';
  closureEvidence?: string;
}

// CM-03 to CM-07: Compliance, Conduct & Complaints
export interface ComplianceSurveillanceCase {
  id: string;
  category: 'Personal Account Dealing' | 'Cross-Trade Check' | 'Affiliated Security' | 'Allocation Fairness' | 'Wall-Crossing';
  subject: string;
  flaggedAt: string;
  owner: string;
  severity: 'High' | 'Medium' | 'Low';
  status: 'Pending Review' | 'Cleared' | 'Restricted';
  decisionNote?: string;
}

export interface InsiderListEntry {
  id: string;
  issuerName: string;
  dealContext: string;
  restrictedTeam: string;
  wallCrossedAt: string;
  cleanseDateEst: string;
  status: 'Active Barrier' | 'Cleansed';
}

export interface RegulatoryObligation {
  id: string;
  framework: 'MAS Notice SFA 04-N21' | 'MAS FEAT / AI Risk' | 'SEC Rule 206(4)-7' | 'GIPS Attribution';
  controlName: string;
  owner: string;
  lastTested: string;
  result: 'Effective' | 'Remediation Open';
}

export interface ClientComplaintRecord {
  id: string;
  clientName: string;
  category: 'Reporting Inquiry' | 'Execution Quality' | 'Mandate Restriction' | 'Fee Disclosure';
  receivedAt: string;
  slaDeadline: string;
  owner: string;
  summary: string;
  status: 'Investigating' | 'Resolved';
  resolutionSummary?: string;
}

// AI-10 & DA-07
export interface AIPromptAuditLog {
  id: string;
  timestamp: string;
  useCase: string;
  modelVersion: string;
  retrievedContext: string;
  piiRedacted: boolean;
  humanReviewer: string;
  decision: 'Approved' | 'Edited & Approved' | 'Pending Review' | 'Rejected';
}

export interface DataSnapshotRecord {
  snapshotId: string;
  capturedAt: string;
  label: string;
  completenessPct: number;
  reconciledPortfolios: number;
  custodianSignOff: string;
  reconstructedNavUsdM?: number;
  reconstructedDurationYrs?: number;
  restatementStatus?: 'Canonical' | 'Restated';
  restatementNote?: string;
}

export interface CashFlowInputs {
  clientFlowUsdM: number;
  marginCallUsdM: number;
}

export interface CashFlowLadderRow {
  horizon: 'T+1' | 'T+2 Settlement' | '30D' | '90D' | '1Y+';
  inflowsUsdM: number;
  outflowsUsdM: number;
  netUsdM: number;
  cumulativeLiquidityUsdM: number;
  notes: string;
}

export interface LdiFundedStatusSensitivity {
  liabilityPvUsdM: number;
  liabilityDurationYears: number;
  baseFundedRatioPct: number;
  shocks: Array<{
    shockBps: number;
    projectedAssetsUsdM: number;
    projectedLiabilityUsdM: number;
    fundedRatioPct: number;
    surplusDeficitUsdM: number;
  }>;
}

export interface CreditAlertItem {
  id: string;
  issuerId: string;
  issuerName: string;
  severity: 'Critical' | 'High' | 'Warning';
  triggerType:
    | 'Watchlist / Negative Outlook'
    | 'Leverage Threshold'
    | 'Coverage Deterioration'
    | 'Maturity Wall'
    | 'Spread Spike';
  metricValue: string;
  threshold: string;
  portfolioWeightPct: number;
  recommendation: string;
}

export interface SecurityLiquidityBreakdown {
  securityId: string;
  description: string;
  sector: FixedIncomeSector;
  marketValueUsdM: number;
  weightPct: number;
  liquidityScore: number;
  bidAskBps: number;
  dailyVolumeUsdM: number;
  issueSizeUsdM: number;
  turnoverRatioPct: number;
  dealerQuotesCount: number;
  horizonBucket: '1 Day' | '2-5 Days' | '6-20 Days' | '> 20 Days';
}

export interface PlatformKpiSummary {
  activeTrackingErrorBps: number;
  teBudgetBps: number;
  openExceptionsCount: number;
  hardBreachCount: number;
  repeatedBreachCount: number;
  stressCompletionPct: number;
  t5LiquidityCoverageX: number;
  avgDataQualityPct: number;
  tradeBreakRatePct: number;
  aiHumanReviewPct: number;
  onTimeReportingPct: number;
  complaintSlaPct: number;
}

export interface InvestmentDecisionRecord {
  id: string;
  timestamp: string;
  portfolioId: string;
  portfolioName: string;
  mandateVersion: string;
  dataSnapshotId: string;
  rationale: string;
  constraintsChecked: string;
  alternativesConsidered: string;
  humanApprover: string;
  finalAllocation: string;
  status: 'Executed / Routed' | 'Approved Override';
}

export interface DealerAxeQuote {
  id: string;
  dealer: string;
  securityId: string;
  securityDesc: string;
  axeSide: 'BID' | 'OFFER' | 'TWO-WAY';
  bidPrice: number;
  askPrice: number;
  oasBps: number;
  sizeUsdM: number;
  freshness: string;
  venue: 'Tradeweb' | 'MarketAxess' | 'Bloomberg ALLQ';
}

export interface CorporateActionEvent {
  id: string;
  portfolioId: string;
  securityId: string;
  securityDesc: string;
  actionType: 'Coupon Payment' | 'Call / Tender' | 'Scheduled Maturity' | 'Consent Solicitation';
  exDate: string;
  payDate: string;
  cashImpactUsdM: number;
  status: 'Pending Election' | 'Pending Posting' | 'Verified & Posted';
  verifiedBy?: string;
}

export interface BestExecutionCheckResult {
  orderId: string;
  compliant: boolean;
  quoteCount: number;
  bestCompetingPrice?: number;
  priceImprovementBps?: number;
  counterpartyWithinLimit: boolean;
  verdict: 'Pass' | 'Voice Exception Logged' | 'Review Required';
  summary: string;
}

export interface DataResidencyPolicy {
  primaryRegion:
    | 'Singapore (ap-southeast-1 · MAS Notice)'
    | 'EU / Norway (eu-north-1 · GDPR)'
    | 'United States (us-east-1 · SEC)';
  retentionYears: number;
  strictAiPiiMasking: boolean;
  immutableAuditLock: boolean;
  lastReviewedAt: string;
  reviewedBy: string;
}

export interface RiskAppetiteReviewRecord {
  id: string;
  reviewCycle: string;
  reviewedAt: string;
  attestedBy: string;
  outcome: 'Reaffirmed' | 'Tightened';
  notes: string;
}

export interface ProductShelfItem {
  id: string;
  name: string;
  category:
    | 'Core Bonds'
    | 'Corporate Credit'
    | 'Sovereigns'
    | 'Municipals'
    | 'EM Debt'
    | 'Securitized Products'
    | 'LDI'
    | 'Model Portfolios';
  eligibleSegments: Array<ClientRecord['type']>;
  targetDurationRangeYrs: [number, number];
  minCreditQuality: CreditRating;
  liquidityProfile: 'High (T+1)' | 'Standard (T+3)' | 'Long-Term LDI';
  incomeProfile: 'Capital Preservation' | 'Balanced Income' | 'High Income' | 'Liability Match';
  taxExemptEligible: boolean;
  expenseRatioBps: number;
  maxConcentrationPct: number;
  summary: string;
}

export interface SuitabilityProfileInput {
  clientSegment: ClientRecord['type'];
  riskTolerance: 'Conservative' | 'Moderate' | 'Opportunistic';
  horizonYears: number;
  liquidityNeed: 'High (T+1)' | 'Standard (T+3)' | 'Long-Term LDI';
  incomeNeed: 'Capital Preservation' | 'Balanced Income' | 'High Income' | 'Liability Match';
  taxExemptPreferred: boolean;
  maxConcentrationCapPct: number;
  regulatoryJurisdiction: string;
}

export interface SuitabilityResult {
  productId: string;
  productName: string;
  category: ProductShelfItem['category'];
  fitScore: number;
  verdict: 'Suitable' | 'Conditional Match' | 'Unsuitable';
  reasons: string[];
}

export interface ClientCouncilResolution {
  id: string;
  title: string;
  category: 'Fee Policy' | 'Product Design' | 'Reporting Standards' | 'Conflicts & Allocation';
  proposedBy: string;
  targetScope: string;
  status: 'Open Vote' | 'Adopted' | 'Under Review';
  votesFor: number;
  votesAgainst: number;
  summary: string;
}

export interface ConflictsRegisterEntry {
  id: string;
  category: 'Affiliated Securities' | 'Cross-Trades' | 'Allocation Fairness' | 'Soft Dollars' | 'Vendor Relationships';
  description: string;
  revenueSharingAllowed: boolean;
  mitigationControl: string;
  owner: string;
  lastAuditedAt: string;
  status: 'Controlled' | 'Monitoring' | 'Escalated';
}

export interface FeeGovernanceBreakdown {
  clientId: string;
  managementFeeBps: number;
  custodyAndAdminBps: number;
  estTradingCostBps: number;
  performanceFeeBps: number;
  totalAllInExpenseBps: number;
  revenueSharingPolicy: string;
  independentAssuranceSchedule: string;
}

export interface SectorResearchCoverage {
  id: string;
  sectorName:
    | 'Financials'
    | 'Utilities'
    | 'Energy'
    | 'Industrials'
    | 'Consumer'
    | 'Real Estate'
    | 'Sovereigns'
    | 'Municipals'
    | 'Structured Products';
  spreadView: 'Overweight' | 'Neutral' | 'Underweight';
  oasMedianBps: number;
  fundamentalTrend: 'Improving' | 'Stable' | 'Cautious';
  leadAnalyst: string;
  keyCatalyst: string;
}

export interface PrimaryIssuanceEvent {
  id: string;
  issuer: string;
  sector: string;
  dealSizeUsdM: number;
  tenor: string;
  newIssueConcessionBps: number;
  bidToCoverX: number;
  etfFlowUsdM: number;
  status: 'Pricing Today' | 'Books Open' | 'Priced' | 'Pipeline';
}

export interface DerivativeOverlayPosition {
  id: string;
  portfolioId: string;
  instrument: string;
  instrumentType: 'Treasury Futures' | 'Interest Rate Swap' | 'Rate Option Collar' | 'Tri-Party Repo' | 'Reverse Repo';
  notionalUsdM: number;
  direction: 'Long / Receive Fixed' | 'Short / Pay Fixed' | 'Lend Cash' | 'Borrow Cash';
  durationContributionYears: number;
  dv01UsdK: number;
  financingRatePct: number;
  postedCollateralUsdM: number;
  active: boolean;
  counterparty: string;
}

export interface CollateralSummary {
  baseDurationYears: number;
  hedgeDurationDeltaYears: number;
  netEffectiveDurationYears: number;
  netDv01DeltaUsdK: number;
  grossRepoNotionalUsdM: number;
  netRepoCashImpactUsdM: number;
  totalPostedCollateralUsdM: number;
}

export interface EscalationMatrixTier {
  tier: 'Warning' | 'Hard Breach' | 'Repeated Breach' | 'Material Loss';
  triggerThreshold: string;
  accountableOwner: string;
  responseSla: string;
  mandatoryAction: string;
  boardNotificationRequired: boolean;
}

export interface OperatingCadenceTask {
  id: string;
  frequency: 'Intraday' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Annually';
  activities: string;
  ownerRole: UserRole;
  lastExecutedAt: string;
  status: 'Completed' | 'Due' | 'Overdue';
}

export interface CarryRollDecomposition {
  yieldToWorstPct: number;
  couponIncomePct: number;
  rollDownBps: number;
  financingCarryBps: number;
  expectedCreditLossBps: number;
  expectedTotalReturnPct: number;
}

export interface MultiMethodVarResult {
  confidenceLevelPct: number;
  holdingPeriodDays: number;
  parametricVarPct: number;
  historicalVarPct: number;
  monteCarloVarPct: number;
  expectedShortfallPct: number;
  carryRoll: CarryRollDecomposition;
}

export interface TradeSizeFeasibility {
  orderParUsdM: number;
  pctOfDailyVolume: number;
  pctOfIssueSize: number;
  estDaysToLiquidate: number;
  dealerDepthOk: boolean;
  verdict: 'Executable T+0' | 'Slice Across 2-3 Days' | 'Illiquid / High Impact';
}

export interface DqRuleCheck {
  ruleName:
    | 'Completeness'
    | 'Format'
    | 'Range'
    | 'Duplicate'
    | 'Stale-Price'
    | 'Outlier'
    | 'Cross-Field'
    | 'Reconciliation';
  recordsEvaluated: number;
  failuresOpen: number;
  passRatePct: number;
  status: 'Pass' | 'Warning' | 'Fail';
}

export interface MarketingReviewItem {
  id: string;
  assetType: 'Factsheet' | 'Presentation' | 'Performance Claim' | 'AI-Generated Commentary' | 'Client Communication';
  title: string;
  owner: string;
  submittedAt: string;
  disclosureChecked: boolean;
  complianceStatus: 'Pending Compliance Review' | 'Approved' | 'Revision Requested';
  reviewerNote?: string;
}

export interface ConductWhistleblowingReport {
  id: string;
  category: 'Conduct Breach' | 'Whistleblowing / Confidential' | 'Allocation Anomaly' | 'Marketing Claim';
  summary: string;
  submittedAt: string;
  confidentialityLevel: 'Anonymous / Restricted Access' | 'Confidential Protected';
  investigator: string;
  status: 'Open Investigation' | 'Escalated' | 'Closed';
  resolutionNote?: string;
}

export interface WatchlistEntry {
  id: string;
  targetType: 'Issuer' | 'Security';
  targetId: string;
  targetName: string;
  rating: CreditRating;
  reason: string;
  owner: string;
  version: string;
  status: 'Watchlist Active' | 'Pending Approval' | 'Removed';
  updatedAt: string;
}

export interface ScreenerFilterInput {
  query?: string;
  sector?: string;
  minRating?: CreditRating | 'ALL';
  minYieldPct?: number;
  maxDurationYrs?: number;
  minLiquidityScore?: number;
  esgFilter?: 'ALL' | 'AA+ Only' | 'Exclude ESG Flagged';
}

export interface ScreenerSecurityRow {
  security: Security;
  esgScore: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'Excluded';
  esgFlags: string[];
  onWatchlist: boolean;
}

export interface ErmRiskRegisterItem {
  id: string;
  riskTitle: string;
  category: 'Market & Liquidity' | 'Credit & Concentration' | 'Operational & Cyber' | 'AI & Model' | 'Regulatory & Conduct';
  owner: string;
  likelihood: 'Low' | 'Medium' | 'High';
  impact: 'Low' | 'Medium' | 'High';
  residualSeverity: 'Nominal' | 'Elevated' | 'Critical';
  treatmentPlan: string;
  linkedControl: string;
  nextReviewDate: string;
  status: 'Active' | 'Mitigated' | 'Escalated';
}

export interface AiCopilotInteraction {
  id: string;
  domain: 'Research & Thesis' | 'Portfolio & Scenario' | 'Compliance & Policy';
  question: string;
  answer: string;
  hypotheticalLabel: boolean;
  citedSources: string[];
  limitations: string;
  modelVersion: string;
  createdAt: string;
  piiRedacted: boolean;
  reviewStatus: 'Pending Human Review' | 'Approved' | 'Rejected';
  reviewer?: string;
  reviewedAt?: string;
}

export interface StrategyRollupRow {
  portfolioId: string;
  portfolioName: string;
  strategyType: string;
  mandateVersion: string;
  navUsdM: number;
  allocationPct: number;
  effectiveDuration: number;
  yieldToMaturityPct: number;
  oasBps: number;
  trackingErrorBps: number;
  activeReturnBps: number;
  isolationStatus: 'Isolated & Reconciled';
}

export interface MultiStrategyConsolidation {
  totalNavUsdM: number;
  strategyCount: number;
  weightedDuration: number;
  weightedYieldPct: number;
  weightedOasBps: number;
  weightedTrackingErrorBps: number;
  rows: StrategyRollupRow[];
}

export interface JurisdictionRuleMapping {
  id: string;
  jurisdiction: 'Singapore (MAS)' | 'EU / Norway (UCITS / GDPR)' | 'United States (SEC)';
  regulation: string;
  enforcedControl: string;
  crossBorderStatus: 'Approved' | 'Restricted Transfer' | 'Pending Review';
  approvedBy: string;
  lastReviewedAt: string;
}

export interface ReportTranslationRecord {
  id: string;
  reportId: string;
  language: 'English' | 'Norwegian' | 'Mandarin' | 'German';
  translatedSummary: string;
  translatorEngine: string;
  reviewStatus: 'Pending Review' | 'Approved';
  reviewedBy?: string;
  approvedAt?: string;
}

export interface ApiCatalogEndpoint {
  id: string;
  path: string;
  method: 'GET' | 'POST';
  version: string;
  category: 'Portfolio & Holdings' | 'Pre-Trade & Compliance' | 'Market & Risk Analytics' | 'Client Reporting';
  owner: string;
  authMode: 'OAuth2 Bearer + mTLS' | 'HMAC Signed Key';
  rateLimitRpm: number;
  calls24h: number;
  p95LatencyMs: number;
  errorRatePct: number;
  blockedViolations24h: number;
  status: 'Operational' | 'Degraded' | 'Rate-Limited';
  featureFlagEnabled: boolean;
}

export interface ApiIntegrationConnection {
  id: string;
  partnerName: string;
  integrationType: 'Custodian' | 'Market Data' | 'Client Portal API' | 'Webhook';
  scope: string;
  lastSyncAt: string;
  status: 'Connected' | 'Sandbox' | 'Paused';
}

export interface PlatformFeatureRecord {
  id: string;
  phase:
    | 'Phase 1 - Foundation'
    | 'Phase 2 - Investment Workflow'
    | 'Phase 3 - Risk & Operations'
    | 'Phase 4 - AI Enablement'
    | 'Phase 5 - Scale';
  name: string;
  owner: string;
  priority: 'Must Have' | 'Should Have';
  status: 'Released' | 'Staging / Testing' | 'Backlog' | 'Rolled Back';
  acceptanceCriteria: string;
  linkedControlAndObligation: string;
  testStatus: 'Passed' | 'Pending';
  releaseApprovedBy?: string;
  version: string;
  releaseNotes: string;
  featureFlagEnabled: boolean;
  usage24h: number;
  p95LatencyMs: number;
  errorRatePct: number;
  lastQuarterlyReview: string;
  evidenceRef: string;
}

export interface ResearchDocumentRecord {
  id: string;
  title: string;
  issuerId: string;
  issuerName: string;
  sector: FixedIncomeSector;
  docType: '10-Q / Filing' | 'Rating Agency Action' | 'Sector Research' | 'Covenant Memorandum';
  classification: 'Public' | 'Internal' | 'Confidential' | 'Restricted MNPI';
  ingestedAt: string;
  retentionPolicy: string;
  disposeAfter: string;
  status: 'Retained' | 'Pending Disposal' | 'Disposed';
}

export interface IamAbacPolicyEntry {
  id: string;
  role: UserRole;
  ssoProvider: 'Enterprise Okta SAML';
  mfaEnforced: boolean;
  allowedClients: string;
  allowedPortfolios: string;
  jurisdictionScope: string;
  objectLevelAuth: string;
  propertyMasking: string;
  lastQuarterlyAccessReview: string;
  reviewStatus: 'Certified' | 'Review Due';
}

export interface PrivilegedAccessRequest {
  id: string;
  requester: string;
  role: UserRole;
  accessType: 'Just-in-Time (JIT)' | 'Break-Glass Emergency';
  targetSystem: string;
  incidentRef?: string;
  timeWindowMinutes: number;
  justification: string;
  status: 'Pending Approval' | 'Active Window' | 'Expired / Revoked';
  approvedBy?: string;
  sessionRecorded: boolean;
  credentialRotatedAt: string;
  expiresAt?: string;
}

export interface ReportScheduleItem {
  id: string;
  reportName: string;
  category: 'Client' | 'Risk' | 'Compliance' | 'Operations' | 'Executive / Board';
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  recipients: string;
  nextScheduledRun: string;
  lastDeliveredAt: string;
  reconciliationStatus: 'Reconciled' | 'Pending Recon';
  status: 'On Schedule' | 'Delivered';
}

export interface FirmPolicyRecord {
  id: string;
  title: string;
  owner: string;
  version: string;
  effectiveDate: string;
  controlCount: number;
  approvalStatus: 'Approved' | 'Pending Review';
  lastTestedAt: string;
  nextTestDue: string;
}

export interface ControlTestEvidenceRecord {
  id: string;
  controlId: string;
  policyId: string;
  controlName: string;
  owner: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  lastTestedAt: string;
  result: 'Pass' | 'Exception Open';
  evidenceSummary: string;
}

export interface GovernanceNotification {
  id: string;
  timestamp: string;
  severity: 'Critical' | 'Warning' | 'Info';
  recipientRole: UserRole;
  channel: 'Platform Alert' | 'Compliance Queue' | 'Custodian / Ops Feed';
  subject: string;
  linkedEntity: string;
  acknowledged: boolean;
}

export interface AiFoundationAsset {
  id: string;
  assetType: 'Agent' | 'Prompt' | 'Dataset' | 'Tool';
  name: string;
  version: string;
  owner: string;
  classification: 'Public' | 'Internal' | 'DA-09 PII Masked';
  permittedScope: string;
  guardrailPolicy: string;
  status: 'Active' | 'Restricted' | 'Pending Review';
}






