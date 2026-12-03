import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Menu, ShieldCheck, X } from 'lucide-react';
import { ClientRecord, ClientServiceInquiry, CustomerWorkspaceId, Portfolio, UserRole } from '../../domain/types';

export function CustomerLandingPage({
  clients,
  portfolios,
  totalAumUsdM,
  portfolioNavs,
  onEnterClientPortal,
  onEnterFiduciaryDesk,
  onSubmitInquiry,
}: {
  clients: ClientRecord[];
  portfolios: Portfolio[];
  totalAumUsdM: number;
  portfolioNavs: Record<string, number>;
  onEnterClientPortal: (portfolioId: string, initialTab?: CustomerWorkspaceId) => void;
  onEnterFiduciaryDesk: (role: UserRole) => void;
  onSubmitInquiry: (inquiry: Omit<ClientServiceInquiry, 'id' | 'createdAt' | 'status'>) => string;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInTab, setSignInTab] = useState<'client' | 'team'>('client');
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(portfolios[0]?.id ?? 'port-01');
  const [clientEmailInput, setClientEmailInput] = useState('h.lindqvist@nset-endowment.org');
  const [selectedTeamRole, setSelectedTeamRole] = useState<UserRole>(UserRole.PortfolioManager);

  const [heroImgError, setHeroImgError] = useState(false);
  const [briefingImgError, setBriefingImgError] = useState(false);

  // Consultation / Onboarding Request Form
  const [senderName, setSenderName] = useState('');
  const [organization, setOrganization] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [topic, setTopic] = useState<ClientServiceInquiry['topic']>('Onboarding');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !organization.trim() || !senderEmail.trim() || !message.trim()) {
      setFormError('Please complete your name, organization, work email, and inquiry details.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      setFormError('Please enter a valid work email address.');
      return;
    }
    setFormError(null);
    const refId = onSubmitInquiry({
      clientId: clients[0]?.id ?? 'cli-01',
      senderName: senderName.trim(),
      organization: organization.trim(),
      senderEmail: senderEmail.trim(),
      topic,
      message: message.trim(),
    });
    setSubmittedRef(refId);
    setSenderName('');
    setOrganization('');
    setSenderEmail('');
    setMessage('');
  };

  const handleClientLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSignInModalOpen(false);
    onEnterClientPortal(selectedPortfolioId);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CO-FIIP
          </a>

          <nav aria-label="Primary Site Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#mandate-protection" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Mandate Protection
            </a>
            <a href="#reporting-trust" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Statements &amp; AI
            </a>
            <a href="#contact" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSignInTab('client');
                setSignInModalOpen(true);
              }}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Client Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle site navigation"
              aria-expanded={mobileNavOpen}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 text-sm font-medium text-slate-700">
            <a href="#capabilities" onClick={() => setMobileNavOpen(false)} className="block py-1.5">
              Capabilities
            </a>
            <a href="#mandate-protection" onClick={() => setMobileNavOpen(false)} className="block py-1.5">
              Mandate Protection
            </a>
            <a href="#reporting-trust" onClick={() => setMobileNavOpen(false)} className="block py-1.5">
              Statements &amp; AI
            </a>
            <a href="#contact" onClick={() => setMobileNavOpen(false)} className="block py-1.5">
              Contact
            </a>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-4 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="text-xs font-medium text-slate-500">
                Client-Owned Fixed Income Stewardship · Institutional &amp; Endowment Accounts
              </div>
              <h1
                className="font-display font-semibold text-slate-900 tracking-tight leading-[1.12] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)' }}
              >
                Fixed-income stewardship built around your mandate
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-[60ch]">
                Track every bond holding, verify pre-trade investment restrictions in real time, model
                interest-rate stress scenarios, and download custody-reconciled statements from one
                dedicated client portal.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterClientPortal(selectedPortfolioId)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  Enter Client Portal
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a
                  href="#contact"
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Schedule Fiduciary Review
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[260px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 relative">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/hero_fiduciary_architecture_1796275249662.jpg"
                    alt="Institutional fixed income stewardship boardroom overlooking calm harbor water"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col justify-end p-8 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white">
                    <ShieldCheck className="w-10 h-10 text-blue-300 mb-3" aria-hidden="true" />
                    <div className="text-lg font-semibold">Client-Owned Fixed Income Portal</div>
                    <div className="text-sm text-slate-300 mt-1">
                      Custody-reconciled reporting, strict mandate guardrails, and daily liquidity visibility.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-metric proof strip directly below hero */}
          <div className="mt-10 bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs text-slate-500">Client Assets Under Mandate</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
                ${totalAumUsdM.toFixed(1)}M
              </div>
              <div className="text-xs text-slate-500 mt-1">Reconciled daily to custodian books</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Enforced Mandate Controls</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
                23 Rules
              </div>
              <div className="text-xs text-slate-500 mt-1">Checked pre-trade before order routing</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">5-Day Redemption Coverage</div>
              <div className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1">
                4.94x
              </div>
              <div className="text-xs text-slate-500 mt-1">Measured under 20% outflow stress</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">AI Governance Standard</div>
              <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
                100%
              </div>
              <div className="text-xs text-slate-500 mt-1">Human &amp; compliance review before release</div>
            </div>
          </div>
        </section>

        {/* Capabilities Asymmetric Grid */}
        <section id="capabilities" className="max-w-[1280px] mx-auto px-4 lg:px-8 py-12 border-t border-slate-200">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
              Full portfolio visibility from coupon income to risk limits
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Every rule in your Investment Policy Statement is codified directly into portfolio
              construction, execution, and quarterly reporting.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div id="mandate-protection" className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div>
                <div className="text-xs font-mono text-blue-700">01. Mandate-Bound Portfolio Control</div>
                <h3 className="text-lg font-semibold text-slate-900 mt-2">
                  Your investment guidelines enforced before every trade
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Review your active duration bands, credit quality floors, sector limits, ESG
                  exclusions, and restricted issuer lists anytime. Propose guideline amendments
                  directly from your portal with full version history preserved for audit.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Duration Guardrail</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">4.5–7.2 yrs</div>
                </div>
                <div>
                  <div className="text-slate-500">Single-Issuer Cap</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">&lt;= 8.0% NAV</div>
                </div>
                <div>
                  <div className="text-slate-500">Restricted Lists</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Hard Pre-Trade Block</div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div>
                <div className="text-xs font-mono text-blue-700">02. Interactive Stress Protection</div>
                <h3 className="text-lg font-semibold text-slate-900 mt-2">
                  Test rate &amp; credit shocks on your holdings
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Run parallel yield-curve shifts, inflation stagflation shocks, and redemption
                  liquidity coverage checks without waiting for quarter-end PDFs.
                </p>
              </div>
              <div className="pt-4 border-t border-slate-100 text-xs text-slate-600">
                Includes key-rate duration sensitivity across 2Y, 5Y, 10Y, and 30Y curve tenors.
              </div>
            </div>

            <div id="reporting-trust" className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-8">
                <div className="text-xs font-mono text-blue-700">03. Audited Statements &amp; Governed AI Commentary</div>
                <h3 className="text-lg font-semibold text-slate-900 mt-2">
                  Custody-reconciled performance attribution with plain-language explanations
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Every statement links directly to its custody snapshot, mandate version, and
                  benchmark attribution breakdown. Client account identifiers are automatically
                  redacted before AI narrative drafting, and Compliance signs off before release.
                </p>
              </div>
              <div className="md:col-span-4 flex md:justify-end">
                <button
                  type="button"
                  onClick={() => onEnterClientPortal(selectedPortfolioId, 'reports')}
                  className="px-4 py-2.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Inspect Live Client Statements
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Stewardship Briefing + Consultation Request Form */}
        <section id="contact" className="max-w-[1280px] mx-auto px-4 lg:px-8 py-12 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="h-64 lg:h-72 bg-slate-100 overflow-hidden">
                {!briefingImgError ? (
                  <img
                    src="/src/assets/images/client_stewardship_briefing_1796275253287.jpg"
                    alt="Client fiduciary stewardship review with bound portfolio statement"
                    referrerPolicy="no-referrer"
                    onError={() => setBriefingImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-800 text-white p-6 text-sm">
                    Dedicated Fiduciary Client Advisory Desk
                  </div>
                )}
              </div>
              <div className="p-6 space-y-3 text-sm">
                <div className="font-semibold text-slate-900">Active Institutional Client Accounts</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Existing endowment, sovereign, and pension clients can sign in immediately to
                  inspect live portfolios or test mandate rules. Prospective institutional mandates
                  can submit a consultation inquiry on the right.
                </p>
                <div className="pt-2 space-y-1.5 text-xs text-slate-700 border-t border-slate-100">
                  <div>
                    Nordic Sovereign Endowment Trust · Core IG Mandate (
                    <span className="font-mono tabular-nums">
                      ${(portfolioNavs['port-01'] ?? 454.4).toFixed(1)}M
                    </span>
                    )
                  </div>
                  <div>
                    Pacific Maritime Pension Reserve · LDI Long Credit (
                    <span className="font-mono tabular-nums">
                      ${(portfolioNavs['port-02'] ?? 318.0).toFixed(1)}M
                    </span>
                    )
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                Request Mandate Onboarding or Client Consultation
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Submit a mandate inquiry, liquidity notice, or portal onboarding request to our client stewardship desk.
              </p>

              <form onSubmit={handleInquirySubmit} className="mt-5 space-y-4 text-xs">
                {formError && (
                  <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-md text-red-800">
                    {formError}
                  </div>
                )}
                {submittedRef && (
                  <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>
                      Inquiry <span className="font-mono font-semibold">{submittedRef}</span> received and logged for our Client Service team.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lead-name" className="block font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g. Henrik Lindqvist"
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-org" className="block font-medium text-slate-700 mb-1">
                      Institution / Organization
                    </label>
                    <input
                      id="lead-org"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="e.g. Nordic Sovereign Endowment"
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lead-email" className="block font-medium text-slate-700 mb-1">
                      Work Email
                    </label>
                    <input
                      id="lead-email"
                      type="email"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="name@institution.org"
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-topic" className="block font-medium text-slate-700 mb-1">
                      Inquiry Topic
                    </label>
                    <select
                      id="lead-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as ClientServiceInquiry['topic'])}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Onboarding">New Mandate Onboarding</option>
                      <option value="Mandate Consultation">Mandate Guidelines Consultation</option>
                      <option value="Redemption / Cash Notice">Liquidity / Redemption Notice</option>
                      <option value="Statement Question">Statement &amp; Attribution Question</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="lead-msg" className="block font-medium text-slate-700 mb-1">
                    Mandate Objectives or Questions
                  </label>
                  <textarea
                    id="lead-msg"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Outline your target duration, credit rating floor, liquidity requirements, or reporting schedule..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Submit Consultation Request
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="font-display font-bold text-sm text-slate-900">CO-FIIP</span>
            <span>Client-Owned Fixed Income Intelligence Platform · Custody-Reconciled Reporting</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#capabilities" className="hover:text-slate-800">Capabilities</a>
            <a href="#mandate-protection" className="hover:text-slate-800">Mandate Protection</a>
            <a href="#contact" className="hover:text-slate-800">Contact</a>
            <button
              type="button"
              onClick={() => {
                setSignInTab('team');
                setSignInModalOpen(true);
              }}
              className="text-slate-700 font-medium hover:text-blue-700 underline underline-offset-4"
            >
              Internal Fiduciary Desk
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Sign-In Modal (Only opens on explicit click) */}
      {signInModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <h2 id="signin-dialog-title" className="text-base font-semibold text-slate-900">
                  Access CO-FIIP Workspace
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSignInModalOpen(false)}
                aria-label="Close sign in dialog"
                className="p-1 text-slate-500 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setSignInTab('client')}
                className={`py-1.5 font-medium rounded-md transition-colors ${
                  signInTab === 'client' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Client Portal
              </button>
              <button
                type="button"
                onClick={() => setSignInTab('team')}
                className={`py-1.5 font-medium rounded-md transition-colors ${
                  signInTab === 'team' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Fiduciary Team Desk
              </button>
            </div>

            {signInTab === 'client' ? (
              <form onSubmit={handleClientLoginSubmit} className="space-y-4 text-xs">
                <div>
                  <label htmlFor="portal-account-select" className="block font-medium text-slate-700 mb-1">
                    Select Client Mandate Account
                  </label>
                  <select
                    id="portal-account-select"
                    value={selectedPortfolioId}
                    onChange={(e) => {
                      setSelectedPortfolioId(e.target.value);
                      setClientEmailInput(
                        e.target.value === 'port-01'
                          ? 'h.lindqvist@nset-endowment.org'
                          : 'm.vance@pmpr-pension.org'
                      );
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-medium"
                  >
                    {portfolios.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="portal-email-input" className="block font-medium text-slate-700 mb-1">
                    Client Fiduciary Email
                  </label>
                  <input
                    id="portal-email-input"
                    type="email"
                    value={clientEmailInput}
                    onChange={(e) => setClientEmailInput(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
                >
                  Sign In to Client Portal
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <label htmlFor="team-role-select" className="block font-medium text-slate-700 mb-1">
                    Internal Governance Role
                  </label>
                  <select
                    id="team-role-select"
                    value={selectedTeamRole}
                    onChange={(e) => setSelectedTeamRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-medium"
                  >
                    {Object.values(UserRole).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-slate-500">
                  Opens the full internal investment, OMS, compliance, risk, data lineage, and MAS AI
                  governance desk with role-based segregation of duties.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    onEnterFiduciaryDesk(selectedTeamRole);
                  }}
                  className="w-full py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
                >
                  Open Fiduciary Team Desk
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
