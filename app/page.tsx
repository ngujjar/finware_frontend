'use client'

import { useState } from 'react'
import { PaymentsPanel } from '@/components/payments-panel'
import { OpsConsole } from '@/components/ops-console'
import {
  Activity,
  Bell,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Search,
  Settings2,
  WalletCards,
  X,
  Zap,
  Radio,
} from 'lucide-react'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Payments', icon: CreditCard },
  { label: 'Ledger & events', icon: WalletCards },
  { label: 'Operator console', icon: Radio },
]

export default function Page() {
  const [active, setActive] = useState('Overview')
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Zap /></div>
          <span>FinCore</span>
          <span className="brand-tag">DEMO</span>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X /></button>
        </div>
        <div className="workspace">
          <div className="workspace-avatar">F</div>
          <div>
            <strong>FinCore portfolio</strong>
            <span>Interview demo workspace</span>
          </div>
          <ChevronDown />
        </div>
        <nav aria-label="Primary navigation">
          <p className="nav-label">Workspace</p>
          {navItems.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-item ${active === label ? 'active' : ''}`}
              onClick={() => {
                setActive(label)
                setMobileOpen(false)
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item"><Settings2 />Settings</button>
          <div className="user-card">
            <div className="user-avatar">OP</div>
            <div><strong>Operator</strong><span>Dashboard OIDC</span></div>
            <MoreHorizontal />
          </div>
        </div>
      </aside>
      {mobileOpen && <button className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" />}
      <section className="main-content">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><strong>{active}</strong></div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Search"><Search /></button>
            <button className="icon-button notification" aria-label="Notifications"><Bell /><i /></button>
            <div className="top-avatar">OP</div>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">FinCore · portfolio demo</p>
              <h1>{active}</h1>
              <p className="heading-sub">
                Payments, ledger, and outbox views call the real Spring Boot API. Capture is an internal book entry, not
                a card-network settlement. Refund after capture is not implemented.
              </p>
            </div>
          </div>

          {active === 'Overview' ? (
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h2>What this demo proves</h2>
                  <p>No fabricated KPI tiles — use Operator console for live mutations.</p>
                </div>
                <Activity className="panel-icon" />
              </div>
              <ul className="payments-state">
                <li>Merchant-scoped payments with idempotent create and transitions</li>
                <li>CANCELLED as void-before-capture</li>
                <li>CAPTURED posts balanced PLATFORM_CLEARING / MERCHANT_COLLECTION ledger rows</li>
                <li>Transactional outbox events and optional Kafka consumer projection</li>
                <li>Dashboard auth via Google ID token BFF (no merchant API keys in the browser)</li>
              </ul>
            </article>
          ) : null}

          {active === 'Payments' ? <PaymentsPanel /> : null}

          {active === 'Ledger & events' || active === 'Operator console' ? (
            <article className="panel transactions-panel">
              <OpsConsole />
            </article>
          ) : null}
        </div>
      </section>
    </main>
  )
}
