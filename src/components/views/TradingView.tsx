import React, { useMemo, useState } from 'react';
import {
  CorporateActionEvent,
  CounterpartyExposure,
  DealerAxeQuote,
  Order,
  Portfolio,
  Security,
  TradeBreak,
  UserRole,
} from '../../domain/types';
import { canPerformAction, evaluateBestExecution } from '../../domain/compliance';
import { evaluateTradeSizeFeasibility } from '../../domain/analytics';
import { Panel, PermissionNotice, StatusIndicator } from '../ui/DataPrimitives';

export function TradingView({
  activeRole,
  orders,
  counterparties,
  tradeBreaks,
  dealerAxes = [],
  corporateActions = [],
  portfolios = [],
  securities = [],
  onRouteAndFillOrder,
  onSettleOrder,
  onCancelOrder,
  onResolveBreak,
  onCreateVoiceTicket,
  onAmendOrder,
  onProcessCorporateAction,
}: {
  activeRole: UserRole;
  orders: Order[];
  counterparties: CounterpartyExposure[];
  tradeBreaks: TradeBreak[];
  dealerAxes?: DealerAxeQuote[];
  corporateActions?: CorporateActionEvent[];
  portfolios?: Portfolio[];
  securities?: Security[];
  onRouteAndFillOrder: (orderId: string, dealer: string, fillPrice: number, shortfallBps: number) => void;
  onSettleOrder?: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onResolveBreak: (breakId: string, evidence: string) => void;
  onCreateVoiceTicket?: (ticket: {
    portfolioId: string;
    securityId: string;
    side: 'BUY' | 'SELL';
    parUsdM: number;
    limitPrice: number;
    executionChannel: 'Voice Ticket' | 'Electronic RFQ' | 'Multi-Dealer Algo';
    allocationSplit: string;
    rationale: string;
  }) => { ok: boolean; error?: string } | void;
  onAmendOrder?: (
    orderId: string,
    nextParUsdM: number,
    nextLimitPrice: number,
    allocationSplit: string,
    amendReason: string
  ) => void;
  onProcessCorporateAction?: (actionId: string) => void;
}) {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(orders[0]?.id ?? null);
  const [breakEvidenceMap, setBreakEvidenceMap] = useState<Record<string, string>>({});
  const [axeFilter, setAxeFilter] = useState('');

  // Voice / Electronic Ticket Capture (TR-03)
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [ticketPortfolioId, setTicketPortfolioId] = useState(portfolios[0]?.id ?? 'port-01');
  const [ticketSecurityId, setTicketSecurityId] = useState(securities[0]?.id ?? 'sec-01');
  const [ticketSide, setTicketSide] = useState<'BUY' | 'SELL'>('BUY');
  const [ticketPar, setTicketPar] = useState('5.0');
  const [ticketLimit, setTicketLimit] = useState(
    securities[0] ? String(securities[0].cleanPrice) : '99.50'
  );
  const [ticketChannel, setTicketChannel] = useState<
    'Voice Ticket' | 'Electronic RFQ' | 'Multi-Dealer Algo'
  >('Voice Ticket');
  const [ticketAllocation, setTicketAllocation] = useState('100% Designated Account');
  const [ticketRationale, setTicketRationale] = useState('');
  const [ticketError, setTicketError] = useState<string | null>(null);

  // Order Amendment (TR-01 / TR-08)
  const [amendingOrderId, setAmendingOrderId] = useState<string | null>(null);
  const [amendPar, setAmendPar] = useState('');
  const [amendLimit, setAmendLimit] = useState('');
  const [amendAllocation, setAmendAllocation] = useState('');
  const [amendReason, setAmendReason] = useState('');
  const [amendError, setAmendError] = useState<string | null>(null);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;
  const amendingOrder = orders.find((o) => o.id === amendingOrderId) ?? null;
  const routePerm = canPerformAction(activeRole, 'ROUTE_AND_FILL_ORDER');
  const canCaptureTicket = routePerm.allowed || activeRole === UserRole.PortfolioManager;
  const breakPerm = canPerformAction(activeRole, 'RESOLVE_TRADE_BREAK');

  const filteredAxes = useMemo(() => {
    const q = axeFilter.trim().toLowerCase();
    if (!q) return dealerAxes;
    return dealerAxes.filter(
      (a) =>
        a.dealer.toLowerCase().includes(q) ||
        a.securityDesc.toLowerCase().includes(q) ||
        a.venue.toLowerCase().includes(q)
    );
  }, [dealerAxes, axeFilter]);

  const selectedBestEx = useMemo(
    () => (selectedOrder ? evaluateBestExecution(selectedOrder, counterparties) : null),
    [selectedOrder, counterparties]
  );

  const ticketFeasibility = useMemo(() => {
    const sec = securities.find((s) => s.id === ticketSecurityId);
    if (!sec) return null;
    return evaluateTradeSizeFeasibility(Number(ticketPar) || 1, sec);
  }, [securities, ticketSecurityId, ticketPar]);

  const selectedOrderFeasibility = useMemo(() => {
    if (!selectedOrder) return null;
    const sec = securities.find((s) => s.id === selectedOrder.securityId);
    if (!sec) return null;
    return evaluateTradeSizeFeasibility(selectedOrder.parUsdM, sec);
  }, [selectedOrder, securities]);

  const handlePrefillFromAxe = (axe: DealerAxeQuote) => {
    const side: 'BUY' | 'SELL' = axe.axeSide === 'BID' ? 'SELL' : 'BUY';
    setShowTicketForm(true);
    setTicketSecurityId(axe.securityId);
    setTicketSide(side);
    setTicketPar(String(Math.min(10, axe.sizeUsdM)));
    setTicketLimit(String(side === 'BUY' ? axe.askPrice : axe.bidPrice));
    setTicketChannel('Electronic RFQ');
    setTicketRationale(`Pre-filled from ${axe.dealer} ${axe.venue} axe (${axe.oasBps} bps OAS).`);
    setTicketError(null);
  };

  const tcaChannelStats = useMemo(() => {
    const filled = orders.filter((o) => o.status === 'Filled' || o.status === 'Settled' || o.executedPrice);
    const totalFilledPar = filled.reduce((s, o) => s + o.parUsdM, 0);
    const avgIs =
      filled.length > 0
        ? filled.reduce((s, o) => s + (o.implementationShortfallBps ?? 1.9), 0) / filled.length
        : 1.9;
    return {
      filledCount: filled.length,
      totalFilledPar,
      avgIs,
      voiceCount: orders.filter((o) => o.executionChannel === 'Voice Ticket').length,
    };
  }, [orders]);

  const handleOpenAmend = (ord: Order) => {
    setAmendingOrderId(ord.id);
    setAmendPar(String(ord.parUsdM));
    setAmendLimit(String(ord.limitPrice));
    setAmendAllocation(ord.allocationSplit ?? '100% Primary Account');
    setAmendReason('');
    setAmendError(null);
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateVoiceTicket) return;
    const par = Number(ticketPar);
    const lmt = Number(ticketLimit);
    if (!Number.isFinite(par) || par <= 0 || !Number.isFinite(lmt) || lmt <= 0) {
      setTicketError('Par ($M) and Limit Price must be positive numbers.');
      return;
    }
    if (!ticketRationale.trim()) {
      setTicketError('Execution rationale is required for immutable order audit trail.');
      return;
    }
    const res = onCreateVoiceTicket({
      portfolioId: ticketPortfolioId,
      securityId: ticketSecurityId,
      side: ticketSide,
      parUsdM: par,
      limitPrice: lmt,
      executionChannel: ticketChannel,
      allocationSplit: ticketAllocation.trim() || '100% Designated Account',
      rationale: ticketRationale.trim(),
    });
    if (res && !res.ok) {
      setTicketError(res.error ?? 'Order blocked by pre-trade compliance.');
      return;
    }
    setTicketError(null);
    setTicketRationale('');
    setShowTicketForm(false);
  };

  const handleSubmitAmend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendingOrder || !onAmendOrder) return;
    const nextPar = Number(amendPar);
    const nextLmt = Number(amendLimit);
    if (!Number.isFinite(nextPar) || nextPar <= 0 || !Number.isFinite(nextLmt) || nextLmt <= 0) {
      setAmendError('Amended Par ($M) and Limit Price must be positive.');
      return;
    }
    if (!amendReason.trim()) {
      setAmendError('Audit amendment reason is mandatory.');
      return;
    }
    setAmendError(null);
    onAmendOrder(
      amendingOrder.id,
      nextPar,
      nextLmt,
      amendAllocation.trim() || '100% Primary Account',
      amendReason.trim()
    );
    setAmendingOrderId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Order Management, RFQ Execution &amp; Post-Trade Breaks
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Mandatory pre-trade compliance gating · Electronic RFQ &amp; voice ticket capture · Immutable order audit trail
          </p>
        </div>

        {onCreateVoiceTicket && securities.length > 0 && (
          <button
            type="button"
            disabled={!canCaptureTicket}
            onClick={() => setShowTicketForm((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
          >
            {showTicketForm ? 'Close Ticket Form' : '+ Capture Voice / Electronic Ticket'}
          </button>
        )}
      </div>

      {/* Voice / Electronic Ticket Capture Form (TR-03) */}
      {showTicketForm && onCreateVoiceTicket && (
        <Panel
          title="Capture Voice / Multi-Dealer Ticket (TR-03)"
          subtitle="Log voice or OTC bilateral order with pre-trade mandate link and block allocation split"
        >
          <form onSubmit={handleSubmitTicket} className="space-y-3 text-xs">
            {ticketError && (
              <div role="alert" className="p-2 bg-red-50 border border-red-200 text-red-800 rounded">
                {ticketError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <div>
                <label htmlFor="tk-port" className="block font-medium text-slate-700 mb-1">
                  Account
                </label>
                <select
                  id="tk-port"
                  value={ticketPortfolioId}
                  onChange={(e) => setTicketPortfolioId(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {portfolios.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="tk-sec" className="block font-medium text-slate-700 mb-1">
                  Security
                </label>
                <select
                  id="tk-sec"
                  value={ticketSecurityId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTicketSecurityId(id);
                    const found = securities.find((s) => s.id === id);
                    if (found) setTicketLimit(String(found.cleanPrice));
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {securities
                    .filter((s) => s.id !== 'sec-16')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.description} ({s.rating})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="tk-side" className="block font-medium text-slate-700 mb-1">
                  Side
                </label>
                <select
                  id="tk-side"
                  value={ticketSide}
                  onChange={(e) => setTicketSide(e.target.value as 'BUY' | 'SELL')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
              <div>
                <label htmlFor="tk-par" className="block font-medium text-slate-700 mb-1">
                  Par ($M)
                </label>
                <input
                  id="tk-par"
                  type="number"
                  step="0.5"
                  value={ticketPar}
                  onChange={(e) => setTicketPar(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tk-limit" className="block font-medium text-slate-700 mb-1">
                  Limit Price
                </label>
                <input
                  id="tk-limit"
                  type="number"
                  step="0.01"
                  value={ticketLimit}
                  onChange={(e) => setTicketLimit(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="tk-channel" className="block font-medium text-slate-700 mb-1">
                  Execution Channel
                </label>
                <select
                  id="tk-channel"
                  value={ticketChannel}
                  onChange={(e) =>
                    setTicketChannel(
                      e.target.value as 'Voice Ticket' | 'Electronic RFQ' | 'Multi-Dealer Algo'
                    )
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="Voice Ticket">Voice Ticket</option>
                  <option value="Electronic RFQ">Electronic RFQ</option>
                  <option value="Multi-Dealer Algo">Multi-Dealer Algo</option>
                </select>
              </div>
              <div>
                <label htmlFor="tk-alloc" className="block font-medium text-slate-700 mb-1">
                  Block Allocation Split
                </label>
                <input
                  id="tk-alloc"
                  type="text"
                  value={ticketAllocation}
                  onChange={(e) => setTicketAllocation(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
              <div>
                <label htmlFor="tk-rationale" className="block font-medium text-slate-700 mb-1">
                  Dealer / Desk Rationale
                </label>
                <input
                  id="tk-rationale"
                  type="text"
                  value={ticketRationale}
                  onChange={(e) => setTicketRationale(e.target.value)}
                  placeholder="e.g. Bilateral voice axe from BofA 2 bps inside BVAL"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>
            {ticketFeasibility && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs">
                <div className="text-slate-700">
                  <span className="font-semibold text-slate-900">Order Size Feasibility (TR-02 / LQ):</span>{' '}
                  <span className="font-mono tabular-nums">
                    {ticketFeasibility.pctOfDailyVolume}% of Daily Vol · {ticketFeasibility.pctOfIssueSize}% of Issue · Est. {ticketFeasibility.estDaysToLiquidate}d to Execute
                  </span>
                </div>
                <StatusIndicator
                  level={
                    ticketFeasibility.verdict === 'Executable T+0'
                      ? 'nominal'
                      : ticketFeasibility.verdict === 'Slice Across 2-3 Days'
                        ? 'warning'
                        : 'breach'
                  }
                  label={ticketFeasibility.verdict}
                />
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
              >
                Submit Compliance-Checked Ticket
              </button>
            </div>
          </form>
        </Panel>
      )}

      {/* Trading Blotter */}
      <Panel
        title="Fixed-Income Order Blotter"
        subtitle="Select any order to inspect multi-dealer RFQ quotes, amend working instructions, or audit execution"
      >
        <div className="space-y-4">
          {!routePerm.allowed && <PermissionNotice message={routePerm.reason ?? ''} />}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Order ID</th>
                  <th className="py-2 pr-3">Side · Security · Channel</th>
                  <th className="py-2 pr-3 text-right">Par ($M)</th>
                  <th className="py-2 pr-3 text-right">Limit / Fill</th>
                  <th className="py-2 pr-3">Compliance &amp; Best-Ex</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Execution Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord) => {
                  const isSelected = ord.id === selectedOrderId;
                  const bestEx = evaluateBestExecution(ord, counterparties);
                  const bestQuote =
                    ord.rfqQuotes.length > 0
                      ? ord.rfqQuotes.reduce((best, q) =>
                          ord.side === 'BUY'
                            ? q.askPrice < best.askPrice
                              ? q
                              : best
                            : q.bidPrice > best.bidPrice
                              ? q
                              : best
                        )
                      : { dealer: 'JPMorgan', askPrice: ord.limitPrice, bidPrice: ord.limitPrice };

                  const execPrice = ord.side === 'BUY' ? bestQuote.askPrice : bestQuote.bidPrice;

                  return (
                    <tr
                      key={ord.id}
                      className={`hover:bg-slate-50 ${isSelected ? 'bg-blue-50/40' : ''}`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(ord.id)}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {ord.id}
                        </button>
                      </td>
                      <td className="py-2.5 pr-3 max-w-[250px]">
                        <div className="font-medium text-slate-900 truncate">
                          <span className={ord.side === 'BUY' ? 'text-emerald-700' : 'text-amber-700'}>
                            {ord.side}
                          </span>{' '}
                          {ord.securityDesc}{' '}
                          <span className="font-normal text-slate-500">
                            · {ord.executionChannel ?? 'Electronic RFQ'}
                          </span>
                        </div>
                        <div className="text-slate-500 truncate">
                          {ord.allocationSplit ? `[${ord.allocationSplit}] ` : ''}
                          {ord.rationale}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{ord.parUsdM.toFixed(1)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {ord.executedPrice ? `${ord.executedPrice.toFixed(2)} (${ord.dealer})` : `${ord.limitPrice.toFixed(2)} Lmt`}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <StatusIndicator
                            level={ord.complianceStatus === 'PASS' ? 'nominal' : 'warning'}
                            label={ord.complianceStatus}
                          />
                          <span className="text-[11px] font-mono text-slate-500">
                            Best-Ex: {bestEx.verdict}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <StatusIndicator
                          level={
                            ord.status === 'Filled' || ord.status === 'Settled'
                              ? 'nominal'
                              : ord.status === 'Trade Break' || ord.status === 'Cancelled'
                                ? 'breach'
                                : 'pending'
                          }
                          label={ord.status}
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        {ord.status === 'Approved for Routing' || ord.status === 'Working RFQ' ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={!routePerm.allowed}
                              onClick={() =>
                                onRouteAndFillOrder(ord.id, bestQuote.dealer, execPrice, 1.6)
                              }
                              className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                            >
                              Route RFQ &amp; Fill ({bestQuote.dealer})
                            </button>
                            {onAmendOrder && (
                              <button
                                type="button"
                                disabled={!canCaptureTicket}
                                onClick={() => handleOpenAmend(ord)}
                                className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded whitespace-nowrap"
                              >
                                Amend
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!routePerm.allowed}
                              onClick={() => onCancelOrder(ord.id)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:text-slate-400 rounded whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : ord.status === 'Filled' && onSettleOrder ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <span className="font-mono text-slate-500 whitespace-nowrap">
                              {ord.implementationShortfallBps ? `IS ${ord.implementationShortfallBps} bps` : 'Filled'}
                            </span>
                            <button
                              type="button"
                              disabled={!breakPerm.allowed}
                              title={breakPerm.reason ?? 'Confirm Settlement (T+2)'}
                              onClick={() => onSettleOrder(ord.id)}
                              className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:bg-slate-100 disabled:text-slate-400 rounded whitespace-nowrap"
                            >
                              Confirm T+2
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-slate-500 whitespace-nowrap">
                            {ord.implementationShortfallBps ? `IS ${ord.implementationShortfallBps} bps` : 'Closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {amendingOrder && onAmendOrder && (
            <form
              onSubmit={handleSubmitAmend}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">
                  Amend Working Order: {amendingOrder.id} ({amendingOrder.securityDesc})
                </span>
                <button
                  type="button"
                  onClick={() => setAmendingOrderId(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
              {amendError && (
                <div role="alert" className="p-2 bg-red-50 border border-red-200 text-red-800 rounded">
                  {amendError}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="am-par" className="block font-medium text-slate-700 mb-1">
                    Amended Par ($M)
                  </label>
                  <input
                    id="am-par"
                    type="number"
                    step="0.5"
                    value={amendPar}
                    onChange={(e) => setAmendPar(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="am-lmt" className="block font-medium text-slate-700 mb-1">
                    Amended Limit Price
                  </label>
                  <input
                    id="am-lmt"
                    type="number"
                    step="0.01"
                    value={amendLimit}
                    onChange={(e) => setAmendLimit(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="am-alloc" className="block font-medium text-slate-700 mb-1">
                    Allocation Split
                  </label>
                  <input
                    id="am-alloc"
                    type="text"
                    value={amendAllocation}
                    onChange={(e) => setAmendAllocation(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="am-reason" className="block font-medium text-slate-700 mb-1">
                    Amendment Audit Reason
                  </label>
                  <input
                    id="am-reason"
                    type="text"
                    value={amendReason}
                    onChange={(e) => setAmendReason(e.target.value)}
                    placeholder="e.g. Adjusted limit +5 ticks to clear BofA offer"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                >
                  Save Order Amendment
                </button>
              </div>
            </form>
          )}
        </div>
      </Panel>

      {/* Selected Order RFQ + Immutable Audit Trail */}
      {selectedOrder && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <Panel
            title={`Dealer RFQ Quotes & Best-Execution Record · ${selectedOrder.id}`}
            subtitle="Venue price discovery & implementation shortfall evidence"
          >
            {selectedOrderFeasibility && (
              <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-700">
                  <span className="font-semibold text-slate-900">Size Feasibility &amp; Liquidity Depth:</span>{' '}
                  <span className="font-mono tabular-nums">
                    {selectedOrderFeasibility.pctOfDailyVolume}% ADV · {selectedOrderFeasibility.pctOfIssueSize}% Issue · {selectedOrderFeasibility.estDaysToLiquidate}d horizon
                  </span>
                </div>
                <StatusIndicator
                  level={
                    selectedOrderFeasibility.verdict === 'Executable T+0'
                      ? 'nominal'
                      : selectedOrderFeasibility.verdict === 'Slice Across 2-3 Days'
                        ? 'warning'
                        : 'breach'
                  }
                  label={selectedOrderFeasibility.verdict}
                />
              </div>
            )}
            {selectedOrder.rfqQuotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                Awaiting dealer RFQ responses (auto-populated upon routing).
              </p>
            ) : (
              <div className="space-y-3">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-medium">
                      <th className="py-2 pr-3">Dealer</th>
                      <th className="py-2 pr-3 text-right">Bid</th>
                      <th className="py-2 pr-3 text-right">Ask</th>
                      <th className="py-2 pr-3 text-right">Spread</th>
                      <th className="py-2 text-right">Size ($M)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {selectedOrder.rfqQuotes.map((q) => (
                      <tr key={q.dealer}>
                        <td className="py-2 pr-3 font-sans font-medium text-slate-900">{q.dealer}</td>
                        <td className="py-2 pr-3 text-right">{q.bidPrice.toFixed(2)}</td>
                        <td className="py-2 pr-3 text-right">{q.askPrice.toFixed(2)}</td>
                        <td className="py-2 pr-3 text-right">{q.spreadBps} bps</td>
                        <td className="py-2 text-right">${q.sizeUsdM}M</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {selectedBestEx && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Best-Execution Audit (TR-07)</span>
                      <StatusIndicator
                        level={selectedBestEx.compliant ? 'nominal' : 'warning'}
                        label={selectedBestEx.verdict}
                      />
                    </div>
                    <p className="text-slate-600">{selectedBestEx.summary}</p>
                  </div>
                )}
              </div>
            )}
          </Panel>

          <Panel
            title={`Immutable Order Audit Trail · ${selectedOrder.id}`}
            subtitle="Full lifecycle from creation & pre-trade compliance to amendment and execution"
          >
            <div className="space-y-2.5 text-xs">
              {selectedOrder.auditTrail.map((step, i) => (
                <div key={i} className="pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between font-medium text-slate-900">
                    <span>
                      {step.action} · {step.actorName} ({step.actorRole})
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{step.timestamp}</span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{step.details}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Settlement Breaks & Approved Counterparties + TCA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <Panel
          title="Post-Trade Settlement &amp; Reconciliation Break Queue"
          subtitle="Operations ownership with mandatory closure evidence"
        >
          {!breakPerm.allowed && (
            <div className="mb-3">
              <PermissionNotice message={breakPerm.reason ?? ''} />
            </div>
          )}
          <div className="space-y-3 text-xs">
            {tradeBreaks.map((brk) => (
              <div key={brk.id} className="p-3 border border-slate-200 rounded-md space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">
                    {brk.id} · {brk.orderId}
                  </span>
                  <StatusIndicator
                    level={brk.status === 'Resolved' ? 'nominal' : brk.severity === 'High' ? 'breach' : 'warning'}
                    label={`${brk.status} (${brk.severity})`}
                  />
                </div>
                <div className="font-medium text-slate-800">
                  {brk.breakType} — {brk.securityDesc}
                </div>
                <p className="text-slate-600">{brk.rootCause}</p>
                {brk.status !== 'Resolved' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      aria-label={`Resolution evidence for ${brk.id}`}
                      value={breakEvidenceMap[brk.id] ?? ''}
                      onChange={(e) => setBreakEvidenceMap((p) => ({ ...p, [brk.id]: e.target.value }))}
                      placeholder="Enter custodian confirmation / closure evidence..."
                      className="flex-1 px-2.5 py-1 border border-slate-300 rounded text-xs"
                    />
                    <button
                      type="button"
                      disabled={!breakPerm.allowed}
                      onClick={() =>
                        onResolveBreak(
                          brk.id,
                          breakEvidenceMap[brk.id]?.trim() || 'Confirmed amended ticket matched State Street SSI.'
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                    >
                      Resolve Break
                    </button>
                  </div>
                ) : (
                  <div className="text-emerald-800 bg-emerald-50 p-2 rounded">
                    Closure Evidence: {brk.closureEvidence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Dealer Execution Quality (TCA) &amp; Counterparty Limits (TR-04)"
          subtitle="Broker execution cost vs benchmark mid, channel mix, and counterparty exposure"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <div>
                <div className="text-slate-500">Executed Par</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  ${tcaChannelStats.totalFilledPar.toFixed(1)}M ({tcaChannelStats.filledCount} fills)
                </div>
              </div>
              <div>
                <div className="text-slate-500">Realized Avg IS</div>
                <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                  {tcaChannelStats.avgIs.toFixed(2)} bps
                </div>
              </div>
              <div>
                <div className="text-slate-500">Voice Tickets</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                  {tcaChannelStats.voiceCount} / {orders.length} orders
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 pr-3">Dealer &amp; SSI (TR-05)</th>
                    <th className="py-2 pr-3">Rating</th>
                    <th className="py-2 pr-3 text-right">Exposure / Limit</th>
                    <th className="py-2 pr-3 text-right">Avg IS</th>
                    <th className="py-2 text-right">T+2 Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {counterparties.map((cp) => (
                    <tr key={cp.dealerName}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{cp.dealerName}</div>
                        {cp.settlementInstruction && (
                          <div className="text-[11px] font-mono text-slate-500">{cp.settlementInstruction}</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{cp.rating}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        ${cp.currentExposureUsdM.toFixed(1)}M / ${cp.creditLimitUsdM}M
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {cp.avgExecutionShortfallBps.toFixed(1)} bps
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusIndicator
                          level={cp.settlementT2Status === 'Normal' ? 'nominal' : 'warning'}
                          label={cp.settlementT2Status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      </div>

      {/* Live Dealer Inventory & Axe Tape (TR-02) + Corporate Actions Queue (TR-06) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <Panel
          title="Live Dealer Inventory &amp; Axe Tape (TR-02)"
          subtitle="Streaming institutional dealer liquidity across Tradeweb, MarketAxess & Bloomberg ALLQ"
          action={
            <input
              type="search"
              aria-label="Filter dealer axes"
              value={axeFilter}
              onChange={(e) => setAxeFilter(e.target.value)}
              placeholder="Filter dealer or bond..."
              className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
            />
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Dealer · Venue</th>
                  <th className="py-2 pr-3">Security · Axe</th>
                  <th className="py-2 pr-3 text-right">Bid / Ask</th>
                  <th className="py-2 pr-3 text-right">Size ($M)</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAxes.map((axe) => (
                  <tr key={axe.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{axe.dealer}</div>
                      <div className="text-[11px] text-slate-500">
                        {axe.venue} · {axe.freshness}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-800">{axe.securityDesc}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {axe.axeSide} · {axe.oasBps} bps OAS
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {axe.bidPrice.toFixed(2)} / {axe.askPrice.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">${axe.sizeUsdM.toFixed(1)}M</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {onCreateVoiceTicket && (
                        <button
                          type="button"
                          disabled={!canCaptureTicket}
                          onClick={() => handlePrefillFromAxe(axe)}
                          className="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 rounded whitespace-nowrap"
                        >
                          Pre-Fill Ticket
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Corporate Actions &amp; Coupon Settlement Queue (TR-06)"
          subtitle="Custody event verification and cash crediting under Operations & Compliance segregation"
        >
          {corporateActions.length === 0 ? (
            <p className="text-xs text-slate-500">No upcoming corporate actions scheduled.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {corporateActions.map((ca) => (
                <div key={ca.id} className="p-3 border border-slate-200 rounded-md space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {ca.id} · {ca.actionType}
                    </span>
                    <StatusIndicator
                      level={ca.status === 'Verified & Posted' ? 'nominal' : 'pending'}
                      label={ca.status}
                    />
                  </div>
                  <div className="font-medium text-slate-800">{ca.securityDesc}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                    <span>
                      Ex {ca.exDate} · Pay {ca.payDate} · Cash Impact{' '}
                      <span className="font-mono font-semibold text-emerald-700">+${ca.cashImpactUsdM.toFixed(2)}M</span>
                    </span>
                    {ca.status !== 'Verified & Posted' && onProcessCorporateAction ? (
                      <button
                        type="button"
                        disabled={!breakPerm.allowed}
                        title={breakPerm.reason}
                        onClick={() => onProcessCorporateAction(ca.id)}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 rounded whitespace-nowrap"
                      >
                        Verify &amp; Post Cash
                      </button>
                    ) : (
                      ca.verifiedBy && <span className="text-emerald-800">Posted by {ca.verifiedBy}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

