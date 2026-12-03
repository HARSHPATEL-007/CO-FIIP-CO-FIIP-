import React from 'react';
import {
  Activity,
  Briefcase,
  FileText,
  Globe,
  Layers,
  Repeat,
  ShieldCheck,
  Database,
} from 'lucide-react';
import { Portfolio } from '../domain/types';

export type WorkspaceId =
  | 'overview'
  | 'mandates'
  | 'research'
  | 'portfolio'
  | 'trading'
  | 'risk'
  | 'governance'
  | 'platform';

const NAV_ITEMS: Array<{ id: WorkspaceId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Executive & ERM', icon: Activity },
  { id: 'mandates', label: 'Mandates & Clients', icon: FileText },
  { id: 'research', label: 'Research & AI Briefs', icon: Layers },
  { id: 'portfolio', label: 'Portfolio & What-If', icon: Briefcase },
  { id: 'trading', label: 'Trading & OMS', icon: Repeat },
  { id: 'risk', label: 'Risk & Stress Lab', icon: ShieldCheck },
  { id: 'governance', label: 'Data, AI & Reporting', icon: Database },
  { id: 'platform', label: 'Platform, API & Scale', icon: Globe },
];

export function Sidebar({
  activeWorkspace,
  onSelectWorkspace,
  portfolios,
  activePortfolioId,
  onSelectPortfolio,
  openExceptionCount,
  pendingReviewCount,
  mobileOpen,
  onCloseMobile,
}: {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (id: WorkspaceId) => void;
  portfolios: Portfolio[];
  activePortfolioId: string;
  onSelectPortfolio: (id: string) => void;
  openExceptionCount: number;
  pendingReviewCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Primary Platform Navigation"
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[252px] shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 h-14 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
            CO-FIIP
          </span>
          <span className="text-xs font-mono text-slate-500">Fiduciary OS</span>
        </div>

        <div className="px-4 py-3.5 border-b border-slate-200">
          <label htmlFor="active-portfolio-select" className="block text-xs font-medium text-slate-500 mb-1.5">
            Active Portfolio
          </label>
          <select
            id="active-portfolio-select"
            value={activePortfolioId}
            onChange={(e) => onSelectPortfolio(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeWorkspace;
            const countLabel =
              item.id === 'overview' && openExceptionCount > 0
                ? openExceptionCount
                : item.id === 'research' && pendingReviewCount > 0
                  ? pendingReviewCount
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectWorkspace(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors text-left focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-300' : 'text-slate-500'}`} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {countLabel !== null && (
                  <span
                    className={`font-mono tabular-nums text-[11px] shrink-0 ${
                      isActive ? 'text-blue-200' : 'text-amber-700'
                    }`}
                  >
                    {countLabel}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="flex items-center justify-between">
            <span>Books &amp; Records</span>
            <span className="font-mono text-slate-700">Reconciled</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Snapshot</span>
            <span className="font-mono tabular-nums text-slate-700">14:30 UTC</span>
          </div>
        </div>
      </aside>
    </>
  );
}
