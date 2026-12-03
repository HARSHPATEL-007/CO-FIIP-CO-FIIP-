import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ClientRecord, CustomerWorkspaceId, Mandate, Portfolio } from '../../domain/types';

const NAV_TABS: Array<{ id: CustomerWorkspaceId; label: string }> = [
  { id: 'portfolio', label: 'My Portfolio' },
  { id: 'holdings', label: 'Holdings & Income' },
  { id: 'mandate', label: 'Mandate Guardrails' },
  { id: 'stress', label: 'Stress Simulator' },
  { id: 'reports', label: 'Statements & Support' },
];

export function CustomerPortalShell({
  activeTab,
  onSelectTab,
  portfolios,
  activePortfolio,
  activeClient,
  activeMandate,
  onSelectPortfolio,
  onSwitchToFiduciaryDesk,
  onSignOut,
  children,
}: {
  activeTab: CustomerWorkspaceId;
  onSelectTab: (tab: CustomerWorkspaceId) => void;
  portfolios: Portfolio[];
  activePortfolio: Portfolio;
  activeClient: ClientRecord;
  activeMandate: Mandate;
  onSelectPortfolio: (id: string) => void;
  onSwitchToFiduciaryDesk: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Customer Portal Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onSignOut}
            className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            CO-FIIP
          </button>

          <nav aria-label="Customer Portal Navigation" className="hidden lg:flex items-center gap-6">
            {NAV_TABS.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    active
                      ? 'text-blue-700 border-blue-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onSignOut}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Open portal navigation"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {NAV_TABS.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm font-medium rounded-md ${
                    active ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Workspace Account Toolbar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {activeClient.name} · Account {activeMandate.accountCode} · Mandate {activeMandate.currentVersion}
            </div>
            <div className="text-sm font-semibold text-slate-900 truncate">{activePortfolio.name}</div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto min-w-0">
            <div className="flex items-center gap-2 min-w-0 max-w-full flex-1 sm:flex-initial">
              <label htmlFor="client-account-switcher" className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                Client Account
              </label>
              <select
                id="client-account-switcher"
                value={activePortfolio.id}
                onChange={(e) => onSelectPortfolio(e.target.value)}
                className="min-w-0 max-w-full w-full sm:w-auto truncate px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md"
              >
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={onSwitchToFiduciaryDesk}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0"
            >
              Fiduciary Team Desk
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 lg:px-8 py-6 lg:py-8">
        {children}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5">
        <div className="max-w-[1360px] mx-auto px-4 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            Official Custody Reconciliation · Snapshot 14:30 UTC · {activeClient.governanceOwner}
          </span>
          <span>
            Management Fee: <span className="font-mono tabular-nums">{activeClient.feeScheduleBps} bps p.a.</span> · Base Currency {activeClient.baseCurrency}
          </span>
        </div>
      </footer>
    </div>
  );
}
