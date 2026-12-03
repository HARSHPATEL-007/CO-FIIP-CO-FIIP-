import React from 'react';
import { KeyRateBreakdown } from '../../domain/types';

export function KeyRateBarChart({
  before,
  after,
}: {
  before: KeyRateBreakdown;
  after?: KeyRateBreakdown;
}) {
  const tenors: Array<{ key: keyof KeyRateBreakdown; label: string }> = [
    { key: 'y2', label: '2Y Tenor' },
    { key: 'y5', label: '5Y Tenor' },
    { key: 'y10', label: '10Y Tenor' },
    { key: 'y30', label: '30Y Tenor' },
  ];

  const maxVal = Math.max(
    1,
    ...tenors.map((t) => Math.max(before[t.key], after ? after[t.key] : 0))
  );

  return (
    <div className="space-y-3" aria-label="Key-Rate Duration Exposure Breakdown">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Key-Rate Duration Contribution (Years)</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-slate-700 inline-block rounded-xs" />
            <span>Current</span>
          </span>
          {after && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-blue-600 inline-block rounded-xs" />
              <span>Post-Trade</span>
            </span>
          )}
        </div>
      </div>
      <div className="space-y-2.5">
        {tenors.map((t) => {
          const bVal = before[t.key];
          const aVal = after ? after[t.key] : null;
          const bPct = Math.min(100, (bVal / maxVal) * 100);
          const aPct = aVal !== null ? Math.min(100, (aVal / maxVal) * 100) : 0;

          return (
            <div key={t.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{t.label}</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {bVal.toFixed(2)}y
                  {aVal !== null && (
                    <span className="text-blue-700 ml-2">
                      → {aVal.toFixed(2)}y ({aVal - bVal >= 0 ? '+' : ''}
                      {(aVal - bVal).toFixed(2)}y)
                    </span>
                  )}
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2 bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-slate-700 transition-all duration-200"
                    style={{ width: `${bPct}%` }}
                  />
                </div>
                {aVal !== null && (
                  <div className="h-2 bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${aPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AttributionWaterfallChart({
  attributionBps,
}: {
  attributionBps: {
    ratesDuration: number;
    yieldCurve: number;
    creditSpread: number;
    sectorAllocation: number;
    securitySelection: number;
    carryAndRoll: number;
    transactionCosts: number;
  };
}) {
  const items = [
    { label: 'Rates Dur', value: attributionBps.ratesDuration },
    { label: 'Curve', value: attributionBps.yieldCurve },
    { label: 'Spread', value: attributionBps.creditSpread },
    { label: 'Sector', value: attributionBps.sectorAllocation },
    { label: 'Selection', value: attributionBps.securitySelection },
    { label: 'Carry', value: attributionBps.carryAndRoll },
    { label: 'Costs', value: attributionBps.transactionCosts },
  ];

  const maxAbs = Math.max(15, ...items.map((i) => Math.abs(i.value)));

  return (
    <div className="w-full" aria-label="Return Attribution Breakdown">
      <svg viewBox="0 0 640 212" className="w-full h-48" role="img">
        <line x1="30" y1="100" x2="615" y2="100" stroke="#CBD5E1" strokeWidth="1" />
        {items.map((item, idx) => {
          const x = 44 + idx * 82;
          const barH = (Math.abs(item.value) / maxAbs) * 62;
          const isNeg = item.value < 0;
          const y = isNeg ? 100 : 100 - barH;
          const fill = isNeg ? '#DC2626' : '#1D4ED8';
          return (
            <g key={item.label}>
              <rect x={x} y={y} width="44" height={Math.max(3, barH)} rx="2" fill={fill} />
              <text
                x={x + 22}
                y={isNeg ? y + barH + 15 : y - 6}
                textAnchor="middle"
                fontSize="11"
                fontFamily="IBM Plex Mono, monospace"
                fill={isNeg ? '#B91C1C' : '#0F172A'}
              >
                {item.value > 0 ? `+${item.value}` : item.value}
              </text>
              <text
                x={x + 22}
                y="198"
                textAnchor="middle"
                fontSize="11"
                fontFamily="DM Sans, sans-serif"
                fill="#475569"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function DataLineageDiagram() {
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 860 185" className="w-full min-w-[680px] h-44" role="img" aria-label="Enterprise Data Lineage Flow">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
          </marker>
        </defs>

        {/* Stage 1: Sources */}
        <rect x="10" y="14" width="175" height="44" rx="4" fill="#F8FAFC" stroke="#CBD5E1" />
        <text x="22" y="34" fontSize="11" fontWeight="600" fill="#0F172A">ICE / TRACE Pricing</text>
        <text x="22" y="49" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#64748B">Freshness: 2m · 98.9%</text>

        <rect x="10" y="70" width="175" height="44" rx="4" fill="#F8FAFC" stroke="#CBD5E1" />
        <text x="22" y="90" fontSize="11" fontWeight="600" fill="#0F172A">Bloomberg Sec Master</text>
        <text x="22" y="105" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#64748B">Freshness: 4m · 99.6%</text>

        <rect x="10" y="126" width="175" height="44" rx="4" fill="#F8FAFC" stroke="#CBD5E1" />
        <text x="22" y="146" fontSize="11" fontWeight="600" fill="#0F172A">State Street Custody</text>
        <text x="22" y="161" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#64748B">Official Books · 99.8%</text>

        {/* Arrows 1 -> 2 */}
        <line x1="185" y1="36" x2="245" y2="85" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />
        <line x1="185" y1="92" x2="245" y2="92" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />
        <line x1="185" y1="148" x2="245" y2="99" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />

        {/* Stage 2: Golden Master */}
        <rect x="248" y="42" width="188" height="100" rx="6" fill="#EFF6FF" stroke="#93C5FD" />
        <text x="262" y="66" fontSize="12" fontWeight="600" fill="#1E3A8A">Golden Source Hub</text>
        <text x="262" y="84" fontSize="10.5" fill="#1E40AF">8 Validation Gates Active</text>
        <text x="262" y="101" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#1D4ED8">SNAP-20261202-1430Z</text>
        <text x="262" y="122" fontSize="10" fill="#334155">Stale / Recon Exceptions -&gt; Queue</text>

        {/* Arrows 2 -> 3 */}
        <line x1="436" y1="74" x2="496" y2="52" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />
        <line x1="436" y1="110" x2="496" y2="130" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />

        {/* Stage 3: Analytics & AI Gate */}
        <rect x="498" y="20" width="175" height="62" rx="4" fill="#FFFFFF" stroke="#CBD5E1" />
        <text x="512" y="42" fontSize="11" fontWeight="600" fill="#0F172A">Risk &amp; Compliance Engine</text>
        <text x="512" y="58" fontSize="10" fill="#475569">Duration, VaR, Pre-Trade Rules</text>
        <text x="512" y="72" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#16A34A">Mandate v3.2 Bound</text>

        <rect x="498" y="102" width="175" height="62" rx="4" fill="#FFFFFF" stroke="#CBD5E1" />
        <text x="512" y="124" fontSize="11" fontWeight="600" fill="#0F172A">Governed AI Layer</text>
        <text x="512" y="140" fontSize="10" fill="#475569">DA-09 PII Redaction + Citations</text>
        <text x="512" y="154" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#1D4ED8">100% Human Review Gate</text>

        {/* Arrows 3 -> 4 */}
        <line x1="673" y1="51" x2="718" y2="85" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />
        <line x1="673" y1="133" x2="718" y2="99" stroke="#64748B" strokeWidth="1.2" markerEnd="url(#arrow)" />

        {/* Stage 4: Outputs */}
        <rect x="720" y="52" width="130" height="80" rx="6" fill="#0F172A" />
        <text x="734" y="76" fontSize="11.5" fontWeight="600" fill="#FFFFFF">Client Output</text>
        <text x="734" y="94" fontSize="10" fill="#CBD5E1">Attribution Pack</text>
        <text x="734" y="109" fontSize="10" fill="#CBD5E1">Audit Decision Log</text>
        <text x="734" y="124" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fill="#93C5FD">Compliance Approved</text>
      </svg>
    </div>
  );
}
