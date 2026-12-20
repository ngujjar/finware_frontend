"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  formatAmount,
  formatCreatedAt,
  paymentStatusLabel,
  paymentStatusTone,
  type PaymentPage,
  type PaymentRecord,
} from "@/lib/api/payments"
import { parseMemberships, type MembershipSummary } from "@/lib/api/memberships"
import { canTransition } from "@/lib/api/payment-fsm"

type Tab = "payments" | "detail" | "ledger" | "events" | "refund"

type LedgerEntry = {
  accountCode?: string
  side?: string
  amount?: string | number
  currency?: string
}

type LedgerTx = {
  transactionType?: string
  status?: string
  currency?: string
  createdAt?: string
  entries?: LedgerEntry[]
}

type OutboxEvent = {
  eventType?: string
  sequenceNumber?: number
  status?: string
  attemptCount?: number
  publishedAt?: string | null
  deadLetteredAt?: string | null
  lastError?: string | null
}

type Projection = {
  status?: string
  appliedSequence?: number
  applyCount?: number
  updatedAt?: string
}

function idemKey(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function statusClass(status: string): string {
  const tone = paymentStatusTone(status)
  if (tone === "success") return "status success"
  if (tone === "pending") return "status pending"
  return "status failed"
}

export function OpsConsole() {
  const [tab, setTab] = useState<Tab>("payments")
  const [merchantId, setMerchantId] = useState<string | null>(null)
  const [memberships, setMemberships] = useState<MembershipSummary[]>([])
  const [page, setPage] = useState<PaymentPage | null>(null)
  const [selected, setSelected] = useState<PaymentRecord | null>(null)
  const [ledger, setLedger] = useState<LedgerTx[] | null>(null)
  const [events, setEvents] = useState<OutboxEvent[] | null>(null)
  const [projection, setProjection] = useState<Projection | null | "missing">(null)
  const [accounts, setAccounts] = useState<{ id: string; accountCode?: string }[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadingList, setLoadingList] = useState(true)
  const [amount, setAmount] = useState("10.00")
  const [accountId, setAccountId] = useState("")

  const selectedMembership = useMemo(
    () => memberships.find((m) => m.merchantId === merchantId) ?? null,
    [memberships, merchantId],
  )
  const isOperator = selectedMembership?.role === "OPERATOR"

  const loadMemberships = useCallback(async () => {
    const response = await fetch("/api/memberships", { cache: "no-store" })
    if (!response.ok) return
    const list = parseMemberships(await response.json())
    setMemberships(list)
    if (!merchantId && list.length === 1) {
      setMerchantId(list[0].merchantId)
    }
  }, [merchantId])

  const loadPayments = useCallback(async (merchant: string | null) => {
    setLoadingList(true)
    setMessage(null)
    try {
      const params = new URLSearchParams({ page: "0", size: "20" })
      if (merchant) params.set("merchantId", merchant)
      const response = await fetch(`/api/payments?${params}`, { cache: "no-store" })
      if (response.status === 409) {
        await loadMemberships()
        setPage(null)
        setMessage("Select a merchant membership to continue.")
        return
      }
      if (!response.ok) {
        setMessage(`Payments unavailable (${response.status})`)
        setPage(null)
        return
      }
      setPage((await response.json()) as PaymentPage)
    } finally {
      setLoadingList(false)
    }
  }, [loadMemberships])

  useEffect(() => {
    void loadMemberships()
  }, [loadMemberships])

  useEffect(() => {
    void loadPayments(merchantId)
  }, [loadPayments, merchantId])

  useEffect(() => {
    if (!merchantId) return
    void fetch(`/api/ops?resource=accounts&merchantId=${merchantId}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return
        const body = (await r.json()) as { content?: { id: string; accountCode?: string }[] }
        const rows = body.content ?? []
        setAccounts(rows)
        if (rows[0]) setAccountId(rows[0].id)
      })
      .catch(() => undefined)
  }, [merchantId])

  async function selectPayment(payment: PaymentRecord) {
    setSelected(payment)
    setTab("detail")
    setLedger(null)
    setEvents(null)
    setProjection(null)
    const [led, out, proj] = await Promise.all([
      fetch(`/api/ops?resource=ledger&paymentId=${payment.id}`).then(async (r) =>
        r.ok ? ((await r.json()) as LedgerTx[]) : null,
      ),
      fetch(`/api/ops?resource=outbox&paymentId=${payment.id}`).then(async (r) =>
        r.ok ? ((await r.json()) as OutboxEvent[]) : null,
      ),
      fetch(`/api/ops?resource=projection&paymentId=${payment.id}`).then(async (r) => {
        if (r.status === 404) return "missing" as const
        if (!r.ok) return null
        return (await r.json()) as Projection
      }),
    ])
    setLedger(led)
    setEvents(out)
    setProjection(proj)
  }

  async function createPayment() {
    if (!merchantId || !accountId) {
      setMessage("Select a merchant and collection account first.")
      return
    }
    if (!isOperator) {
      setMessage("OPERATOR membership is required to create payments.")
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          idempotencyKey: idemKey("create"),
          merchantId,
          accountId,
          amount,
          currency: "USD",
          merchantReference: `ui-${Date.now()}`,
        }),
      })
      const body = await response.json()
      if (!response.ok) {
        setMessage(typeof body.code === "string" ? body.code : "Create failed")
        return
      }
      setMessage(body.idempotencyReplayed ? "Create replayed (idempotent)." : "Payment created.")
      await loadPayments(merchantId)
      await selectPayment(body as PaymentRecord)
    } finally {
      setBusy(false)
    }
  }

  async function transition(status: string) {
    if (!selected) return
    if (!canTransition(selected.status, status)) {
      setMessage(`Invalid transition: ${selected.status} → ${status}`)
      return
    }
    if (!isOperator) {
      setMessage("OPERATOR membership is required for transitions.")
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transition",
          idempotencyKey: idemKey(status.toLowerCase()),
          paymentId: selected.id,
          status,
        }),
      })
      const body = await response.json()
      if (!response.ok) {
        setMessage(typeof body.code === "string" ? body.code : "Transition failed")
        return
      }
      setMessage(
        body.idempotencyReplayed
          ? `${status} replayed (idempotent).`
          : status === "CANCELLED"
            ? "Cancelled (pre-capture void)."
            : `Moved to ${status}.`,
      )
      await loadPayments(merchantId)
      await selectPayment(body as PaymentRecord)
    } finally {
      setBusy(false)
    }
  }

  const actions: { status: string; label: string; primary?: boolean }[] = [
    { status: "PENDING", label: "Pending" },
    { status: "AUTHORIZED", label: "Authorize" },
    { status: "CAPTURED", label: "Capture", primary: true },
    { status: "FAILED", label: "Fail" },
    { status: "CANCELLED", label: "Void (cancel)" },
  ]

  return (
    <div className="ops-console">
      <div className="panel-heading">
        <div>
          <h2>Operator console</h2>
          <p>
            Live FinCore API calls only. Capture posts an internal ledger. CANCELLED is the void-before-capture path.
            Refund after capture is not implemented. UI buttons follow the payment FSM; Spring enforces the real
            boundary.
          </p>
        </div>
      </div>

      {memberships.length > 0 ? (
        <div className="payments-state" style={{ paddingBottom: "0.5rem" }}>
          <p style={{ marginBottom: "0.5rem" }}>Merchant membership</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {memberships.map((m) => (
              <button
                key={m.membershipId}
                type="button"
                className={merchantId === m.merchantId ? "primary-button" : "secondary-button"}
                onClick={() => setMerchantId(m.merchantId)}
              >
                {m.merchantCode} · {m.role}
              </button>
            ))}
          </div>
          {selectedMembership ? (
            <p style={{ marginTop: "0.5rem" }}>
              {selectedMembership.merchantName} ({selectedMembership.merchantStatus})
              {!isOperator ? " · VIEWER: read-only" : " · OPERATOR: mutations enabled"}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="segmented" style={{ marginBottom: "1rem", marginLeft: "20px", marginRight: "20px" }}>
        {(
          [
            ["payments", "Payments"],
            ["detail", "Payment detail"],
            ["ledger", "Ledger"],
            ["events", "Events"],
            ["refund", "Refund"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? "selected" : ""} type="button" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {message ? <p className="payments-state">{message}</p> : null}

      {tab === "payments" ? (
        <div>
          <div className="heading-actions" style={{ marginBottom: "1rem", gap: "0.75rem", display: "flex", flexWrap: "wrap", padding: "0 20px" }}>
            <input
              aria-label="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="secondary-button"
              style={{ minWidth: "6rem" }}
            />
            <select
              aria-label="Account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="secondary-button"
            >
              {accounts.length === 0 ? <option value="">No collection accounts</option> : null}
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.accountCode ?? a.id}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="primary-button"
              disabled={busy || !isOperator || !accountId}
              onClick={() => void createPayment()}
            >
              {busy ? "Working…" : "Create payment"}
            </button>
          </div>
          {loadingList ? <p className="payments-state">Loading payments…</p> : null}
          {!loadingList && !page ? <p className="payments-state">No payments loaded.</p> : null}
          {!loadingList && page && page.content.length === 0 ? (
            <p className="payments-state">No payments for this merchant yet.</p>
          ) : null}
          {page && page.content.length > 0 ? (
            <table className="payments-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Amount</th>
                  <th>Reference</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {page.content.map((payment) => (
                  <tr key={payment.id} onClick={() => void selectPayment(payment)} style={{ cursor: "pointer" }}>
                    <td>
                      <span className={statusClass(payment.status)}>{paymentStatusLabel(payment.status)}</span>
                    </td>
                    <td>{formatAmount(payment.amount, payment.currency)}</td>
                    <td>{payment.merchantReference ?? "—"}</td>
                    <td>{formatCreatedAt(payment.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      ) : null}

      {tab === "detail" ? (
        <div className="payments-state">
          {!selected ? <p>Select a payment from the Payments tab.</p> : null}
          {selected ? (
            <>
              <p>
                <span className={statusClass(selected.status)}>{paymentStatusLabel(selected.status)}</span>
                {" · "}
                {formatAmount(selected.amount, selected.currency)}
              </p>
              <p className="payment-id" style={{ marginTop: "0.35rem" }}>
                {selected.id}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
                {actions.map((action) => {
                  const allowed = canTransition(selected.status, action.status)
                  return (
                    <button
                      key={action.status}
                      type="button"
                      className={action.primary ? "primary-button" : "secondary-button"}
                      disabled={busy || !isOperator || !allowed}
                      title={!allowed ? `Not allowed from ${selected.status}` : undefined}
                      onClick={() => void transition(action.status)}
                    >
                      {action.label}
                    </button>
                  )
                })}
              </div>
              <p style={{ marginTop: "0.75rem" }}>
                Capture requires a PLATFORM_CLEARING account for the currency. Provider settlement is simulated as
                absent: CAPTURED only books the internal double-entry ledger.
              </p>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === "ledger" ? (
        <div className="payments-state">
          {!selected ? <p>Select a payment first.</p> : null}
          {selected && ledger === null ? <p>Ledger unavailable for this payment.</p> : null}
          {selected && Array.isArray(ledger) && ledger.length === 0 ? (
            <p>No ledger postings yet. Capture a payment to post balanced entries.</p>
          ) : null}
          {selected && Array.isArray(ledger) && ledger.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Account</th>
                    <th>Side</th>
                    <th>Amount</th>
                    <th>Posted</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.flatMap((tx, txIdx) =>
                    (tx.entries ?? []).map((entry, entryIdx) => (
                      <tr key={`${txIdx}-${entryIdx}`}>
                        <td>{tx.transactionType ?? "—"}</td>
                        <td>{entry.accountCode ?? "—"}</td>
                        <td>{entry.side ?? "—"}</td>
                        <td>{formatAmount(entry.amount ?? 0, entry.currency ?? tx.currency ?? "USD")}</td>
                        <td>{tx.createdAt ? formatCreatedAt(tx.createdAt) : "—"}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "events" ? (
        <div className="payments-state">
          {!selected ? <p>Select a payment first.</p> : null}
          {selected ? (
            <>
              <h3>Outbox events</h3>
              {events === null ? <p>Outbox unavailable.</p> : null}
              {Array.isArray(events) && events.length === 0 ? <p>No outbox events yet.</p> : null}
              {Array.isArray(events) && events.length > 0 ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Type</th>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((event, idx) => (
                        <tr key={idx}>
                          <td>{event.sequenceNumber ?? "—"}</td>
                          <td>{event.eventType ?? "—"}</td>
                          <td>
                            <span className={statusClass(event.status === "PUBLISHED" ? "CAPTURED" : event.status === "DEAD" ? "FAILED" : "PENDING")}>
                              {event.status ?? "—"}
                            </span>
                          </td>
                          <td>{event.attemptCount ?? 0}</td>
                          <td className="muted-cell">{event.lastError ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              <h3 style={{ marginTop: "1.25rem" }}>Consumer projection</h3>
              {projection === null ? <p>Projection request failed.</p> : null}
              {projection === "missing" ? (
                <p>
                  No consumer projection yet. Start Kafka and enable the outbox publisher/consumer, then wait for
                  delivery. Empty projection is expected when Kafka is offline.
                </p>
              ) : null}
              {projection && projection !== "missing" ? (
                <p>
                  Status <strong>{projection.status}</strong> · applied sequence {projection.appliedSequence} · apply
                  count {projection.applyCount}
                  {projection.updatedAt ? ` · updated ${formatCreatedAt(projection.updatedAt)}` : ""}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {tab === "refund" ? (
        <div className="payments-state">
          <p>
            <strong>Refund is not implemented.</strong> FinCore posts an internal capture ledger only. A post-capture
            refund would need a reversing ledger design, new status transitions, and idempotency — intentionally out of
            portfolio scope.
          </p>
          <p>Use Void (CANCELLED) before capture to abandon an authorization.</p>
        </div>
      ) : null}
    </div>
  )
}
