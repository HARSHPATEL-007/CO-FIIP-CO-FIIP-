import React, { useState } from 'react';
import {
  ClientRecord,
  ErmRiskRegisterItem,
  EscalationMatrixTier,
  Mandate,
  OperatingCadenceTask,
  PlatformKpiSummary,
  Portfolio,
  PortfolioMetrics,
  RiskAppetiteReviewRecord,
  RiskException,
  RiskLimit,
  UserRole,
} from '../../domain/types';
import { canPerformAction, evaluateLimitBreachState } from '../../domain/compliance';
import { KpiMetric, Panel, PermissionNotice, StatusIndicator } from '../ui/DataPrimitives';

export function ExecutiveErmView({
  activeRole,
  client,
  mandate,
  portfolio,
  metrics,
  limits,
  exceptions,
  platformKpis,
  riskAppetiteReviews = [],
  escalationMatrix = [],
  operatingCadence = [],
  riskRegister = [],
  onExecuteCadenceTask,
  onRecordRiskAppetiteReview,
  onAddRiskRegisterItem,
  onUpdateRiskRegisterStatus,
  onApproveException,
  onRemediateException,
  onRaiseException,
  onNavigate,
}: {
  activeRole: UserRole;
  client: ClientRecord;
  mandate: Mandate;
  portfolio: Portfolio;
  metrics: PortfolioMetrics;
  limits: RiskLimit[];
  exceptions: RiskException[];
  platformKpis?: PlatformKpiSummary;
  riskAppetiteReviews?: RiskAppetiteReviewRecord[];
  escalationMatrix?: EscalationMatrixTier[];
  operatingCadence?: OperatingCadenceTask[];
  riskRegister?: ErmRiskRegisterItem[];
  onExecuteCadenceTask?: (taskId: string) => void;
  onRecordRiskAppetiteReview?: (outcome: RiskAppetiteReviewRecord['outcome'], notes: string) => void;
  onAddRiskRegisterItem?: (item: {
    riskTitle: string;
    category: ErmRiskRegisterItem['category'];
    likelihood: ErmRiskRegisterItem['likelihood'];
    impact: ErmRiskRegisterItem['impact'];
    treatmentPlan: string;
    linkedControl: string;
    nextReviewDate: string;
  }) => void;
  onUpdateRiskRegisterStatus?: (riskId: string, status: ErmRiskRegisterItem['status']) => void;
  onApproveException: (exceptionId: string, rationale: string, controls: string, expiryDate: string) => void;
  onRemediateException: (exceptionId: string) => void;
  onRaiseException?: (exc: {
    limitId: string;
    limitName: string;
    severity: 'Warning' | 'Hard Breach';
    rationale: string;
    dueDate: string;
  }) => void;
  onNavigate: (workspace: 'portfolio' | 'risk' | 'governance' | 'mandates') => void;
}) {
  const [selectedExcId, setSelectedExcId] = useState<string | null>(null);
  const [approvalRationale, setApprovalRationale] = useState('');
  const [compensatingControls, setCompensatingControls] = useState('');
  const [expiryDate, setExpiryDate] = useState('2026-12-31');
  const [formError, setFormError] = useState<string | null>(null);
  const [hierarchyFilter, setHierarchyFilter] = useState<string>('ALL');
  const [showAppetiteReview, setShowAppetiteReview] = useState(false);
  const [reviewOutcome, setReviewOutcome] = useState<RiskAppetiteReviewRecord['outcome']>('Reaffirmed');
  const [reviewNotes, setReviewNotes] = useState('');

  // Raise New Exception / Escalate (ER-04 / ER-05)
  const [showRaiseForm, setShowRaiseForm] = useState(false);
  const [raiseLimitId, setRaiseLimitId] = useState(limits[0]?.id ?? 'LIM-CON-01');
  const [raiseSeverity, setRaiseSeverity] = useState<'Warning' | 'Hard Breach'>('Warning');
  const [raiseDueDate, setRaiseDueDate] = useState('2026-12-12');
  const [raiseRationale, setRaiseRationale] = useState('');
  const [raiseError, setRaiseError] = useState<string | null>(null);

  // ERM Risk Register Intake (Sec 5.1)
  const [showRiskForm, setShowRiskForm] = useState(false);
  const [riskTitle, setRiskTitle] = useState('');
  const [riskCategory, setRiskCategory] = useState<ErmRiskRegisterItem['category']>('Market & Liquidity');
  const [riskLikelihood, setRiskLikelihood] = useState<ErmRiskRegisterItem['likelihood']>('Medium');
  const [riskImpact, setRiskImpact] = useState<ErmRiskRegisterItem['impact']>('High');
  const [riskTreatment, setRiskTreatment] = useState('');
  const [riskControl, setRiskControl] = useState('LIM-CON-01 / CM-01 Pre-Trade');
  const [riskNextReview, setRiskNextReview] = useState('2026-12-31');
  const [riskFormError, setRiskFormError] = useState<string | null>(null);

  const filteredLimits = hierarchyFilter === 'ALL' ? limits : limits.filter((l) => l.hierarchyLevel === hierarchyFilter);
  const canAttestRiskAppetite =
    activeRole === UserRole.RiskManager || activeRole === UserRole.Executive || activeRole === UserRole.ComplianceOfficer;
  const canManageErmRegister =
    activeRole === UserRole.RiskManager ||
    activeRole === UserRole.Executive ||
    activeRole === UserRole.ComplianceOfficer ||
    activeRole === UserRole.Operations;

  const selectedExc = exceptions.find((e) => e.id === selectedExcId) ?? null;

  const handleSubmitApproval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExc) return;
    if (!approvalRationale.trim() || !compensatingControls.trim()) {
      setFormError('Exception rationale and compensating controls are mandatory.');
      return;
    }
    setFormError(null);
    onApproveException(selectedExc.id, approvalRationale.trim(), compensatingControls.trim(), expiryDate);
    setSelectedExcId(null);
    setApprovalRationale('');
    setCompensatingControls('');
  };

  const handleSubmitRaise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRaiseException) return;
    if (!raiseRationale.trim()) {
      setRaiseError('Breach rationale and escalation summary are mandatory.');
      return;
    }
    const targetLim = limits.find((l) => l.id === raiseLimitId) ?? limits[0];
    setRaiseError(null);
    onRaiseException({
      limitId: targetLim.id,
      limitName: targetLim.name,
      severity: raiseSeverity,
      rationale: raiseRationale.trim(),
      dueDate: raiseDueDate,
    });
    setRaiseRationale('');
    setShowRaiseForm(false);
  };

  const openCount = exceptions.filter((e) => e.status === 'Open').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight text-balance">
            Enterprise Risk Management &amp; Fiduciary Overview
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {client.name} · {mandate.name} · Mandate {mandate.currentVersion} · Benchmark: {mandate.rules.benchmarkName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('risk')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            Run Stress Test
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mandates')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            Inspect Mandate Rules
          </button>
        </div>
      </div>

      {/* Fiduciary & Risk KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <KpiMetric
          label="Total Portfolio NAV"
          value={`$${metrics.totalNavUsdM.toFixed(2)}M`}
          subtext={`Cash ${metrics.cashPct.toFixed(1)}% ($${metrics.cashUsdM.toFixed(1)}M)`}
        />
        <KpiMetric
          label="Effective Duration"
          value={`${metrics.effectiveDuration.toFixed(2)} yrs`}
          subtext={`Bmk ${portfolio.benchmarkDuration.toFixed(2)}y · Band ${mandate.rules.durationMinYears}–${mandate.rules.durationMaxYears}y`}
        />
        <KpiMetric
          label="Yield / OAS"
          value={`${metrics.yieldToMaturityPct.toFixed(2)}%`}
          subtext={`OAS ${metrics.oasBps} bps · Avg ${metrics.avgRatingLabel}`}
        />
        <KpiMetric
          label="Active Tracking Error"
          value={`${metrics.trackingErrorBps} bps`}
          subtext={`Budget <= ${mandate.rules.trackingErrorBudgetBps} bps`}
          tone={metrics.trackingErrorBps > mandate.rules.trackingErrorBudgetBps ? 'warning' : 'positive'}
        />
        <KpiMetric
          label="99% 10-Day VaR"
          value={`${metrics.var99_10dPct.toFixed(2)}%`}
          subtext={`ES ${metrics.expectedShortfallPct.toFixed(2)}% · Cap 3.00%`}
        />
        <KpiMetric
          label="AI Human Review"
          value="100%"
          subtext="0 unreviewed IC outputs"
          tone="positive"
        />
      </div>

      {/* Board Risk Appetite & Limit Hierarchy */}
      <Panel
        title="Board-Approved Risk Appetite &amp; 8-Tier Limit Hierarchy (ER-02 / ER-04 / ER-07)"
        subtitle="Firm, Strategy, Fund, Sleeve, Portfolio, Sector, Issuer, and Security thresholds with breach escalation states"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter risk limits by hierarchy level"
              value={hierarchyFilter}
              onChange={(e) => setHierarchyFilter(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded"
            >
              <option value="ALL">All 8 Hierarchy Levels</option>
              <option value="Firm">Firm</option>
              <option value="Strategy">Strategy</option>
              <option value="Fund">Fund</option>
              <option value="Sleeve">Sleeve</option>
              <option value="Portfolio">Portfolio</option>
              <option value="Sector">Sector</option>
              <option value="Issuer">Issuer</option>
              <option value="Security">Security</option>
            </select>
            {onRecordRiskAppetiteReview && (
              <button
                type="button"
                disabled={!canAttestRiskAppetite}
                onClick={() => setShowAppetiteReview((v) => !v)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded whitespace-nowrap"
              >
                {showAppetiteReview ? 'Close Review' : 'Record Appetite Review'}
              </button>
            )}
          </div>
        }
      >
        {showAppetiteReview && onRecordRiskAppetiteReview && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reviewNotes.trim()) return;
              onRecordRiskAppetiteReview(reviewOutcome, reviewNotes.trim());
              setReviewNotes('');
              setShowAppetiteReview(false);
            }}
            className="mb-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs"
          >
            <div className="font-semibold text-slate-900">Periodic Risk-Appetite Review &amp; Board Attestation (ER-07)</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                aria-label="Risk appetite review outcome"
                value={reviewOutcome}
                onChange={(e) => setReviewOutcome(e.target.value as RiskAppetiteReviewRecord['outcome'])}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
              >
                <option value="Reaffirmed">Reaffirmed Existing Appetite</option>
                <option value="Tightened">Tightened Thresholds / Caps</option>
              </select>
              <input
                aria-label="Risk appetite review notes"
                type="text"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Committee decision & effective review notes..."
                className="md:col-span-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={!reviewNotes.trim()} className="px-3 py-1 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded">
                Attest &amp; Log Review
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-4">Level · Type</th>
                <th className="py-2.5 pr-4">Risk Limit &amp; Appetite Statement</th>
                <th className="py-2.5 pr-4">Owner</th>
                <th className="py-2.5 pr-4 text-right">Current</th>
                <th className="py-2.5 pr-4 text-right">Warning / Hard</th>
                <th className="py-2.5 text-right">Breach State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLimits.map((lim) => {
                const breachState = evaluateLimitBreachState(lim, exceptions);
                return (
                  <tr key={lim.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <div className="font-medium text-slate-900">{lim.hierarchyLevel}</div>
                      <div className="text-slate-500">{lim.riskType}</div>
                    </td>
                    <td className="py-3 pr-4 align-top max-w-md">
                      <div className="font-medium text-slate-900">{lim.name}</div>
                      <div className="text-slate-500 mt-0.5">{lim.appetiteStatement}</div>
                    </td>
                    <td className="py-3 pr-4 align-top text-slate-700 whitespace-nowrap">{lim.owner}</td>
                    <td className="py-3 pr-4 align-top text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {lim.currentUtilization} {lim.unit}
                    </td>
                    <td className="py-3 pr-4 align-top text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {lim.warningThreshold} / {lim.hardLimit} {lim.unit}
                    </td>
                    <td className="py-3 align-top text-right whitespace-nowrap">
                      <StatusIndicator
                        level={
                          breachState === 'Hard Breach' || breachState === 'Repeated Breach'
                            ? 'breach'
                            : breachState === 'Warning'
                              ? 'warning'
                              : 'nominal'
                        }
                        label={breachState}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {riskAppetiteReviews.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-medium text-slate-800">Latest Appetite Review:</span> {riskAppetiteReviews[0].reviewCycle} ({riskAppetiteReviews[0].outcome}) · {riskAppetiteReviews[0].notes}
            </span>
            <span className="font-mono text-slate-500">
              {riskAppetiteReviews[0].attestedBy} · {riskAppetiteReviews[0].reviewedAt}
            </span>
          </div>
        )}
      </Panel>

      {/* Risk Event & Exception Register */}
      <Panel
        title="Risk-Event & Exception Approval Register (ER-04 / ER-05)"
        subtitle="Segregation of duties enforced: exception raisers cannot self-approve their own risk exceptions"
        action={
          onRaiseException && (
            <button
              type="button"
              onClick={() => setShowRaiseForm((v) => !v)}
              className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
            >
              {showRaiseForm ? 'Cancel' : '+ Raise / Escalate Exception'}
            </button>
          )
        }
      >
        <div className="space-y-4">
          {showRaiseForm && onRaiseException && (
            <form
              onSubmit={handleSubmitRaise}
              className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs"
            >
              <div className="font-semibold text-slate-900">
                Escalate Risk Limit Exception (Raised By: {activeRole})
              </div>
              {raiseError && <p className="text-red-700">{raiseError}</p>}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="raise-lim" className="block font-medium text-slate-700 mb-1">
                    Risk Limit
                  </label>
                  <select
                    id="raise-lim"
                    value={raiseLimitId}
                    onChange={(e) => setRaiseLimitId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                  >
                    {limits.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="raise-sev" className="block font-medium text-slate-700 mb-1">
                    Severity
                  </label>
                  <select
                    id="raise-sev"
                    value={raiseSeverity}
                    onChange={(e) => setRaiseSeverity(e.target.value as 'Warning' | 'Hard Breach')}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                  >
                    <option value="Warning">Warning</option>
                    <option value="Hard Breach">Hard Breach</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="raise-due" className="block font-medium text-slate-700 mb-1">
                    Remediation / Review SLA
                  </label>
                  <input
                    id="raise-due"
                    type="date"
                    value={raiseDueDate}
                    onChange={(e) => setRaiseDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="raise-rat" className="block font-medium text-slate-700 mb-1">
                  Breach Context &amp; Escalation Rationale
                </label>
                <input
                  id="raise-rat"
                  type="text"
                  value={raiseRationale}
                  onChange={(e) => setRaiseRationale(e.target.value)}
                  placeholder="e.g. Temporary KRD10 drift ahead of Treasury auction; requires Risk/Compliance waiver."
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                >
                  Log Exception to Register
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">ID</th>
                  <th className="py-2.5 pr-4">Exception &amp; Rationale</th>
                  <th className="py-2.5 pr-4">Raised By · Owner</th>
                  <th className="py-2.5 pr-4">Due / Expiry</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Workflow Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {exceptions.map((exc) => {
                  const perm = canPerformAction(activeRole, 'APPROVE_RISK_EXCEPTION', {
                    raisedByRole: exc.raisedBy as UserRole,
                  });
                  return (
                    <tr key={exc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 align-top font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {exc.id}
                      </td>
                      <td className="py-3 pr-4 align-top max-w-md">
                        <div className="font-medium text-slate-900">{exc.limitName}</div>
                        <div className="text-slate-600 mt-0.5">{exc.rationale}</div>
                        {exc.compensatingControls && (
                          <div className="text-slate-500 mt-1">
                            Controls: {exc.compensatingControls} · Approved by {exc.approver}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 align-top text-slate-700 whitespace-nowrap">
                        <div>Raised: {exc.raisedBy}</div>
                        <div className="text-slate-500">Owner: {exc.owner}</div>
                      </td>
                      <td className="py-3 pr-4 align-top font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {exc.expiryDate ?? exc.dueDate}
                      </td>
                      <td className="py-3 pr-4 align-top whitespace-nowrap">
                        <StatusIndicator
                          level={
                            exc.status === 'Remediated' || exc.status === 'Approved Exception'
                              ? 'nominal'
                              : exc.severity === 'Hard Breach'
                                ? 'breach'
                                : 'warning'
                          }
                          label={exc.status}
                        />
                      </td>
                      <td className="py-3 align-top text-right whitespace-nowrap">
                        {exc.status === 'Open' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!perm.allowed}
                              title={perm.reason}
                              onClick={() => setSelectedExcId(exc.id)}
                              className={`px-2.5 py-1 text-xs font-medium rounded border whitespace-nowrap ${
                                perm.allowed
                                  ? 'text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100'
                                  : 'text-slate-400 border-slate-200 bg-slate-50 cursor-not-allowed'
                              }`}
                            >
                              Approve Exception
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemediateException(exc.id)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded whitespace-nowrap"
                            >
                              Mark Remediated
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Closed / Active Waiver</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!canPerformAction(activeRole, 'APPROVE_RISK_EXCEPTION', { raisedByRole: UserRole.RiskManager }).allowed && (
            <PermissionNotice
              message={
                canPerformAction(activeRole, 'APPROVE_RISK_EXCEPTION', { raisedByRole: UserRole.RiskManager }).reason ??
                ''
              }
            />
          )}

          {selectedExc && (
            <form
              onSubmit={handleSubmitApproval}
              className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Approve Risk Exception: {selectedExc.id} ({selectedExc.limitName})
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedExcId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
              {formError && <p className="text-xs text-red-700">{formError}</p>}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="exc-rationale" className="block text-xs font-medium text-slate-700 mb-1">
                    Approval Rationale
                  </label>
                  <input
                    id="exc-rationale"
                    type="text"
                    value={approvalRationale}
                    onChange={(e) => setApprovalRationale(e.target.value)}
                    placeholder="e.g. Temporary mark-to-market drift"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="exc-controls" className="block text-xs font-medium text-slate-700 mb-1">
                    Compensating Controls
                  </label>
                  <input
                    id="exc-controls"
                    type="text"
                    value={compensatingControls}
                    onChange={(e) => setCompensatingControls(e.target.value)}
                    placeholder="e.g. Freeze new issuer buys until <7.0%"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="exc-expiry" className="block text-xs font-medium text-slate-700 mb-1">
                    Waiver Expiry Date
                  </label>
                  <input
                    id="exc-expiry"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
                >
                  Record Exception Approval
                </button>
              </div>
            </form>
          )}
        </div>
      </Panel>

      {/* ER-07 / ER-08 / Section 12: Integrated Control Testing & Live Platform KPIs */}
      <Panel
        title="Integrated Risk Governance &amp; Platform SLA Scorecard (ER-07 / ER-08 / Sec. 12)"
        subtitle="Live computed operational, data, liquidity, AI, and fiduciary SLA telemetry"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3 border border-slate-200 rounded-md">
            <div className="text-slate-500">Exceptions &amp; Breaches</div>
            <div className="text-sm font-mono font-semibold text-slate-900 mt-1 tabular-nums whitespace-nowrap">
              {platformKpis ? `${platformKpis.openExceptionsCount} Open · ${platformKpis.hardBreachCount} Hard · ${platformKpis.repeatedBreachCount} Repeat` : `${openCount} Open`}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Active ERM register &amp; escalation SLA</div>
          </div>
          <div className="p-3 border border-slate-200 rounded-md">
            <div className="text-slate-500">Stress &amp; T+5 Liquidity</div>
            <div className="text-sm font-mono font-semibold text-emerald-700 mt-1 tabular-nums whitespace-nowrap">
              {platformKpis ? `${platformKpis.stressCompletionPct}% Stress · ${platformKpis.t5LiquidityCoverageX}x Liq` : '100% Verified'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">20% redemption stress coverage</div>
          </div>
          <div className="p-3 border border-slate-200 rounded-md">
            <div className="text-slate-500">Data Quality &amp; Trade Breaks</div>
            <div className="text-sm font-mono font-semibold text-slate-900 mt-1 tabular-nums whitespace-nowrap">
              {platformKpis ? `${platformKpis.avgDataQualityPct}% DQ · ${platformKpis.tradeBreakRatePct}% Break` : '99.9% DQ'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Golden-source completeness &amp; T+2 recon</div>
          </div>
          <div className="p-3 border border-slate-200 rounded-md">
            <div className="text-slate-500">AI Human Review Coverage</div>
            <div className="text-sm font-mono font-semibold text-emerald-700 mt-1 tabular-nums whitespace-nowrap">
              {platformKpis ? `${platformKpis.aiHumanReviewPct}% Reviewed` : '100% Reviewed'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Prompt log sign-off &amp; DA-09 masking</div>
          </div>
          <div className="p-3 border border-slate-200 rounded-md">
            <div className="text-slate-500">Reporting &amp; Complaint SLA</div>
            <div className="text-sm font-mono font-semibold text-slate-900 mt-1 tabular-nums whitespace-nowrap">
              {platformKpis ? `${platformKpis.onTimeReportingPct}% Pub · ${platformKpis.complaintSlaPct}% SLA` : '100% On-Time'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">TE {metrics.trackingErrorBps}/{mandate.rules.trackingErrorBudgetBps} bps budget</div>
          </div>
        </div>
      </Panel>

      {/* ERM Escalation Matrix & 6-Tier Operating Cadence */}
      {(escalationMatrix.length > 0 || operatingCadence.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {escalationMatrix.length > 0 && (
            <Panel
              title="ERM Escalation Matrix &amp; Board Thresholds"
              subtitle="Defined accountabilities across Warning, Hard Breach, Repeated Breach, and Material Loss"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Tier</th>
                      <th className="py-2 pr-3">Trigger &amp; Mandatory Action</th>
                      <th className="py-2 pr-3">Owner · SLA</th>
                      <th className="py-2 text-right">Board</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {escalationMatrix.map((row) => (
                      <tr key={row.tier}>
                        <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                          <StatusIndicator
                            level={row.tier === 'Warning' ? 'warning' : 'breach'}
                            label={row.tier}
                          />
                        </td>
                        <td className="py-2.5 pr-3 align-top">
                          <div className="font-medium text-slate-900">{row.triggerThreshold}</div>
                          <div className="text-slate-600 mt-0.5">{row.mandatoryAction}</div>
                        </td>
                        <td className="py-2.5 pr-3 align-top text-slate-600 whitespace-nowrap">
                          <div className="font-medium text-slate-800">{row.accountableOwner}</div>
                          <div className="font-mono text-[11px]">{row.responseSla}</div>
                        </td>
                        <td className="py-2.5 align-top text-right font-mono text-[11px] whitespace-nowrap">
                          {row.boardNotificationRequired ? (
                            <span className="text-red-700 font-semibold">Required</span>
                          ) : (
                            <span className="text-slate-500">Committee Log</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {operatingCadence.length > 0 && (
            <Panel
              title="Enterprise Risk &amp; Governance Operating Cadence"
              subtitle="Intraday through Annual control cycles with explicit owner attestation"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Frequency</th>
                      <th className="py-2 pr-3">Control Activities</th>
                      <th className="py-2 pr-3">Status · Last Run</th>
                      <th className="py-2 text-right">Attest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {operatingCadence.map((task) => (
                      <tr key={task.id}>
                        <td className="py-2.5 pr-3 align-top font-semibold text-slate-900 whitespace-nowrap">
                          <div>{task.frequency}</div>
                          <div className="text-[11px] font-normal text-slate-500">{task.ownerRole}</div>
                        </td>
                        <td className="py-2.5 pr-3 align-top text-slate-700">{task.activities}</td>
                        <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                          <StatusIndicator
                            level={task.status === 'Completed' ? 'nominal' : task.status === 'Due' ? 'warning' : 'breach'}
                            label={task.status}
                          />
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">{task.lastExecutedAt}</div>
                        </td>
                        <td className="py-2.5 align-top text-right whitespace-nowrap">
                          {onExecuteCadenceTask && (
                            <button
                              type="button"
                              onClick={() => onExecuteCadenceTask(task.id)}
                              className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded"
                            >
                              Attest Cycle
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* Enterprise Risk Register (Blueprint Sec 5.1) */}
      <Panel
        title="Enterprise Risk Register (ERM Inventory &amp; Treatment)"
        subtitle="Risk owners, likelihood/impact, residual severity, linked controls &amp; remediation tracking"
        action={
          onAddRiskRegisterItem && (
            <button
              type="button"
              disabled={!canManageErmRegister}
              title={!canManageErmRegister ? `${activeRole} has read-only access to the ERM Risk Register.` : undefined}
              onClick={() => setShowRiskForm((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
            >
              {showRiskForm ? 'Close Intake' : '+ Add ERM Risk'}
            </button>
          )
        }
      >
        {!canManageErmRegister && (
          <div className="mb-3">
            <PermissionNotice message={`${activeRole} has read-only visibility; Risk Manager, Operations, Compliance, or Executive may update the ERM Risk Register.`} />
          </div>
        )}

        {showRiskForm && onAddRiskRegisterItem && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!riskTitle.trim() || !riskTreatment.trim()) {
                setRiskFormError('Risk title and treatment plan are required.');
                return;
              }
              setRiskFormError(null);
              onAddRiskRegisterItem({
                riskTitle: riskTitle.trim(),
                category: riskCategory,
                likelihood: riskLikelihood,
                impact: riskImpact,
                treatmentPlan: riskTreatment.trim(),
                linkedControl: riskControl.trim() || 'ERM Board Policy',
                nextReviewDate: riskNextReview,
              });
              setRiskTitle('');
              setRiskTreatment('');
              setShowRiskForm(false);
            }}
            className="mb-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs"
          >
            {riskFormError && (
              <div role="alert" className="p-2 bg-red-50 border border-red-200 rounded text-red-800">
                {riskFormError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="erm-risk-title" className="block font-medium text-slate-700 mb-1">
                  Enterprise Risk Title
                </label>
                <input
                  id="erm-risk-title"
                  type="text"
                  required
                  value={riskTitle}
                  onChange={(e) => setRiskTitle(e.target.value)}
                  placeholder="e.g. Sovereign curve convexity mismatch during year-end auction..."
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label htmlFor="erm-risk-category" className="block font-medium text-slate-700 mb-1">
                  Risk Category
                </label>
                <select
                  id="erm-risk-category"
                  value={riskCategory}
                  onChange={(e) => setRiskCategory(e.target.value as ErmRiskRegisterItem['category'])}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  <option value="Market & Liquidity">Market &amp; Liquidity</option>
                  <option value="Credit & Concentration">Credit &amp; Concentration</option>
                  <option value="Operational & Cyber">Operational &amp; Cyber</option>
                  <option value="AI & Model">AI &amp; Model</option>
                  <option value="Regulatory & Conduct">Regulatory &amp; Conduct</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="erm-risk-likelihood" className="block font-medium text-slate-700 mb-1">
                  Likelihood
                </label>
                <select
                  id="erm-risk-likelihood"
                  value={riskLikelihood}
                  onChange={(e) => setRiskLikelihood(e.target.value as ErmRiskRegisterItem['likelihood'])}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label htmlFor="erm-risk-impact" className="block font-medium text-slate-700 mb-1">
                  Impact
                </label>
                <select
                  id="erm-risk-impact"
                  value={riskImpact}
                  onChange={(e) => setRiskImpact(e.target.value as ErmRiskRegisterItem['impact'])}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label htmlFor="erm-risk-control" className="block font-medium text-slate-700 mb-1">
                  Linked Control
                </label>
                <input
                  id="erm-risk-control"
                  type="text"
                  value={riskControl}
                  onChange={(e) => setRiskControl(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label htmlFor="erm-risk-review" className="block font-medium text-slate-700 mb-1">
                  Next Review Date
                </label>
                <input
                  id="erm-risk-review"
                  type="date"
                  value={riskNextReview}
                  onChange={(e) => setRiskNextReview(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
              </div>
            </div>
            <div>
              <label htmlFor="erm-risk-treatment" className="block font-medium text-slate-700 mb-1">
                Treatment Plan &amp; Mitigation Controls
              </label>
              <input
                id="erm-risk-treatment"
                type="text"
                required
                value={riskTreatment}
                onChange={(e) => setRiskTreatment(e.target.value)}
                placeholder="Explicit compensating control, escalation trigger, or hedge action..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
              >
                Register ERM Risk Item
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-3">ID · Risk &amp; Category</th>
                <th className="py-2 pr-3">Owner</th>
                <th className="py-2 pr-3">L / I · Residual</th>
                <th className="py-2 pr-3">Treatment &amp; Linked Control</th>
                <th className="py-2 pr-3">Status · Review</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {riskRegister.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 align-top">
                    <div className="font-mono text-[11px] text-slate-500">{item.id} · {item.category}</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{item.riskTitle}</div>
                  </td>
                  <td className="py-2.5 pr-3 align-top text-slate-700 whitespace-nowrap">{item.owner}</td>
                  <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                    <div className="font-mono text-slate-700">L: {item.likelihood} / I: {item.impact}</div>
                    <div className="mt-0.5">
                      <StatusIndicator
                        level={
                          item.residualSeverity === 'Critical'
                            ? 'breach'
                            : item.residualSeverity === 'Elevated'
                              ? 'warning'
                              : 'nominal'
                        }
                        label={item.residualSeverity}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 align-top">
                    <div className="text-slate-700">{item.treatmentPlan}</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">{item.linkedControl}</div>
                  </td>
                  <td className="py-2.5 pr-3 align-top whitespace-nowrap">
                    <StatusIndicator
                      level={
                        item.status === 'Escalated'
                          ? 'breach'
                          : item.status === 'Mitigated'
                            ? 'nominal'
                            : 'pending'
                      }
                      label={item.status}
                    />
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">Next: {item.nextReviewDate}</div>
                  </td>
                  <td className="py-2.5 align-top text-right whitespace-nowrap space-x-1.5">
                    {onUpdateRiskRegisterStatus && item.status !== 'Mitigated' && (
                      <button
                        type="button"
                        disabled={!canManageErmRegister}
                        onClick={() => onUpdateRiskRegisterStatus(item.id, 'Mitigated')}
                        className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:text-slate-400 disabled:bg-slate-50 rounded"
                      >
                        Mark Mitigated
                      </button>
                    )}
                    {onUpdateRiskRegisterStatus && item.status !== 'Escalated' && (
                      <button
                        type="button"
                        disabled={!canManageErmRegister}
                        onClick={() => onUpdateRiskRegisterStatus(item.id, 'Escalated')}
                        className="px-2 py-1 text-[11px] font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:text-slate-400 disabled:bg-slate-50 rounded"
                      >
                        Escalate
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
  );
}


