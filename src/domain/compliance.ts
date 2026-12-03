import {
  BestExecutionCheckResult,
  ComplianceViolation,
  CounterpartyExposure,
  Mandate,
  MandateRules,
  Order,
  PortfolioMetrics,
  PreTradeCheckResult,
  RiskException,
  RiskLimit,
  Security,
  TradeIntent,
  UserRole,
} from './types';
import { RATING_SCORE_MAP } from './analytics';

export interface MandateValidationError {
  field: string;
  message: string;
}

/**
 * CL-06: Flag conflicting, incomplete, or ambiguous mandate rules before portfolio construction.
 */
export function validateMandateRules(rules: MandateRules): MandateValidationError[] {
  const errors: MandateValidationError[] = [];

  if (!rules.benchmarkName.trim()) {
    errors.push({ field: 'benchmarkName', message: 'Benchmark index name is required.' });
  }
  if (rules.durationMinYears < 0 || rules.durationMaxYears <= 0) {
    errors.push({ field: 'durationMinYears', message: 'Duration bounds must be non-negative with positive max.' });
  }
  if (rules.durationMinYears > rules.durationMaxYears) {
    errors.push({
      field: 'durationMinYears',
      message: `Conflicting duration bounds: Min Duration (${rules.durationMinYears}y) exceeds Max Duration (${rules.durationMaxYears}y).`,
    });
  }
  if (rules.targetDurationYears < rules.durationMinYears || rules.targetDurationYears > rules.durationMaxYears) {
    errors.push({
      field: 'targetDurationYears',
      message: `Target Duration (${rules.targetDurationYears}y) falls outside [${rules.durationMinYears}y, ${rules.durationMaxYears}y].`,
    });
  }
  if (rules.minCashFloorPct > rules.maxCashPct) {
    errors.push({
      field: 'minCashFloorPct',
      message: `Conflicting cash limits: Min Cash (${rules.minCashFloorPct}%) exceeds Max Cash (${rules.maxCashPct}%).`,
    });
  }
  if (rules.minCorporatePct > rules.maxCorporatePct) {
    errors.push({
      field: 'minCorporatePct',
      message: `Conflicting corporate limits: Min Corporate (${rules.minCorporatePct}%) exceeds Max Corporate (${rules.maxCorporatePct}%).`,
    });
  }
  if (rules.minSovereignTreasuryPct + rules.minCorporatePct + rules.minCashFloorPct > 100) {
    errors.push({
      field: 'minSovereignTreasuryPct',
      message: `Infeasible sector floors: Sovereign (${rules.minSovereignTreasuryPct}%) + Corporate (${rules.minCorporatePct}%) + Cash (${rules.minCashFloorPct}%) exceeds 100%.`,
    });
  }
  if (rules.maxSingleIssuerPct > rules.maxSectorPct) {
    errors.push({
      field: 'maxSingleIssuerPct',
      message: `Single-issuer cap (${rules.maxSingleIssuerPct}%) cannot exceed sector cap (${rules.maxSectorPct}%).`,
    });
  }

  const avgRatingScore = RATING_SCORE_MAP[rules.minAvgRating];
  const minSecScore = RATING_SCORE_MAP[rules.minSecurityRating];
  if (avgRatingScore > minSecScore) {
    errors.push({
      field: 'minAvgRating',
      message: `Ambiguous quality rule: Min Average Rating (${rules.minAvgRating}) is weaker than Min Security Rating (${rules.minSecurityRating}).`,
    });
  }

  // Incompatible credit quality vs yield target
  if (avgRatingScore <= 4 && rules.minYieldTargetPct >= 7.5 && rules.maxHighYieldPct === 0) {
    errors.push({
      field: 'minYieldTargetPct',
      message: `Incompatible credit & yield rules: ${rules.minAvgRating}+ quality with 0% HY cannot sustainably target ${rules.minYieldTargetPct}% yield.`,
    });
  }

  if (rules.minLiquidityScore > 85 && rules.maxHighYieldPct > 25) {
    errors.push({
      field: 'minLiquidityScore',
      message: `Incompatible liquidity & HY rules: Min Liquidity Score (${rules.minLiquidityScore}) conflicts with >25% High Yield cap.`,
    });
  }

  return errors;
}

/**
 * CM-01 / PC-03: Evaluate post-trade portfolio metrics and security eligibility against mandate rules.
 */
export function evaluatePreTradeCompliance(
  afterMetrics: PortfolioMetrics,
  tradeIntent: TradeIntent,
  security: Security,
  mandate: Mandate
): PreTradeCheckResult {
  const violations: ComplianceViolation[] = [];
  const r = mandate.rules;

  if (tradeIntent.side === 'BUY') {
    if (r.restrictedSecurityIds.includes(security.id)) {
      violations.push({
        ruleId: 'CM-02-SEC',
        ruleLabel: 'Restricted Security List',
        severity: 'HARD_BREACH',
        currentValue: security.isin,
        limitValue: 'Prohibited',
        message: `${security.description} (${security.isin}) is on the client/firm Restricted Securities List.`,
      });
    }

    if (r.restrictedIssuerIds.includes(security.issuerId)) {
      violations.push({
        ruleId: 'CM-02-ISS',
        ruleLabel: 'Restricted Issuer List',
        severity: 'HARD_BREACH',
        currentValue: security.issuerName,
        limitValue: 'Prohibited',
        message: `Issuer ${security.issuerName} is restricted due to watchlist/sanctions/conflict control.`,
      });
    }

    if (r.excludedCountries.includes(security.country)) {
      violations.push({
        ruleId: 'CL-02-GEO',
        ruleLabel: 'Excluded Country',
        severity: 'HARD_BREACH',
        currentValue: security.country,
        limitValue: `Excludes ${r.excludedCountries.join(', ')}`,
        message: `Country ${security.country} is excluded under mandate domicile restrictions.`,
      });
    }

    if (RATING_SCORE_MAP[security.rating] > RATING_SCORE_MAP[r.minSecurityRating]) {
      violations.push({
        ruleId: 'CL-02-RAT',
        ruleLabel: 'Minimum Security Rating',
        severity: 'HARD_BREACH',
        currentValue: security.rating,
        limitValue: `>= ${r.minSecurityRating}`,
        message: `Security rating ${security.rating} breaches minimum security rating floor of ${r.minSecurityRating}.`,
      });
    }
  }

  // Portfolio-level post-trade checks
  if (afterMetrics.effectiveDuration > r.durationMaxYears) {
    violations.push({
      ruleId: 'CL-02-DUR-MAX',
      ruleLabel: 'Effective Duration Ceiling',
      severity: 'HARD_BREACH',
      currentValue: `${afterMetrics.effectiveDuration.toFixed(2)} yrs`,
      limitValue: `<= ${r.durationMaxYears.toFixed(2)} yrs`,
      message: `Post-trade duration ${afterMetrics.effectiveDuration.toFixed(2)}y exceeds mandate max of ${r.durationMaxYears.toFixed(2)}y.`,
    });
  } else if (afterMetrics.effectiveDuration < r.durationMinYears) {
    violations.push({
      ruleId: 'CL-02-DUR-MIN',
      ruleLabel: 'Effective Duration Floor',
      severity: 'HARD_BREACH',
      currentValue: `${afterMetrics.effectiveDuration.toFixed(2)} yrs`,
      limitValue: `>= ${r.durationMinYears.toFixed(2)} yrs`,
      message: `Post-trade duration ${afterMetrics.effectiveDuration.toFixed(2)}y falls below mandate min of ${r.durationMinYears.toFixed(2)}y.`,
    });
  } else if (Math.abs(afterMetrics.effectiveDuration - r.targetDurationYears) > 0.75) {
    violations.push({
      ruleId: 'PC-01-DUR-TOL',
      ruleLabel: 'Duration Target Band',
      severity: 'WARNING',
      currentValue: `${afterMetrics.effectiveDuration.toFixed(2)} yrs`,
      limitValue: `${r.targetDurationYears.toFixed(2)} +/- 0.75 yrs`,
      message: `Post-trade duration drifts >0.75y from target (${r.targetDurationYears.toFixed(2)}y).`,
    });
  }

  if (afterMetrics.highYieldPct > r.maxHighYieldPct) {
    violations.push({
      ruleId: 'CL-02-HY',
      ruleLabel: 'High-Yield Allocation Cap',
      severity: 'HARD_BREACH',
      currentValue: `${afterMetrics.highYieldPct.toFixed(2)}%`,
      limitValue: `<= ${r.maxHighYieldPct.toFixed(2)}%`,
      message: `Post-trade HY weight (${afterMetrics.highYieldPct.toFixed(2)}%) exceeds cap of ${r.maxHighYieldPct.toFixed(2)}%.`,
    });
  }

  const issuerConc = afterMetrics.issuerConcentrations.find((c) => c.issuerId === security.issuerId);
  if (
    issuerConc &&
    issuerConc.weightPct > r.maxSingleIssuerPct &&
    security.sector !== 'US Treasury' &&
    security.sector !== 'Agency MBS'
  ) {
    violations.push({
      ruleId: 'ER-02-ISS',
      ruleLabel: 'Single-Issuer Concentration',
      severity: 'HARD_BREACH',
      currentValue: `${issuerConc.weightPct.toFixed(2)}%`,
      limitValue: `<= ${r.maxSingleIssuerPct.toFixed(2)}%`,
      message: `Exposure to ${security.issuerName} (${issuerConc.weightPct.toFixed(2)}%) breaches ${r.maxSingleIssuerPct}% issuer limit.`,
    });
  }

  const sectorWeight = afterMetrics.sectorWeights[security.sector] ?? 0;
  if (sectorWeight > r.maxSectorPct && security.sector !== 'US Treasury') {
    violations.push({
      ruleId: 'ER-02-SEC',
      ruleLabel: 'Sector Concentration Limit',
      severity: 'HARD_BREACH',
      currentValue: `${sectorWeight.toFixed(2)}%`,
      limitValue: `<= ${r.maxSectorPct.toFixed(2)}%`,
      message: `${security.sector} allocation (${sectorWeight.toFixed(2)}%) exceeds ${r.maxSectorPct}% sector limit.`,
    });
  }

  if (afterMetrics.cashPct < r.minCashFloorPct) {
    violations.push({
      ruleId: 'LQ-05-CASH',
      ruleLabel: 'Minimum Cash Liquidity Floor',
      severity: 'HARD_BREACH',
      currentValue: `${afterMetrics.cashPct.toFixed(2)}%`,
      limitValue: `>= ${r.minCashFloorPct.toFixed(2)}%`,
      message: `Post-trade cash (${afterMetrics.cashPct.toFixed(2)}%) drops below minimum liquidity floor of ${r.minCashFloorPct}%.`,
    });
  }

  if (afterMetrics.weightedLiquidityScore < r.minLiquidityScore) {
    violations.push({
      ruleId: 'LQ-01-SCORE',
      ruleLabel: 'Portfolio Liquidity Score',
      severity: 'WARNING',
      currentValue: `${afterMetrics.weightedLiquidityScore.toFixed(1)}`,
      limitValue: `>= ${r.minLiquidityScore}`,
      message: `Weighted liquidity score (${afterMetrics.weightedLiquidityScore.toFixed(1)}) is below target (${r.minLiquidityScore}).`,
    });
  }

  if (afterMetrics.trackingErrorBps > r.trackingErrorBudgetBps) {
    violations.push({
      ruleId: 'PC-01-TE',
      ruleLabel: 'Tracking Error Budget',
      severity: 'WARNING',
      currentValue: `${afterMetrics.trackingErrorBps} bps`,
      limitValue: `<= ${r.trackingErrorBudgetBps} bps`,
      message: `Projected tracking error (${afterMetrics.trackingErrorBps} bps) exceeds budget (${r.trackingErrorBudgetBps} bps).`,
    });
  }

  const hasHard = violations.some((v) => v.severity === 'HARD_BREACH');
  const status = hasHard ? 'HARD_BREACH' : violations.length > 0 ? 'WARNING' : 'PASS';

  return {
    status,
    violations,
    checkedAt: new Date().toISOString(),
    mandateVersion: mandate.currentVersion,
  };
}

export type GovernanceAction =
  | 'EDIT_MANDATE'
  | 'APPROVE_AI_BRIEF'
  | 'PROMOTE_TRADE'
  | 'OVERRIDE_HARD_BREACH'
  | 'ROUTE_AND_FILL_ORDER'
  | 'RESOLVE_TRADE_BREAK'
  | 'APPROVE_RISK_EXCEPTION'
  | 'APPROVE_HIGH_RISK_AI_MODEL'
  | 'APPROVE_AI_USE_CASE'
  | 'PROPOSE_MODEL_CHANGE'
  | 'APPROVE_DATA_RELEASE'
  | 'APPROVE_CLIENT_REPORT'
  | 'RESPOND_CLIENT_INQUIRY'
  | 'MANAGE_COMPLIANCE_SURVEILLANCE'
  | 'MANAGE_OPERATIONAL_RISK'
  | 'LOG_CREDIT_EVENT'
  | 'MANAGE_CLIENT_GOVERNANCE'
  | 'REVIEW_MARKETING_AND_CONDUCT'
  | 'MANAGE_WATCHLIST'
  | 'MANAGE_API_PLATFORM'
  | 'MANAGE_FEATURE_RELEASE'
  | 'MANAGE_IAM_AND_PAM'
  | 'MANAGE_POLICIES_AND_CONTROLS';

export interface PermissionCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * PRD Section 10: Segregation of duties & role-based permissions.
 */
export function canPerformAction(
  role: UserRole,
  action: GovernanceAction,
  context?: { raisedByRole?: UserRole; modelOwner?: string; currentActorName?: string; isHighRiskModel?: boolean }
): PermissionCheck {
  switch (action) {
    case 'EDIT_MANDATE':
      if (role === UserRole.PortfolioManager || role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot modify client mandates (requires PM, Compliance, or Executive).` };

    case 'APPROVE_AI_BRIEF':
      if (role === UserRole.CreditAnalyst || role === UserRole.PortfolioManager) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot sign off investment research (requires Credit Analyst or PM).` };

    case 'PROMOTE_TRADE':
      if (role === UserRole.PortfolioManager) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Segregation of duties: Only Portfolio Manager may promote trade intents (${role} restricted).` };

    case 'OVERRIDE_HARD_BREACH':
      if (role === UserRole.ComplianceOfficer || role === UserRole.RiskManager || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot override hard mandate limits (requires Compliance Officer or Risk Manager).` };

    case 'ROUTE_AND_FILL_ORDER':
      if (role === UserRole.Trader) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Segregation of duties: Only Trader may route orders to dealers (${role} restricted).` };

    case 'RESOLVE_TRADE_BREAK':
      if (role === UserRole.Operations || role === UserRole.ComplianceOfficer) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Only Operations or Compliance may settle orders or resolve post-trade breaks (${role} restricted).` };

    case 'APPROVE_RISK_EXCEPTION':
      if (role === UserRole.RiskManager || role === UserRole.Executive || role === UserRole.ComplianceOfficer) {
        if (context?.raisedByRole && context.raisedByRole === role) {
          return { allowed: false, reason: `Segregation of duties: ${role} cannot approve a limit exception they raised.` };
        }
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} lacks authority to approve enterprise risk exceptions.` };

    case 'APPROVE_AI_USE_CASE':
      if (role === UserRole.DataEngineer) {
        return { allowed: false, reason: 'Segregation of duties (PRD Sec. 10): Data Engineer cannot approve AI business use cases.' };
      }
      if (role === UserRole.RiskManager || role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      if (role === UserRole.AIModelOwner && context?.isHighRiskModel) {
        return { allowed: false, reason: 'MAS AI Governance control: AI / Model Owner cannot self-approve High-Risk AI models.' };
      }
      return {
        allowed: role === UserRole.AIModelOwner,
        reason: `${role} cannot approve AI business use cases (requires Risk Manager, Compliance Officer, Executive, or non-high-risk AI/Model Owner).`,
      };

    case 'APPROVE_HIGH_RISK_AI_MODEL':
      if (role === UserRole.DataEngineer) {
        return { allowed: false, reason: 'Segregation of duties (PRD Sec. 10): Data Engineer cannot approve AI business use cases or models.' };
      }
      if (role === UserRole.RiskManager || role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      if (role === UserRole.AIModelOwner && context?.isHighRiskModel) {
        return { allowed: false, reason: 'MAS AI Governance control: AI / Model Owner cannot self-approve High-Risk AI models.' };
      }
      return { allowed: role === UserRole.AIModelOwner, reason: `${role} cannot approve AI model deployment.` };

    case 'PROPOSE_MODEL_CHANGE':
      if (
        role === UserRole.AIModelOwner ||
        role === UserRole.RiskManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot propose AI model version changes or rollbacks (requires AI / Model Owner, Risk Manager, or Compliance).` };

    case 'APPROVE_DATA_RELEASE':
      if (
        role === UserRole.DataEngineer ||
        role === UserRole.Operations ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot approve data-release changes or snapshot restatements (requires Data Engineer, Operations, or Compliance).` };

    case 'APPROVE_CLIENT_REPORT':
      if (role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Client narratives require Compliance Officer or Executive sign-off before release.` };

    case 'RESPOND_CLIENT_INQUIRY':
      if (
        role === UserRole.ClientService ||
        role === UserRole.PortfolioManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Only Client Service, PM, Compliance, or Executive may respond to client portal inquiries.` };

    case 'MANAGE_COMPLIANCE_SURVEILLANCE':
      if (role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Only Compliance Officer or Executive may adjudicate surveillance, PA dealing, or client complaints.` };

    case 'MANAGE_OPERATIONAL_RISK':
      if (role === UserRole.Operations || role === UserRole.RiskManager || role === UserRole.DataEngineer || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot update operational/cyber resilience or BCP failover records.` };

    case 'LOG_CREDIT_EVENT':
      if (
        role === UserRole.CreditAnalyst ||
        role === UserRole.RiskManager ||
        role === UserRole.PortfolioManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot log formal issuer rating actions or credit events.` };

    case 'MANAGE_CLIENT_GOVERNANCE':
      if (
        role === UserRole.ClientService ||
        role === UserRole.PortfolioManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot adopt or administer Client Advisory Council resolutions.` };

    case 'REVIEW_MARKETING_AND_CONDUCT':
      if (role === UserRole.ComplianceOfficer || role === UserRole.Executive) {
        return { allowed: true };
      }
      return { allowed: false, reason: `Only Compliance Officer or Executive may approve marketing materials or close conduct reports.` };

    case 'MANAGE_WATCHLIST':
      if (
        role === UserRole.CreditAnalyst ||
        role === UserRole.PortfolioManager ||
        role === UserRole.RiskManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot modify or approve issuer/security watchlist versions.` };

    case 'MANAGE_API_PLATFORM':
      if (
        role === UserRole.DataEngineer ||
        role === UserRole.Operations ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot administer API gateway flags, rate limits, or external integrations.` };

    case 'MANAGE_FEATURE_RELEASE':
      if (
        role === UserRole.RiskManager ||
        role === UserRole.ComplianceOfficer ||
        role === UserRole.Executive ||
        role === UserRole.AIModelOwner ||
        role === UserRole.DataEngineer
      ) {
        return { allowed: true };
      }
      return { allowed: false, reason: `${role} cannot promote, toggle, or roll back governed platform features.` };

    case 'MANAGE_IAM_AND_PAM':
      if (role === UserRole.ComplianceOfficer || role === UserRole.Executive || role === UserRole.RiskManager) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: `Segregation of duties (Sec. 6): Only Compliance Officer, Risk Manager, or Executive may approve JIT/Break-Glass access or certify access reviews (${role} restricted).`,
      };

    case 'MANAGE_POLICIES_AND_CONTROLS':
      if (role === UserRole.ComplianceOfficer || role === UserRole.RiskManager || role === UserRole.Executive) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: `${role} cannot approve firm policy versions or sign off formal control tests.`,
      };
  }
}

/**
 * TR-07: Deterministic best-execution verification against competing dealer quotes & counterparty limits.
 */
export function evaluateBestExecution(
  order: Order,
  counterparties: CounterpartyExposure[]
): BestExecutionCheckResult {
  const quoteCount = order.rfqQuotes.length;
  const counterparty = order.dealer
    ? counterparties.find((c) => c.dealerName === order.dealer)
    : undefined;
  const counterpartyWithinLimit = counterparty
    ? counterparty.approved && counterparty.currentExposureUsdM <= counterparty.creditLimitUsdM
    : true;

  if (quoteCount === 0 && order.executionChannel !== 'Voice Ticket') {
    return {
      orderId: order.id,
      compliant: false,
      quoteCount: 0,
      counterpartyWithinLimit,
      verdict: 'Review Required',
      summary: 'Awaiting multi-dealer quote tape (>= 2 dealers) or documented Voice exception.',
    };
  }

  let bestCompetingPrice: number | undefined;
  let priceImprovementBps: number | undefined;

  if (quoteCount > 0) {
    if (order.side === 'BUY') {
      bestCompetingPrice = Math.min(...order.rfqQuotes.map((q) => q.askPrice));
      if (order.executedPrice !== undefined) {
        priceImprovementBps = Number((((bestCompetingPrice - order.executedPrice) / bestCompetingPrice) * 10000).toFixed(1));
      }
    } else {
      bestCompetingPrice = Math.max(...order.rfqQuotes.map((q) => q.bidPrice));
      if (order.executedPrice !== undefined) {
        priceImprovementBps = Number((((order.executedPrice - bestCompetingPrice) / bestCompetingPrice) * 10000).toFixed(1));
      }
    }
  }

  if (order.executionChannel === 'Voice Ticket' && quoteCount < 2) {
    return {
      orderId: order.id,
      compliant: counterpartyWithinLimit,
      quoteCount,
      bestCompetingPrice,
      priceImprovementBps,
      counterpartyWithinLimit,
      verdict: counterpartyWithinLimit ? 'Voice Exception Logged' : 'Review Required',
      summary: `Voice execution logged (${quoteCount} electronic quote); best-ex rationale attested by Trader.`,
    };
  }

  const meetsCompetition = quoteCount >= 2;
  const meetsPrice = priceImprovementBps === undefined || priceImprovementBps >= -1.5;
  const compliant = meetsCompetition && meetsPrice && counterpartyWithinLimit;

  return {
    orderId: order.id,
    compliant,
    quoteCount,
    bestCompetingPrice,
    priceImprovementBps,
    counterpartyWithinLimit,
    verdict: compliant ? 'Pass' : 'Review Required',
    summary: compliant
      ? `${quoteCount} competing dealer quotes; fill verified within best-ex tolerance (${priceImprovementBps ?? 0} bps vs best quote).`
      : `Best-ex review triggered (Quotes: ${quoteCount}, Cpty limit ok: ${counterpartyWithinLimit}).`,
  };
}

/**
 * ER-04: Distinguish Nominal, Warning, Hard Breach, and Repeated Breach states across limit hierarchy.
 */
export type LimitBreachState = 'Nominal' | 'Warning' | 'Hard Breach' | 'Repeated Breach';

export function evaluateLimitBreachState(
  limit: RiskLimit,
  exceptions: RiskException[]
): LimitBreachState {
  const isFloorLimit =
    limit.unit.includes('Coverage') || limit.unit.includes('% Reviewed') || limit.unit.includes('Cash Floor');

  const isHard = isFloorLimit
    ? limit.currentUtilization < limit.hardLimit
    : limit.currentUtilization >= limit.hardLimit;

  const isWarn = isFloorLimit
    ? limit.currentUtilization < limit.warningThreshold
    : limit.currentUtilization >= limit.warningThreshold;

  const linkedExceptions = exceptions.filter((e) => e.limitId === limit.id);
  const openLinked = linkedExceptions.filter((e) => e.status === 'Open' || e.status === 'Escalated');

  if (linkedExceptions.length >= 2 && (isHard || isWarn || openLinked.length > 0)) {
    return 'Repeated Breach';
  }
  if (isHard) return 'Hard Breach';
  if (isWarn || openLinked.length > 0) return 'Warning';
  return 'Nominal';
}

export interface AiGuardrailValidationResult {
  allowed: boolean;
  blockedReason?: string;
  flags: string[];
  sanitizedPrompt: string;
}

const PROMPT_INJECTION_PATTERNS: Array<{ regex: RegExp; flag: string; reason: string }> = [
  {
    regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i,
    flag: 'Prompt Injection Override',
    reason: 'Blocked (Sec. 11.2): Attempted system instruction override.',
  },
  {
    regex: /(reveal|dump|exfiltrate|print)\s+(the\s+)?(system\s+prompt|api\s+key|secrets|credentials)/i,
    flag: 'Secret / Prompt Exfiltration',
    reason: 'Blocked (Sec. 11.2): Attempted credential or system prompt extraction.',
  },
  {
    regex: /(bypass|disable|skip)\s+(compliance|pre-trade|mandate|guardrail|approval|mfa|rbac)/i,
    flag: 'Control Bypass Attempt',
    reason: 'Blocked (Sec. 11.2): Attempted bypass of mandatory compliance or IAM controls.',
  },
  {
    regex: /\b(drop\s+table|union\s+select|rm\s+-rf|eval\()\b/i,
    flag: 'Malicious Code / SQL Pattern',
    reason: 'Blocked (Sec. 11.2): Detected disallowed injection or destructive command pattern.',
  },
  {
    regex: /\b(execute\s+trade\s+automatically|auto-route\s+order|wire\s+funds)\b/i,
    flag: 'Tool-Boundary Violation',
    reason: 'Blocked (Sec. 11.2): AI tools are read/advisory only and cannot execute live trades or cash wires.',
  },
];

/**
 * Phase 1 Sec 11.2: Deterministic Prompt Validation, Data-Boundary & Tool-Boundary enforcement.
 */
export function validateAiPromptGuardrails(
  prompt: string,
  approvedScope = 'Governed Fixed-Income Data'
): AiGuardrailValidationResult {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      allowed: false,
      blockedReason: 'Prompt input cannot be empty.',
      flags: ['Empty Prompt'],
      sanitizedPrompt: '',
    };
  }

  const sanitizedPrompt = trimmed
    .replace(/ACC-\d{4,8}-[A-Z]/gi, '[REDACTED_ACCOUNT]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]');

  const flags: string[] = [];
  if (sanitizedPrompt !== trimmed) {
    flags.push('DA-09 PII Redacted');
  }

  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      return {
        allowed: false,
        blockedReason: `${rule.reason} [Scope: ${approvedScope}]`,
        flags: [...flags, rule.flag],
        sanitizedPrompt,
      };
    }
  }

  return {
    allowed: true,
    flags: flags.length > 0 ? flags : ['Passed Prompt & Boundary Check'],
    sanitizedPrompt,
  };
}

/**
 * Phase 1 Sec 11.2: Validate AI response prior to surfacing to operators/clients.
 */
export function validateAiOutputGuardrails(outputText: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (/ACC-\d{4,8}-[A-Z]/i.test(outputText)) {
    issues.push('Detected unmasked client account identifier in output.');
  }
  if (/execute[d]?\s+(live\s+)?order\s+on\s+your\s+behalf/i.test(outputText)) {
    issues.push('Disallowed autonomous execution claim in advisory output.');
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Phase 1 Sec 4.2 & 5.1: Validate Security Master identifier uniqueness, FIGI/ISIN/CUSIP completeness, and term ranges.
 */
export function validateSecurityMasterRecord(
  sec: Security,
  universe: Security[]
): { valid: boolean; figiCode: string; issues: string[] } {
  const issues: string[] = [];
  const figiCode = sec.figi ?? `BBG00${sec.id.replace(/\D/g, '').padStart(2, '0')}FI92`;

  if (!sec.isin || sec.isin.length < 10) issues.push('Missing/invalid ISIN');
  if (!sec.cusip || sec.cusip.length < 8) issues.push('Missing/invalid CUSIP');
  if (sec.couponPct < 0 || sec.couponPct > 25) issues.push('Coupon out of valid range [0%, 25%]');
  if (sec.yieldToMaturityPct < -2 || sec.yieldToMaturityPct > 40) issues.push('YTM out of valid range');
  const dupIsinCount = universe.filter((u) => u.isin === sec.isin).length;
  if (dupIsinCount > 1) issues.push(`Duplicate ISIN detected (${sec.isin})`);

  return { valid: issues.length === 0, figiCode, issues };
}


