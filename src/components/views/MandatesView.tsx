import React, { useEffect, useState } from 'react';
import {
  ClientCouncilResolution,
  ClientMandateRequest,
  ClientRecord,
  ConflictsRegisterEntry,
  CreditRating,
  FeeGovernanceBreakdown,
  Issuer,
  Mandate,
  MandateRules,
  ProductShelfItem,
  Security,
  SubPortfolioSleeve,
  SuitabilityProfileInput,
  UserRole,
} from '../../domain/types';
import { evaluateProductSuitability } from '../../domain/analytics';
import { canPerformAction, validateMandateRules } from '../../domain/compliance';
import { Panel, PermissionNotice, StatusIndicator } from '../ui/DataPrimitives';

const RATINGS: CreditRating[] = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'B+'];

export function MandatesView({
  activeRole,
  clients,
  mandates,
  securities,
  issuers = [],
  activeMandateId,
  mandateRequests = [],
  productShelf = [],
  councilResolutions = [],
  conflictsRegister = [],
  feeGovernance = [],
  onVoteCouncilResolution,
  onAdoptCouncilResolution,
  onCreateCouncilResolution,
  onSaveMandateVersion,
  onUpdateClientPreferences,
  onUpdateMandateSleeves,
  onUpdateMandateRequestStatus,
  onCreateClientMandate,
}: {
  activeRole: UserRole;
  clients: ClientRecord[];
  mandates: Mandate[];
  securities: Security[];
  issuers?: Issuer[];
  activeMandateId: string;
  mandateRequests?: ClientMandateRequest[];
  productShelf?: ProductShelfItem[];
  councilResolutions?: ClientCouncilResolution[];
  conflictsRegister?: ConflictsRegisterEntry[];
  feeGovernance?: FeeGovernanceBreakdown[];
  onVoteCouncilResolution?: (resolutionId: string, vote: 'for' | 'against') => void;
  onAdoptCouncilResolution?: (resolutionId: string) => void;
  onCreateCouncilResolution?: (payload: {
    title: string;
    category: ClientCouncilResolution['category'];
    targetScope: string;
    summary: string;
  }) => void;
  onSaveMandateVersion: (mandateId: string, nextRules: MandateRules, changeSummary: string) => void;
  onUpdateClientPreferences?: (clientId: string, reportingPreferences: string) => void;
  onUpdateMandateSleeves?: (mandateId: string, sleeves: SubPortfolioSleeve[]) => void;
  onUpdateMandateRequestStatus?: (
    requestId: string,
    status: ClientMandateRequest['status'],
    reviewNote?: string
  ) => void;
  onCreateClientMandate?: (payload: {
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
  }) => void;
}) {
  const [selectedMandateId, setSelectedMandateId] = useState(activeMandateId);
  const mandate = mandates.find((m) => m.id === selectedMandateId) ?? mandates[0];
  const client = clients.find((c) => c.id === mandate.clientId) ?? clients[0];

  const [draftRules, setDraftRules] = useState<MandateRules>(mandate.rules);
  const [draftSleeves, setDraftSleeves] = useState<SubPortfolioSleeve[]>(mandate.sleeves ?? []);
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [prefDraft, setPrefDraft] = useState(client.reportingPreferences ?? '');
  const [requestNoteMap, setRequestNoteMap] = useState<Record<string, string>>({});
  const [changeSummary, setChangeSummary] = useState('');
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [showNewMandateForm, setShowNewMandateForm] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientType, setNewClientType] = useState<ClientRecord['type']>('Endowment');
  const [newJurisdiction, setNewJurisdiction] = useState('Singapore');
  const [newBaseCurrency, setNewBaseCurrency] = useState<ClientRecord['baseCurrency']>('USD');
  const [newRiskTolerance, setNewRiskTolerance] = useState<ClientRecord['riskTolerance']>('Conservative');
  const [newHorizonYears, setNewHorizonYears] = useState('10');
  const [newLiquidityNeed, setNewLiquidityNeed] = useState<ClientRecord['liquidityNeed']>('Standard (T+3)');
  const [newOwner, setNewOwner] = useState('');
  const [newFeeBps, setNewFeeBps] = useState('15');
  const [newMandateName, setNewMandateName] = useState('');
  const [newFundCode, setNewFundCode] = useState('');
  const [newAccountCode, setNewAccountCode] = useState('');
  const [newReportingPrefs, setNewReportingPrefs] = useState('Quarterly GIPS Attribution + Custody Snapshot');
  const [newCashUsdM, setNewCashUsdM] = useState('25');

  // CL-04 Suitability Profiler state
  const [suitProfile, setSuitProfile] = useState<SuitabilityProfileInput>(() => ({
    clientSegment: client.type,
    riskTolerance: client.riskTolerance,
    horizonYears: client.horizonYears,
    liquidityNeed: client.liquidityNeed,
    incomeNeed: client.type === 'Pension Fund' ? 'Liability Match' : 'Capital Preservation',
    taxExemptPreferred: false,
    maxConcentrationCapPct: 10,
    regulatoryJurisdiction: client.jurisdiction,
  }));

  // Client Advisory Council Resolution intake
  const [showResForm, setShowResForm] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resCategory, setResCategory] = useState<ClientCouncilResolution['category']>('Fee Policy');
  const [resScope, setResScope] = useState('All Institutional & Retail Accounts');
  const [resSummary, setResSummary] = useState('');

  useEffect(() => {
    setDraftRules(mandate.rules);
    setDraftSleeves(mandate.sleeves ?? []);
    setPrefDraft(client.reportingPreferences ?? '');
    setEditingPrefs(false);
    setChangeSummary('');
    setSaveSuccess(null);
    setSuitProfile((prev) => ({
      ...prev,
      clientSegment: client.type,
      riskTolerance: client.riskTolerance,
      horizonYears: client.horizonYears,
      liquidityNeed: client.liquidityNeed,
      regulatoryJurisdiction: client.jurisdiction,
    }));
  }, [mandate, client]);

  const validationErrors = validateMandateRules(draftRules);
  const perm = canPerformAction(activeRole, 'EDIT_MANDATE');
  const councilPerm = canPerformAction(activeRole, 'MANAGE_CLIENT_GOVERNANCE');
  const suitabilityResults = evaluateProductSuitability(suitProfile, productShelf);
  const activeFeeBreakdown = feeGovernance.find((f) => f.clientId === client.id) ?? feeGovernance[0];

  const updateNumeric = (key: keyof MandateRules, val: string) => {
    const parsed = Number(val);
    setDraftRules((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
    setSaveSuccess(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (validationErrors.length > 0 || !perm.allowed) return;
    if (!changeSummary.trim()) return;
    onSaveMandateVersion(mandate.id, draftRules, changeSummary.trim());
    setSaveSuccess(`Saved new mandate version for ${mandate.name}. Prior version retained in immutable history.`);
    setChangeSummary('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Client Governance &amp; Mandate Rule Configuration
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            20+ configurable restriction parameters · Live rule conflict validation · Full version history
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="mandate-selector" className="text-xs font-medium text-slate-600">
            Mandate Record
          </label>
          <select
            id="mandate-selector"
            value={mandate.id}
            onChange={(e) => setSelectedMandateId(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md"
          >
            {mandates.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.currentVersion})
              </option>
            ))}
          </select>
          {onCreateClientMandate && (
            <button
              type="button"
              disabled={!perm.allowed}
              onClick={() => setShowNewMandateForm((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
            >
              {showNewMandateForm ? 'Close Onboarding Form' : '+ New Client & Mandate'}
            </button>
          )}
        </div>
      </div>

      {showNewMandateForm && onCreateClientMandate && (
        <Panel
          title="Onboard New Client, Fund & Sub-Portfolio Mandate (CL-01 / CL-03)"
          subtitle="Creates client governance record, versioned mandate v1.0, and linked portfolio account"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newClientName.trim() || !newMandateName.trim() || !newFundCode.trim()) return;
              onCreateClientMandate({
                clientName: newClientName.trim(),
                clientType: newClientType,
                jurisdiction: newJurisdiction.trim() || 'Singapore',
                baseCurrency: newBaseCurrency,
                riskTolerance: newRiskTolerance,
                horizonYears: Math.max(1, Number(newHorizonYears) || 10),
                liquidityNeed: newLiquidityNeed,
                governanceOwner: newOwner.trim() || 'Investment Committee Chair',
                feeScheduleBps: Number(newFeeBps) || 15,
                mandateName: newMandateName.trim(),
                fundCode: newFundCode.trim().toUpperCase(),
                accountCode: newAccountCode.trim().toUpperCase() || `ACC-${Math.floor(10000 + Math.random() * 89999)}-C`,
                reportingPreferences: newReportingPrefs.trim(),
                initialCashUsdM: Math.max(5, Number(newCashUsdM) || 25),
              });
              setSaveSuccess(`Created client ${newClientName.trim()} and mandate ${newMandateName.trim()} (v1.0).`);
              setNewClientName('');
              setNewMandateName('');
              setNewFundCode('');
              setNewAccountCode('');
              setShowNewMandateForm(false);
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs"
          >
            <div>
              <label htmlFor="nc-name" className="block font-medium text-slate-700 mb-1">Client Institution Name</label>
              <input id="nc-name" type="text" required value={newClientName} onChange={(e) => setNewClientName(e.target.value)} placeholder="e.g. Asia Infrastructure Reserve" className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white" />
            </div>
            <div>
              <label htmlFor="nc-type" className="block font-medium text-slate-700 mb-1">Entity Type</label>
              <select id="nc-type" value={newClientType} onChange={(e) => setNewClientType(e.target.value as ClientRecord['type'])} className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white">
                <option value="Sovereign Wealth">Sovereign Wealth</option>
                <option value="Endowment">Endowment</option>
                <option value="Pension Fund">Pension Fund</option>
                <option value="Insurance General Account">Insurance General Account</option>
                <option value="Adviser">Adviser</option>
                <option value="Family Office">Family Office</option>
                <option value="Retail">Retail</option>
              </select>
            </div>
            <div>
              <label htmlFor="nc-owner" className="block font-medium text-slate-700 mb-1">Governance Owner</label>
              <input id="nc-owner" type="text" value={newOwner} onChange={(e) => setNewOwner(e.target.value)} placeholder="e.g. T. Tan (CIO)" className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white" />
            </div>
            <div>
              <label htmlFor="nc-mname" className="block font-medium text-slate-700 mb-1">Mandate / Portfolio Name</label>
              <input id="nc-mname" type="text" required value={newMandateName} onChange={(e) => setNewMandateName(e.target.value)} placeholder="e.g. Asian IG Treasury Sleeve" className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white" />
            </div>
            <div>
              <label htmlFor="nc-fcode" className="block font-medium text-slate-700 mb-1">Fund Code</label>
              <input id="nc-fcode" type="text" required value={newFundCode} onChange={(e) => setNewFundCode(e.target.value)} placeholder="e.g. AIR-IG-03" className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono" />
            </div>
            <div>
              <label htmlFor="nc-acode" className="block font-medium text-slate-700 mb-1">Account Code / Cash ($M)</label>
              <div className="grid grid-cols-2 gap-2">
                <input id="nc-acode" type="text" value={newAccountCode} onChange={(e) => setNewAccountCode(e.target.value)} placeholder="ACC-77210-C" className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono" />
                <input aria-label="Initial Cash ($M)" type="number" min="5" step="1" value={newCashUsdM} onChange={(e) => setNewCashUsdM(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums" />
              </div>
            </div>
            <div>
              <label htmlFor="nc-juris" className="block font-medium text-slate-700 mb-1">Jurisdiction, Currency &amp; Fee (bps)</label>
              <div className="grid grid-cols-3 gap-2">
                <input id="nc-juris" type="text" value={newJurisdiction} onChange={(e) => setNewJurisdiction(e.target.value)} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white" />
                <select aria-label="Base Currency" value={newBaseCurrency} onChange={(e) => setNewBaseCurrency(e.target.value as ClientRecord['baseCurrency'])} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono">
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
                <input aria-label="Fee schedule bps" type="number" value={newFeeBps} onChange={(e) => setNewFeeBps(e.target.value)} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums" />
              </div>
            </div>
            <div>
              <label htmlFor="nc-risk" className="block font-medium text-slate-700 mb-1">Suitability: Risk, Horizon &amp; Liquidity (CL-04)</label>
              <div className="grid grid-cols-3 gap-2">
                <select id="nc-risk" value={newRiskTolerance} onChange={(e) => setNewRiskTolerance(e.target.value as ClientRecord['riskTolerance'])} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white">
                  <option value="Conservative">Conservative</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Opportunistic">Opportunistic</option>
                </select>
                <input aria-label="Horizon Years" type="number" min="1" value={newHorizonYears} onChange={(e) => setNewHorizonYears(e.target.value)} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums" />
                <select aria-label="Liquidity Need" value={newLiquidityNeed} onChange={(e) => setNewLiquidityNeed(e.target.value as ClientRecord['liquidityNeed'])} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white">
                  <option value="High (T+1)">High (T+1)</option>
                  <option value="Standard (T+3)">Standard (T+3)</option>
                  <option value="Long-Term LDI">Long-Term LDI</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="nc-rprefs" className="block font-medium text-slate-700 mb-1">Custom Reporting Preferences (CL-03)</label>
              <input id="nc-rprefs" type="text" value={newReportingPrefs} onChange={(e) => setNewReportingPrefs(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white" />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button type="submit" className="px-4 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md">
                Create Client &amp; Mandate Record
              </button>
            </div>
          </form>
        </Panel>
      )}

      {/* Client Governance & Suitability Record (CL-03 / CL-04 / CL-07) */}
      <Panel
        title={`Client Owner & Fiduciary Record: ${client.name}`}
        subtitle={`${client.type} · ${client.jurisdiction} · Fund ${mandate.fundCode} · Account ${mandate.accountCode}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Suitability &amp; Horizon</div>
            <div className="font-medium text-slate-900 mt-1">
              {client.riskTolerance} · {client.horizonYears}y Horizon · {client.liquidityNeed}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Client Governance Owner</div>
            <div className="font-medium text-slate-900 mt-1">{client.governanceOwner}</div>
          </div>
          <div>
            <div className="text-slate-500">Management Fee Schedule</div>
            <div className="font-mono tabular-nums font-medium text-slate-900 mt-1">
              {client.feeScheduleBps} bps p.a. (All-in)
            </div>
          </div>
          <div>
            <div className="text-slate-500">Conflicts &amp; Reporting Preferences</div>
            <div className="text-slate-700 mt-1">{client.conflictsDisclosure}</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 mt-3 border-t border-slate-100 text-xs">
          <div>
            <span className="font-medium text-slate-700">Investor Rights &amp; Look-Through: </span>
            <span className="text-slate-600">{client.investorRightsSummary}</span>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-700">Custom Reporting Preferences (CL-03):</span>
              {onUpdateClientPreferences && perm.allowed && (
                <button
                  type="button"
                  onClick={() => setEditingPrefs((v) => !v)}
                  className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                >
                  {editingPrefs ? 'Cancel' : 'Edit Preferences'}
                </button>
              )}
            </div>
            {editingPrefs && onUpdateClientPreferences ? (
              <div className="mt-1.5 flex gap-2">
                <input
                  aria-label="Edit client reporting preferences"
                  type="text"
                  value={prefDraft}
                  onChange={(e) => setPrefDraft(e.target.value)}
                  className="flex-1 px-2.5 py-1 border border-slate-300 rounded bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateClientPreferences(client.id, prefDraft.trim());
                    setEditingPrefs(false);
                    setSaveSuccess('Updated client custom reporting preferences.');
                  }}
                  className="px-2.5 py-1 text-white bg-blue-700 hover:bg-blue-800 rounded whitespace-nowrap"
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="text-slate-600 mt-0.5">
                {client.reportingPreferences ?? 'Standard Quarterly Attribution Pack'}
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* Sub-Portfolio Sleeves & Allocation Targets (CL-01) */}
      {draftSleeves.length > 0 && (
        <Panel
          title="Sub-Portfolio Sleeves &amp; Target Allocation Bands (CL-01)"
          subtitle="Structured sleeve target weights and tolerance bands governing portfolio rebalance monitoring"
          action={
            onUpdateMandateSleeves && (
              <button
                type="button"
                disabled={!perm.allowed}
                onClick={() => {
                  onUpdateMandateSleeves(mandate.id, draftSleeves);
                  setSaveSuccess(`Saved sub-portfolio sleeve allocation targets for ${mandate.name}.`);
                }}
                className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
              >
                Save Sleeve Targets
              </button>
            )
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Sleeve Name</th>
                  <th className="py-2 pr-3">Asset / Sector Group</th>
                  <th className="py-2 pr-3 text-right">Target Weight (%)</th>
                  <th className="py-2 text-right">Tolerance (+/- bps)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftSleeves.map((slv, idx) => (
                  <tr key={slv.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{slv.name}</td>
                    <td className="py-2 pr-3 text-slate-600">{slv.sectorGroup}</td>
                    <td className="py-2 pr-3 text-right">
                      <input
                        aria-label={`${slv.name} target weight %`}
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={slv.targetWeightPct}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDraftSleeves((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, targetWeightPct: val } : item))
                          );
                        }}
                        className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded bg-white"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <input
                        aria-label={`${slv.name} tolerance bps`}
                        type="number"
                        step="25"
                        min="25"
                        value={slv.toleranceBps}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 100;
                          setDraftSleeves((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, toleranceBps: val } : item))
                          );
                        }}
                        className="w-24 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded bg-white"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            Total Sleeve Target Allocation: {draftSleeves.reduce((s, x) => s + x.targetWeightPct, 0).toFixed(1)}%
          </div>
        </Panel>
      )}

      {/* Mandate Rule Editor (CL-02 / CL-05 / CL-06) */}
      <Panel
        title={`Investment Guidelines & Restriction Rules (${mandate.currentVersion})`}
        subtitle="Any rule modification creates a new versioned record; conflicting constraints are blocked prior to save"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {!perm.allowed && <PermissionNotice message={perm.reason ?? ''} />}

          {validationErrors.length > 0 && (
            <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-md space-y-1">
              <div className="text-xs font-semibold text-red-900">
                Mandate Rule Conflict Detected ({validationErrors.length})
              </div>
              <ul className="list-disc pl-5 text-xs text-red-800 space-y-0.5">
                {validationErrors.map((err, i) => (
                  <li key={i}>{err.message}</li>
                ))}
              </ul>
            </div>
          )}

          {saveSuccess && (
            <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
              {saveSuccess}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label htmlFor="m-bmk" className="block font-medium text-slate-700 mb-1">
                1. Benchmark Index
              </label>
              <input
                id="m-bmk"
                type="text"
                value={draftRules.benchmarkName}
                onChange={(e) => setDraftRules((p) => ({ ...p, benchmarkName: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              />
            </div>

            <div>
              <label htmlFor="m-dur-min" className="block font-medium text-slate-700 mb-1">
                2. Duration Min (yrs)
              </label>
              <input
                id="m-dur-min"
                type="number"
                step="0.1"
                value={draftRules.durationMinYears}
                onChange={(e) => updateNumeric('durationMinYears', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-dur-max" className="block font-medium text-slate-700 mb-1">
                3. Duration Max (yrs)
              </label>
              <input
                id="m-dur-max"
                type="number"
                step="0.1"
                value={draftRules.durationMaxYears}
                onChange={(e) => updateNumeric('durationMaxYears', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-dur-tgt" className="block font-medium text-slate-700 mb-1">
                4. Target Duration (yrs)
              </label>
              <input
                id="m-dur-tgt"
                type="number"
                step="0.05"
                value={draftRules.targetDurationYears}
                onChange={(e) => updateNumeric('targetDurationYears', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-spr-max" className="block font-medium text-slate-700 mb-1">
                5. Spread Duration Max (yrs)
              </label>
              <input
                id="m-spr-max"
                type="number"
                step="0.1"
                value={draftRules.spreadDurationMaxYears}
                onChange={(e) => updateNumeric('spreadDurationMaxYears', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-avg-rat" className="block font-medium text-slate-700 mb-1">
                6. Min Average Rating
              </label>
              <select
                id="m-avg-rat"
                value={draftRules.minAvgRating}
                onChange={(e) => setDraftRules((p) => ({ ...p, minAvgRating: e.target.value as CreditRating }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
              >
                {RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="m-sec-rat" className="block font-medium text-slate-700 mb-1">
                7. Min Security Rating
              </label>
              <select
                id="m-sec-rat"
                value={draftRules.minSecurityRating}
                onChange={(e) => setDraftRules((p) => ({ ...p, minSecurityRating: e.target.value as CreditRating }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
              >
                {RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="m-hy-max" className="block font-medium text-slate-700 mb-1">
                8. Max High Yield (%)
              </label>
              <input
                id="m-hy-max"
                type="number"
                step="0.5"
                value={draftRules.maxHighYieldPct}
                onChange={(e) => updateNumeric('maxHighYieldPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-iss-max" className="block font-medium text-slate-700 mb-1">
                9. Max Single Issuer (%)
              </label>
              <input
                id="m-iss-max"
                type="number"
                step="0.5"
                value={draftRules.maxSingleIssuerPct}
                onChange={(e) => updateNumeric('maxSingleIssuerPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-sec-max" className="block font-medium text-slate-700 mb-1">
                10. Max Sector Cap (%)
              </label>
              <input
                id="m-sec-max"
                type="number"
                step="1"
                value={draftRules.maxSectorPct}
                onChange={(e) => updateNumeric('maxSectorPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-sov-min" className="block font-medium text-slate-700 mb-1">
                11. Min Sovereign / UST (%)
              </label>
              <input
                id="m-sov-min"
                type="number"
                step="1"
                value={draftRules.minSovereignTreasuryPct}
                onChange={(e) => updateNumeric('minSovereignTreasuryPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-corp-min" className="block font-medium text-slate-700 mb-1">
                12. Min Corporate (%)
              </label>
              <input
                id="m-corp-min"
                type="number"
                step="1"
                value={draftRules.minCorporatePct}
                onChange={(e) => updateNumeric('minCorporatePct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-corp-max" className="block font-medium text-slate-700 mb-1">
                13. Max Corporate (%)
              </label>
              <input
                id="m-corp-max"
                type="number"
                step="1"
                value={draftRules.maxCorporatePct}
                onChange={(e) => updateNumeric('maxCorporatePct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-nonusd" className="block font-medium text-slate-700 mb-1">
                14. Max Non-USD (%)
              </label>
              <input
                id="m-nonusd"
                type="number"
                step="1"
                value={draftRules.maxNonUsdPct}
                onChange={(e) => updateNumeric('maxNonUsdPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-fxhedge" className="block font-medium text-slate-700 mb-1">
                15. Min FX Hedge Ratio (%)
              </label>
              <input
                id="m-fxhedge"
                type="number"
                step="1"
                value={draftRules.minCurrencyHedgePct}
                onChange={(e) => updateNumeric('minCurrencyHedgePct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-liq" className="block font-medium text-slate-700 mb-1">
                16. Min Liquidity Score (0-100)
              </label>
              <input
                id="m-liq"
                type="number"
                step="1"
                value={draftRules.minLiquidityScore}
                onChange={(e) => updateNumeric('minLiquidityScore', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-cash-min" className="block font-medium text-slate-700 mb-1">
                17. Min Cash Floor (%)
              </label>
              <input
                id="m-cash-min"
                type="number"
                step="0.5"
                value={draftRules.minCashFloorPct}
                onChange={(e) => updateNumeric('minCashFloorPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-cash-max" className="block font-medium text-slate-700 mb-1">
                18. Max Cash Cap (%)
              </label>
              <input
                id="m-cash-max"
                type="number"
                step="0.5"
                value={draftRules.maxCashPct}
                onChange={(e) => updateNumeric('maxCashPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-yield" className="block font-medium text-slate-700 mb-1">
                19. Min Yield Target (%)
              </label>
              <input
                id="m-yield"
                type="number"
                step="0.1"
                value={draftRules.minYieldTargetPct}
                onChange={(e) => updateNumeric('minYieldTargetPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-te" className="block font-medium text-slate-700 mb-1">
                20. Tracking Error Budget (bps)
              </label>
              <input
                id="m-te"
                type="number"
                step="5"
                value={draftRules.trackingErrorBudgetBps}
                onChange={(e) => updateNumeric('trackingErrorBudgetBps', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <label htmlFor="m-esg" className="block font-medium text-slate-700 mb-1">
                21. ESG Exclusions (comma-separated)
              </label>
              <input
                id="m-esg"
                type="text"
                value={draftRules.esgExclusions.join(', ')}
                onChange={(e) =>
                  setDraftRules((p) => ({
                    ...p,
                    esgExclusions: e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              />
            </div>
            <div>
              <label htmlFor="m-countries" className="block font-medium text-slate-700 mb-1">
                22. Excluded Countries (ISO codes)
              </label>
              <input
                id="m-countries"
                type="text"
                value={draftRules.excludedCountries.join(', ')}
                onChange={(e) =>
                  setDraftRules((p) => ({
                    ...p,
                    excludedCountries: e.target.value
                      .split(',')
                      .map((x) => x.trim().toUpperCase())
                      .filter(Boolean),
                  }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono text-slate-700"
              />
            </div>
            <div>
              <label htmlFor="m-restricted-add" className="block font-medium text-slate-700 mb-1">
                23. Restricted Securities ({draftRules.restrictedSecurityIds.length})
              </label>
              <div className="space-y-1.5">
                <select
                  id="m-restricted-add"
                  value=""
                  onChange={(e) => {
                    const secId = e.target.value;
                    if (!secId) return;
                    setDraftRules((p) => ({
                      ...p,
                      restrictedSecurityIds: p.restrictedSecurityIds.includes(secId)
                        ? p.restrictedSecurityIds.filter((id) => id !== secId)
                        : [...p.restrictedSecurityIds, secId],
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
                >
                  <option value="">Toggle restricted security...</option>
                  {securities.map((s) => (
                    <option key={s.id} value={s.id}>
                      {draftRules.restrictedSecurityIds.includes(s.id) ? '✓ [Restricted] ' : ''}
                      {s.description}
                    </option>
                  ))}
                </select>
                <div className="text-red-700 leading-snug">
                  {draftRules.restrictedSecurityIds
                    .map((id) => securities.find((s) => s.id === id)?.description ?? id)
                    .join(', ') || 'None'}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <label htmlFor="m-restricted-iss-add" className="block font-medium text-slate-700 mb-1">
                24. Restricted Issuers ({draftRules.restrictedIssuerIds.length})
              </label>
              <select
                id="m-restricted-iss-add"
                value=""
                onChange={(e) => {
                  const issId = e.target.value;
                  if (!issId) return;
                  setDraftRules((p) => ({
                    ...p,
                    restrictedIssuerIds: p.restrictedIssuerIds.includes(issId)
                      ? p.restrictedIssuerIds.filter((id) => id !== issId)
                      : [...p.restrictedIssuerIds, issId],
                  }));
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                <option value="">Toggle restricted issuer...</option>
                {issuers.map((iss) => (
                  <option key={iss.id} value={iss.id}>
                    {draftRules.restrictedIssuerIds.includes(iss.id) ? '✓ [Restricted] ' : ''}
                    {iss.name} ({iss.ticker})
                  </option>
                ))}
              </select>
              <div className="text-red-700 leading-snug mt-1">
                {draftRules.restrictedIssuerIds
                  .map((id) => issuers.find((i) => i.id === id)?.name ?? id)
                  .join(', ') || 'None'}
              </div>
            </div>
            <div>
              <label htmlFor="m-turnover" className="block font-medium text-slate-700 mb-1">
                25. Max Annual Turnover (%)
              </label>
              <input
                id="m-turnover"
                type="number"
                step="5"
                value={draftRules.maxTurnoverAnnualPct}
                onChange={(e) => updateNumeric('maxTurnoverAnnualPct', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
              />
            </div>
            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  id="m-allow-unrated"
                  type="checkbox"
                  checked={draftRules.allowUnratedSecurities}
                  onChange={(e) => setDraftRules((p) => ({ ...p, allowUnratedSecurities: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>26. Allow Unrated Securities</span>
              </label>
            </div>
            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  id="m-pretrade-req"
                  type="checkbox"
                  checked={draftRules.requirePreTradeCompliance}
                  onChange={(e) => setDraftRules((p) => ({ ...p, requirePreTradeCompliance: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>27. Enforce Pre-Trade Compliance</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-200">
            <div className="flex-1 min-w-[240px]">
              <label htmlFor="mandate-change-summary" className="block text-xs font-medium text-slate-700 mb-1">
                Version Change Rationale (Required to Publish New Version)
              </label>
              <input
                id="mandate-change-summary"
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="Describe mandate rule amendment & client approval reference..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={!perm.allowed || validationErrors.length > 0 || !changeSummary.trim()}
              className={`px-4 py-2 text-xs font-medium rounded-md whitespace-nowrap ${
                perm.allowed && validationErrors.length === 0 && changeSummary.trim()
                  ? 'bg-blue-700 text-white hover:bg-blue-800'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              Publish New Mandate Version
            </button>
          </div>
        </form>
      </Panel>

      {/* Mandate Version History */}
      <Panel title="Mandate Version History &amp; Audit Trail" subtitle="Historical rules preserved for point-in-time compliance and client reporting">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2 pr-4">Version</th>
                <th className="py-2 pr-4">Effective Date</th>
                <th className="py-2 pr-4">Approved By</th>
                <th className="py-2 pr-4">Duration Band</th>
                <th className="py-2 pr-4">Change Summary</th>
                <th className="py-2 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {mandate.history.map((h, idx) => (
                <tr key={h.version}>
                  <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">{h.version}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600">{h.effectiveDate}</td>
                  <td className="py-2.5 pr-4 text-slate-700">{h.approvedBy}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700">
                    {h.rules.durationMinYears}–{h.rules.durationMaxYears}y
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">{h.changeSummary}</td>
                  <td className="py-2.5 text-right">
                    <StatusIndicator level={idx === 0 ? 'nominal' : 'pending'} label={idx === 0 ? 'Active' : 'Archived'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Client Portal Mandate Amendment Requests */}
      {mandateRequests.filter((r) => r.mandateId === mandate.id).length > 0 && (
        <Panel
          title="Client Portal Mandate Amendment Requests"
          subtitle="Submitted directly from the client portal for Compliance & Portfolio Management review"
        >
          <div className="divide-y divide-slate-100 text-xs">
            {mandateRequests
              .filter((r) => r.mandateId === mandate.id)
              .map((req) => (
                <div key={req.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-slate-900">{req.id}</span>
                      <StatusIndicator
                        level={req.status === 'Incorporated' ? 'nominal' : req.status === 'Rejected' ? 'breach' : 'pending'}
                        label={req.status}
                      />
                    </div>
                    <p className="text-slate-700">{req.summary}</p>
                    <div className="text-slate-500">
                      Requested by {req.requestedBy} · {req.createdAt}
                      {req.proposedDurationMaxYears !== undefined && ` · Proposed Max Dur: ${req.proposedDurationMaxYears}y`}
                      {req.proposedMaxHighYieldPct !== undefined && ` · Proposed Max HY: ${req.proposedMaxHighYieldPct}%`}
                    </div>
                    {req.reviewNote && (
                      <div className="text-slate-600">Review Note: {req.reviewNote}</div>
                    )}
                  </div>
                  {perm.allowed && req.status !== 'Incorporated' && req.status !== 'Rejected' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        aria-label={`Review note for ${req.id}`}
                        type="text"
                        value={requestNoteMap[req.id] ?? ''}
                        onChange={(e) => setRequestNoteMap((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="Compliance review note..."
                        className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded w-44"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setDraftRules((prev) => ({
                            ...prev,
                            durationMaxYears: req.proposedDurationMaxYears ?? prev.durationMaxYears,
                            maxHighYieldPct: req.proposedMaxHighYieldPct ?? prev.maxHighYieldPct,
                          }));
                          setChangeSummary(`Per client request ${req.id}: ${req.summary}`);
                          onUpdateMandateRequestStatus?.(
                            req.id,
                            'Incorporated',
                            requestNoteMap[req.id] || 'Approved & loaded into versioned rule draft.'
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
                      >
                        Approve &amp; Load Draft
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMandateRequestStatus?.(
                            req.id,
                            'Rejected',
                            requestNoteMap[req.id] || 'Declined pending suitability / risk committee clearance.'
                          )
                        }
                        className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded whitespace-nowrap"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </Panel>
      )}

      {/* Fixed-Income Product Shelf & Client Suitability Engine (CL-04) */}
      {productShelf.length > 0 && (
        <Panel
          title="Fixed-Income Product Shelf &amp; Client Suitability Engine (CL-04)"
          subtitle="Matches client segment, risk tolerance, time horizon, liquidity need, tax status, and concentration caps across 8 fixed-income solutions"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div>
                <label htmlFor="suit-seg" className="block font-medium text-slate-700 mb-1">Segment</label>
                <select
                  id="suit-seg"
                  value={suitProfile.clientSegment}
                  onChange={(e) => setSuitProfile((p) => ({ ...p, clientSegment: e.target.value as ClientRecord['type'] }))}
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="Sovereign Wealth">Sovereign Wealth</option>
                  <option value="Endowment">Endowment</option>
                  <option value="Pension Fund">Pension Fund</option>
                  <option value="Insurance General Account">Insurance General Account</option>
                  <option value="Adviser">Adviser</option>
                  <option value="Family Office">Family Office</option>
                  <option value="Retail">Retail</option>
                </select>
              </div>
              <div>
                <label htmlFor="suit-risk" className="block font-medium text-slate-700 mb-1">Risk Tolerance</label>
                <select
                  id="suit-risk"
                  value={suitProfile.riskTolerance}
                  onChange={(e) => setSuitProfile((p) => ({ ...p, riskTolerance: e.target.value as ClientRecord['riskTolerance'] }))}
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="Conservative">Conservative</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Opportunistic">Opportunistic</option>
                </select>
              </div>
              <div>
                <label htmlFor="suit-hor" className="block font-medium text-slate-700 mb-1">Horizon (Yrs)</label>
                <input
                  id="suit-hor"
                  type="number"
                  min={1}
                  max={40}
                  value={suitProfile.horizonYears}
                  onChange={(e) => setSuitProfile((p) => ({ ...p, horizonYears: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="suit-liq" className="block font-medium text-slate-700 mb-1">Liquidity Need</label>
                <select
                  id="suit-liq"
                  value={suitProfile.liquidityNeed}
                  onChange={(e) => setSuitProfile((p) => ({ ...p, liquidityNeed: e.target.value as ClientRecord['liquidityNeed'] }))}
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="High (T+1)">High (T+1)</option>
                  <option value="Standard (T+3)">Standard (T+3)</option>
                  <option value="Long-Term LDI">Long-Term LDI</option>
                </select>
              </div>
              <div>
                <label htmlFor="suit-inc" className="block font-medium text-slate-700 mb-1">Income Objective</label>
                <select
                  id="suit-inc"
                  value={suitProfile.incomeNeed}
                  onChange={(e) => setSuitProfile((p) => ({ ...p, incomeNeed: e.target.value as SuitabilityProfileInput['incomeNeed'] }))}
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="Capital Preservation">Capital Preservation</option>
                  <option value="Balanced Income">Balanced Income</option>
                  <option value="High Income">High Income</option>
                  <option value="Liability Match">Liability Match</option>
                </select>
              </div>
              <div className="flex flex-col justify-between">
                <label htmlFor="suit-cap" className="block font-medium text-slate-700 mb-1">Max Single Cap (%)</label>
                <div className="flex items-center gap-2">
                  <input
                    id="suit-cap"
                    type="number"
                    min={1}
                    max={50}
                    value={suitProfile.maxConcentrationCapPct}
                    onChange={(e) => setSuitProfile((p) => ({ ...p, maxConcentrationCapPct: Math.max(1, Number(e.target.value) || 5) }))}
                    className="w-14 px-2 py-1 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  />
                  <label className="inline-flex items-center gap-1 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={suitProfile.taxExemptPreferred}
                      onChange={(e) => setSuitProfile((p) => ({ ...p, taxExemptPreferred: e.target.checked }))}
                    />
                    <span>Tax-Exempt</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Product Solution · Category</th>
                    <th className="py-2 pr-3">Eligibility &amp; Rationale</th>
                    <th className="py-2 pr-3 text-right">Fee (bps)</th>
                    <th className="py-2 pr-3 text-right">Fit Score</th>
                    <th className="py-2 text-right">Suitability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suitabilityResults.map((res) => {
                    const item = productShelf.find((p) => p.id === res.productId);
                    return (
                      <tr key={res.productId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">{res.productName}</div>
                          <div className="text-[11px] text-slate-500">
                            {res.category} · Target {item?.targetDurationRangeYrs[0]}–{item?.targetDurationRangeYrs[1]}y · Floor {item?.minCreditQuality}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 max-w-md">
                          {res.reasons.slice(0, 3).join(' · ')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                          {item?.expenseRatioBps ?? 15} bps
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {res.fitScore}/100
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <StatusIndicator
                            level={res.verdict === 'Suitable' ? 'nominal' : res.verdict === 'Conditional Match' ? 'warning' : 'breach'}
                            label={res.verdict}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}

      {/* Client-Owned Governance, Fee Transparency & Client Advisory Council */}
      {(councilResolutions.length > 0 || activeFeeBreakdown) && (
        <Panel
          title="Client-Owned Governance, Fee Transparency &amp; Advisory Council"
          subtitle="At-cost fiduciary fee breakdown, zero revenue-sharing verification, and member investor voting on platform resolutions"
          action={
            onCreateCouncilResolution && (
              <button
                type="button"
                disabled={!councilPerm.allowed}
                title={councilPerm.reason}
                onClick={() => setShowResForm((v) => !v)}
                className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded whitespace-nowrap"
              >
                {showResForm ? 'Cancel' : '+ Propose Council Resolution'}
              </button>
            )
          }
        >
          <div className="space-y-4 text-xs">
            {!councilPerm.allowed && <PermissionNotice message={councilPerm.reason ?? ''} />}

            {activeFeeBreakdown && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
                <div>
                  <div className="text-slate-500">All-In Cost ({client.name})</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {activeFeeBreakdown.totalAllInExpenseBps.toFixed(1)} bps p.a.
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Mgmt / Custody / Est Tx</div>
                  <div className="font-mono text-slate-800 tabular-nums mt-0.5">
                    {activeFeeBreakdown.managementFeeBps} + {activeFeeBreakdown.custodyAndAdminBps} + {activeFeeBreakdown.estTradingCostBps} bps
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Performance / Soft-Dollar</div>
                  <div className="font-mono text-emerald-700 font-semibold tabular-nums mt-0.5">
                    {activeFeeBreakdown.performanceFeeBps} bps (0% Rev Share)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Conflicts Control Status</div>
                  <div className="font-medium text-slate-800 mt-0.5">
                    {conflictsRegister.length} Monitored · {conflictsRegister.filter((c) => c.status === 'Controlled').length} Controlled
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Independent Assurance</div>
                  <div className="text-slate-700 mt-0.5">{activeFeeBreakdown.independentAssuranceSchedule}</div>
                </div>
              </div>
            )}

            {showResForm && onCreateCouncilResolution && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!resTitle.trim() || !resSummary.trim()) return;
                  onCreateCouncilResolution({
                    title: resTitle.trim(),
                    category: resCategory,
                    targetScope: resScope.trim() || 'All Institutional Accounts',
                    summary: resSummary.trim(),
                  });
                  setResTitle('');
                  setResSummary('');
                  setShowResForm(false);
                }}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="ccr-title" className="block font-medium text-slate-700 mb-1">Resolution Title</label>
                    <input
                      id="ccr-title"
                      type="text"
                      required
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                      placeholder="e.g. Expand Semi-Annual Fee Rebate Threshold"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label htmlFor="ccr-cat" className="block font-medium text-slate-700 mb-1">Category</label>
                    <select
                      id="ccr-cat"
                      value={resCategory}
                      onChange={(e) => setResCategory(e.target.value as ClientCouncilResolution['category'])}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      <option value="Fee Policy">Fee Policy</option>
                      <option value="Product Design">Product Design</option>
                      <option value="Reporting Standards">Reporting Standards</option>
                      <option value="Conflicts & Allocation">Conflicts &amp; Allocation</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ccr-scope" className="block font-medium text-slate-700 mb-1">Target Scope</label>
                    <input
                      id="ccr-scope"
                      type="text"
                      value={resScope}
                      onChange={(e) => setResScope(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="ccr-sum" className="block font-medium text-slate-700 mb-1">Governance Rationale</label>
                  <input
                    id="ccr-sum"
                    type="text"
                    required
                    value={resSummary}
                    onChange={(e) => setResSummary(e.target.value)}
                    placeholder="Specify proposed client-owner charter change and fee or disclosure impact..."
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div className="flex justify-end">
                  <button type="submit" className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded">
                    Submit to Client Council Ballot
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {councilResolutions.map((res) => (
                <div key={res.id} className="p-3 border border-slate-200 rounded-md flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">{res.id}</span>
                      <span className="font-semibold text-slate-900">{res.title}</span>
                      <StatusIndicator
                        level={res.status === 'Adopted' ? 'nominal' : 'pending'}
                        label={`${res.status} · ${res.category}`}
                      />
                    </div>
                    <p className="text-slate-600">{res.summary}</p>
                    <div className="text-[11px] text-slate-500">
                      Proposed by {res.proposedBy} · Scope: {res.targetScope} · Ballot:{' '}
                      <span className="font-mono font-semibold text-emerald-700">{res.votesFor} For</span> /{' '}
                      <span className="font-mono text-slate-700">{res.votesAgainst} Against</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {res.status !== 'Adopted' && onVoteCouncilResolution && (
                      <>
                        <button
                          type="button"
                          onClick={() => onVoteCouncilResolution(res.id, 'for')}
                          className="px-2.5 py-1 font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded whitespace-nowrap"
                        >
                          Vote For ({res.votesFor})
                        </button>
                        <button
                          type="button"
                          onClick={() => onVoteCouncilResolution(res.id, 'against')}
                          className="px-2.5 py-1 font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded whitespace-nowrap"
                        >
                          Against ({res.votesAgainst})
                        </button>
                      </>
                    )}
                    {res.status !== 'Adopted' && onAdoptCouncilResolution && (
                      <button
                        type="button"
                        disabled={!councilPerm.allowed}
                        title={councilPerm.reason}
                        onClick={() => onAdoptCouncilResolution(res.id)}
                        className="px-2.5 py-1 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                      >
                        Adopt Resolution
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
