import {
  Mandate,
  Portfolio,
  PortfolioMetrics,
  Position,
  Security,
} from './types';
import { calculatePositionMarketValue, RATING_SCORE_MAP } from './analytics';

export interface ClientHoldingRow {
  securityId: string;
  issuerId: string;
  isin: string;
  description: string;
  issuerName: string;
  sector: Security['sector'];
  rating: Security['rating'];
  maturityDate: string;
  parUsdM: number;
  marketValueUsdM: number;
  weightPct: number;
  couponPct: number;
  annualIncomeUsdM: number;
  yieldToMaturityPct: number;
  oasBps: number;
  effectiveDuration: number;
  liquidityScore: number;
  liquidityTier: 'High (T+1)' | 'Standard (T+2–5)' | 'Selective (>5d)';
}

export interface CouponQuarterBucket {
  quarterLabel: string;
  couponIncomeUsdM: number;
  tBillIncomeUsdM: number;
  totalIncomeUsdM: number;
}

export interface CustomerMandateStandingItem {
  ruleLabel: string;
  mandateLimit: string;
  currentValue: string;
  standing: 'In Compliance' | 'Watch' | 'Action Required';
}

export function buildClientHoldingsRows(
  portfolio: Portfolio,
  positions: Position[],
  securities: Security[]
): ClientHoldingRow[] {
  const secMap = new Map(securities.map((s) => [s.id, s]));
  const portPositions = positions.filter((p) => p.portfolioId === portfolio.id && p.parUsdM > 0);

  let investedMv = 0;
  const computed: Array<{ pos: Position; sec: Security; mv: number }> = [];

  for (const pos of portPositions) {
    const sec = secMap.get(pos.securityId);
    if (!sec) continue;
    const mv = calculatePositionMarketValue(pos, sec);
    investedMv += mv;
    computed.push({ pos, sec, mv });
  }

  const totalNav = Math.max(0.01, investedMv + portfolio.cashUsdM);

  return computed
    .map(({ pos, sec, mv }) => {
      const liquidityTier: ClientHoldingRow['liquidityTier'] =
        sec.liquidityScore >= 85
          ? 'High (T+1)'
          : sec.liquidityScore >= 65
            ? 'Standard (T+2–5)'
            : 'Selective (>5d)';
      return {
        securityId: sec.id,
        issuerId: sec.issuerId,
        isin: sec.isin,
        description: sec.description,
        issuerName: sec.issuerName,
        sector: sec.sector,
        rating: sec.rating,
        maturityDate: sec.maturityDate,
        parUsdM: Number(pos.parUsdM.toFixed(2)),
        marketValueUsdM: Number(mv.toFixed(2)),
        weightPct: Number(((mv / totalNav) * 100).toFixed(2)),
        couponPct: sec.couponPct,
        annualIncomeUsdM: Number(((pos.parUsdM * sec.couponPct) / 100).toFixed(3)),
        yieldToMaturityPct: sec.yieldToMaturityPct,
        oasBps: sec.oasBps,
        effectiveDuration: sec.effectiveDuration,
        liquidityScore: sec.liquidityScore,
        liquidityTier,
      };
    })
    .sort((a, b) => b.marketValueUsdM - a.marketValueUsdM);
}

export function buildCouponSchedule(
  portfolio: Portfolio,
  positions: Position[],
  securities: Security[]
): CouponQuarterBucket[] {
  const rows = buildClientHoldingsRows(portfolio, positions, securities);
  const annualBondCoupon = rows.reduce((sum, r) => sum + r.annualIncomeUsdM, 0);
  const annualCashIncome = (portfolio.cashUsdM * 4.35) / 100;

  // Semi-annual / monthly MBS bond coupon distribution modeled across the next 4 quarters
  const qWeights = [0.24, 0.26, 0.24, 0.26];
  const labels = ['Q1 2027', 'Q2 2027', 'Q3 2027', 'Q4 2027'];

  return labels.map((quarterLabel, idx) => {
    const couponIncomeUsdM = Number((annualBondCoupon * qWeights[idx]).toFixed(2));
    const tBillIncomeUsdM = Number((annualCashIncome / 4).toFixed(2));
    return {
      quarterLabel,
      couponIncomeUsdM,
      tBillIncomeUsdM,
      totalIncomeUsdM: Number((couponIncomeUsdM + tBillIncomeUsdM).toFixed(2)),
    };
  });
}

export function evaluateCustomerMandateStanding(
  metrics: PortfolioMetrics,
  mandate: Mandate
): CustomerMandateStandingItem[] {
  const r = mandate.rules;
  const corpConc = metrics.issuerConcentrations.filter(
    (c) => c.issuerId !== 'iss-01' && c.issuerId !== 'iss-02' && c.issuerId !== 'iss-07'
  );
  const peakCorp = corpConc[0]?.weightPct ?? 0;
  const avgScore = metrics.avgRatingScore;
  const minAvgScore = RATING_SCORE_MAP[r.minAvgRating];

  const durationStanding: CustomerMandateStandingItem['standing'] =
    metrics.effectiveDuration < r.durationMinYears || metrics.effectiveDuration > r.durationMaxYears
      ? 'Action Required'
      : Math.abs(metrics.effectiveDuration - r.targetDurationYears) > 0.75
        ? 'Watch'
        : 'In Compliance';

  const issuerStanding: CustomerMandateStandingItem['standing'] =
    peakCorp > r.maxSingleIssuerPct
      ? 'Action Required'
      : peakCorp >= r.maxSingleIssuerPct * 0.85
        ? 'Watch'
        : 'In Compliance';

  const hyStanding: CustomerMandateStandingItem['standing'] =
    metrics.highYieldPct > r.maxHighYieldPct
      ? 'Action Required'
      : metrics.highYieldPct >= r.maxHighYieldPct * 0.85
        ? 'Watch'
        : 'In Compliance';

  return [
    {
      ruleLabel: 'Portfolio Duration Band',
      mandateLimit: `${r.durationMinYears.toFixed(1)}–${r.durationMaxYears.toFixed(1)} yrs (Target ${r.targetDurationYears.toFixed(2)}y)`,
      currentValue: `${metrics.effectiveDuration.toFixed(2)} yrs`,
      standing: durationStanding,
    },
    {
      ruleLabel: 'Minimum Average Credit Quality',
      mandateLimit: `>= ${r.minAvgRating}`,
      currentValue: metrics.avgRatingLabel,
      standing: avgScore <= minAvgScore ? 'In Compliance' : 'Action Required',
    },
    {
      ruleLabel: 'High-Yield Allocation Cap',
      mandateLimit: `<= ${r.maxHighYieldPct.toFixed(1)}% NAV`,
      currentValue: `${metrics.highYieldPct.toFixed(2)}% NAV`,
      standing: hyStanding,
    },
    {
      ruleLabel: 'Peak Corporate Issuer Concentration',
      mandateLimit: `<= ${r.maxSingleIssuerPct.toFixed(1)}% NAV`,
      currentValue: `${peakCorp.toFixed(2)}% NAV`,
      standing: issuerStanding,
    },
    {
      ruleLabel: 'Sovereign & Treasury Floor',
      mandateLimit: `>= ${r.minSovereignTreasuryPct.toFixed(0)}% NAV`,
      currentValue: `${metrics.sovereignTreasuryPct.toFixed(1)}% NAV`,
      standing: metrics.sovereignTreasuryPct >= r.minSovereignTreasuryPct ? 'In Compliance' : 'Action Required',
    },
    {
      ruleLabel: 'Minimum Cash Liquidity Buffer',
      mandateLimit: `>= ${r.minCashFloorPct.toFixed(1)}% NAV`,
      currentValue: `${metrics.cashPct.toFixed(2)}% NAV`,
      standing: metrics.cashPct >= r.minCashFloorPct ? 'In Compliance' : 'Action Required',
    },
    {
      ruleLabel: 'Active Tracking Error Budget',
      mandateLimit: `<= ${r.trackingErrorBudgetBps} bps`,
      currentValue: `${metrics.trackingErrorBps} bps`,
      standing:
        metrics.trackingErrorBps > r.trackingErrorBudgetBps
          ? 'Action Required'
          : metrics.trackingErrorBps >= r.trackingErrorBudgetBps * 0.85
            ? 'Watch'
            : 'In Compliance',
    },
  ];
}
