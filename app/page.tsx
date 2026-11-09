'use client'

import { useState } from 'react'
import { PaymentsPanel } from '@/components/payments-panel'
import {
  Activity,
  ArrowDownLeft,
  Bell,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Database,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  WalletCards,
  X,
  Zap,
} from 'lucide-react'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Payments', icon: CreditCard },
  { label: 'Ledger', icon: WalletCards },
  { label: 'Reconciliation', icon: GitCompareArrows },
  { label: 'Monitoring', icon: Activity },
]

function TrendChart() {
  return (
    <div className="trend-chart" aria-label="Payment volume trend chart">
      <div className="chart-grid"><span /><span /><span /><span /></div>
      <svg viewBox="0 0 620 160" preserveAspectRatio="none" role="img" aria-label="Payment volume rising over the last 30 days">
        <defs>
          <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-fill)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--chart-fill)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0,136 C30,126 43,130 68,118 S103,105 124,111 S151,118 172,97 S202,102 223,88 S250,72 271,81 S300,91 320,69 S348,63 367,74 S390,79 408,57 S437,60 456,45 S480,40 500,48 S520,24 542,33 S570,20 590,26 S606,12 620,8 L620,160 L0,160 Z" fill="url(#fill)" />
        <path d="M0,136 C30,126 43,130 68,118 S103,105 124,111 S151,118 172,97 S202,102 223,88 S250,72 271,81 S300,91 320,69 S348,63 367,74 S390,79 408,57 S437,60 456,45 S480,40 500,48 S520,24 542,33 S570,20 590,26 S606,12 620,8" fill="none" stroke="var(--chart-line)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="chart-labels"><span>Sep 19</span><span>Sep 26</span><span>Oct 03</span><span>Oct 10</span><span>Oct 18</span></div>
    </div>
  )
}

export default function Page() {
  const [active, setActive] = useState('Overview')
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="brand"><div className="brand-mark"><Zap /></div><span>Meridian</span><span className="brand-tag">OPS</span><button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X /></button></div>
        <div className="workspace"><div className="workspace-avatar">M</div><div><strong>Meridian Pay</strong><span>Production workspace</span></div><ChevronDown /></div>
        <nav aria-label="Primary navigation"><p className="nav-label">Workspace</p>{navItems.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${active === label ? 'active' : ''}`} onClick={() => { setActive(label); setMobileOpen(false) }}><Icon />{label}{label === 'Monitoring' && <span className="nav-pulse" />}</button>)}</nav>
        <div className="sidebar-bottom"><button className="nav-item"><Settings2 />Settings</button><div className="user-card"><div className="user-avatar">AL</div><div><strong>Alex Lee</strong><span>Administrator</span></div><MoreHorizontal /></div></div>
      </aside>
      {mobileOpen && <button className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" />}
      <section className="main-content">
        <header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></button><div className="breadcrumbs"><span>Workspace</span><span>/</span><strong>{active}</strong></div><div className="top-actions"><button className="icon-button" aria-label="Search"><Search /></button><button className="icon-button notification" aria-label="Notifications"><Bell /><i /></button><div className="top-avatar">AL</div></div></header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">Thursday, October 18, 2026</p><h1>{active}</h1><p className="heading-sub">The payments table is the only live request. Volume, health, and reconciliation figures on this screen are layout samples.</p></div><div className="heading-actions"><button className="secondary-button"><SlidersHorizontal />Customize</button><button className="primary-button"><ArrowDownLeft />Export report</button></div></div>
          <div className="metric-grid">
            <article className="metric-card"><div className="metric-top"><span>Total transactions</span><span className="metric-icon blue"><CreditCard /></span></div><strong>128,492</strong><div className="metric-change positive"><TrendingUp /> 12.8% <span>vs last month</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Total volume</span><span className="metric-icon violet"><CircleDollarSign /></span></div><strong>$2.84M</strong><div className="metric-change positive"><TrendingUp /> 8.4% <span>vs last month</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Success rate</span><span className="metric-icon green"><ShieldCheck /></span></div><strong>98.7%</strong><div className="metric-change positive"><TrendingUp /> 0.6% <span>vs last month</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Avg. latency</span><span className="metric-icon amber"><Clock3 /></span></div><strong>184<span className="metric-unit">ms</span></strong><div className="metric-change neutral"><ArrowDownLeft /> 14ms <span>vs last month</span></div></article>
          </div>
          <div className="dashboard-grid"><article className="panel volume-panel"><div className="panel-heading"><div><h2>Payment volume</h2><p>Sample chart, not loaded from the API</p></div><div className="segmented"><button className="selected">30 days</button><button>90 days</button><button>12 months</button></div></div><div className="volume-total"><strong>$2,842,190</strong><span className="metric-change positive"><TrendingUp /> 8.4%</span></div><TrendChart /></article><article className="panel health-panel"><div className="panel-heading"><div><h2>System health</h2><p>Sample status, not a live check</p></div><span className="live-pill"><i />Sample</span></div><div className="health-score"><div className="score-ring"><strong>99.98</strong><span>uptime</span></div><div className="health-list"><div><span><i className="green-dot" />API</span><strong>42 ms</strong></div><div><span><i className="green-dot" />Webhooks</span><strong>99.9%</strong></div><div><span><i className="amber-dot" />Kafka lag</span><strong>0.8 sec</strong></div></div></div><div className="health-footer"><span><Database /> Not connected</span><span>Sample figures</span></div></article></div>
          <PaymentsPanel />
          <div className="bottom-grid"><article className="panel mini-panel"><div className="panel-heading"><div><h2>Reconciliation</h2><p>Sample layout, not a settlement run</p></div><GitCompareArrows className="panel-icon" /></div><div className="recon-stat"><strong>99.96%</strong><span className="metric-change positive">+0.12%</span></div><div className="progress-track"><span /></div><div className="recon-meta"><span>1,248 matched</span><span>2 exceptions</span></div></article><article className="panel mini-panel"><div className="panel-heading"><div><h2>Failed payments</h2><p>Sample layout, not a live count</p></div><Activity className="panel-icon red-icon" /></div><div className="recon-stat"><strong>183</strong><span className="metric-change negative">+2.4%</span></div><div className="failure-bars"><span style={{ height: '42%' }} /><span style={{ height: '58%' }} /><span style={{ height: '35%' }} /><span style={{ height: '72%' }} /><span style={{ height: '48%' }} /><span style={{ height: '86%' }} /><span style={{ height: '62%' }} /><span style={{ height: '54%' }} /></div><div className="recon-meta"><span>Declined 142</span><span>Network 41</span></div></article></div>
        </div>
      </section>
    </main>
  )
}
