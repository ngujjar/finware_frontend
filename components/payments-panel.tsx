"use client"

import { useCallback, useEffect, useState } from "react"

import {
  formatAmount,
  formatCreatedAt,
  paymentStatusLabel,
  paymentStatusTone,
  type PaymentPage,
} from "@/lib/api/payments"
import { parseMemberships, type MembershipSummary } from "@/lib/api/memberships"

type View =
  | { kind: "loading" }
  | { kind: "unauthenticated" }
  | { kind: "select"; memberships: MembershipSummary[] }
  | { kind: "error"; message: string }
  | { kind: "ready"; page: PaymentPage }

const SAFE_MESSAGES: Record<string, string> = {
  IDENTITY_NOT_CONFIGURED: "Sign-in is not configured, so payments stay hidden.",
  MEMBERSHIP_NOT_CONFIGURED:
    "Merchant access is not configured. Payments stay hidden until membership and a merchant credential are connected.",
  FORBIDDEN: "You do not have access to these payments.",
  MERCHANT_SELECTION_REQUIRED: "Select one of your merchants.",
  MERCHANT_NOT_ACTIVE: "This merchant is not active. Payments stay hidden.",
  RATE_LIMITED: "Too many payment requests. Try again shortly.",
  TIMEOUT: "The payments service timed out.",
  BACKEND_NOT_CONFIGURED: "The payments service is not configured.",
  UPSTREAM_UNAVAILABLE: "Payments are temporarily unavailable.",
  INVALID_QUERY: "The payments request was rejected.",
}

export function PaymentsPanel() {
  const [view, setView] = useState<View>({ kind: "loading" })
  const [selectedMerchant, setSelectedMerchant] = useState<string | null>(null)

  const load = useCallback(async (merchantId: string | null) => {
    setView({ kind: "loading" })
    try {
      const params = new URLSearchParams({ page: "0", size: "20" })
      if (merchantId) params.set("merchantId", merchantId)
      const response = await fetch(`/api/payments?${params.toString()}`, { cache: "no-store" })
      const body: unknown = await response.json().catch(() => null)
      if (response.status === 401) {
        setView({ kind: "unauthenticated" })
        return
      }
      if (response.status === 409 && codeOf(body) === "MERCHANT_SELECTION_REQUIRED") {
        const memberships = await fetchMemberships()
        setView({ kind: "select", memberships })
        return
      }
      if (!response.ok) {
        setView({ kind: "error", message: messageFrom(body) })
        return
      }
      if (!isPaymentPage(body)) {
        setView({ kind: "error", message: SAFE_MESSAGES.UPSTREAM_UNAVAILABLE })
        return
      }
      setView({ kind: "ready", page: body })
    } catch {
      setView({ kind: "error", message: SAFE_MESSAGES.UPSTREAM_UNAVAILABLE })
    }
  }, [])

  useEffect(() => {
    void load(selectedMerchant)
  }, [load, selectedMerchant])

  return (
    <article className="panel transactions-panel">
      <div className="panel-heading">
        <div>
          <h2>Recent payments</h2>
          <p>Payments for the signed-in merchant. Captured means the internal ledger booked the payment.</p>
        </div>
        {view.kind === "ready" ? (
          <a className="text-button" href="/api/auth/signout">
            Sign out
          </a>
        ) : null}
      </div>
      {view.kind === "loading" ? <p className="payments-state">Loading payments…</p> : null}
      {view.kind === "unauthenticated" ? (
        <p className="payments-state">
          Authentication is required. <a href="/api/auth/signin">Sign in</a>
        </p>
      ) : null}
      {view.kind === "select" ? (
        <div className="payments-state">
          <p>Select one of your merchants.</p>
          {view.memberships.length === 0 ? <p>You do not have access to a merchant.</p> : null}
          {view.memberships.map((membership) => (
            <button
              key={membership.membershipId}
              type="button"
              className="text-button"
              onClick={() => setSelectedMerchant(membership.merchantId)}
            >
              {membership.merchantName} ({membership.merchantCode})
            </button>
          ))}
        </div>
      ) : null}
      {view.kind === "error" ? (
        <p className="payments-state">
          {view.message}{" "}
          <button type="button" className="text-button" onClick={() => void load(selectedMerchant)}>
            Retry
          </button>
        </p>
      ) : null}
      {view.kind === "ready" && view.page.content.length === 0 ? (
        <p className="payments-state">No payments for this merchant.</p>
      ) : null}
      {view.kind === "ready" && view.page.content.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Payment ID</th>
                <th>Reference</th>
                <th>Amount</th>
                <th>Currency</th>
                <th>Status</th>
                <th>Created at</th>
              </tr>
            </thead>
            <tbody>
              {view.page.content.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <span className="payment-id">{payment.id}</span>
                  </td>
                  <td>
                    <strong>{payment.merchantReference || payment.merchantId}</strong>
                  </td>
                  <td>
                    <strong>{formatAmount(payment.amount, payment.currency)}</strong>
                  </td>
                  <td>
                    <span className="currency">{payment.currency}</span>
                  </td>
                  <td>
                    <span
                      className={`status-badge ${paymentStatusTone(payment.status)}`}
                      title={
                        payment.status === "CAPTURED"
                          ? "Internal ledger capture. This does not prove bank or provider settlement."
                          : undefined
                      }
                    >
                      <span className="status-dot" />
                      {paymentStatusLabel(payment.status)}
                    </span>
                  </td>
                  <td>
                    <span className="muted-cell">{formatCreatedAt(payment.createdAt)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  )
}

async function fetchMemberships(): Promise<MembershipSummary[]> {
  const response = await fetch("/api/memberships", { cache: "no-store" })
  if (!response.ok) throw new Error("memberships unavailable")
  return parseMemberships(await response.json())
}

function codeOf(body: unknown): string | null {
  if (body && typeof body === "object" && "code" in body) {
    const code = (body as { code?: unknown }).code
    return typeof code === "string" ? code : null
  }
  return null
}

function messageFrom(body: unknown): string {
  if (body && typeof body === "object" && "code" in body) {
    const code = (body as { code?: unknown }).code
    if (typeof code === "string" && SAFE_MESSAGES[code]) return SAFE_MESSAGES[code]
  }
  return SAFE_MESSAGES.UPSTREAM_UNAVAILABLE
}

function isPaymentPage(value: unknown): value is PaymentPage {
  if (!value || typeof value !== "object" || !("content" in value)) return false
  return Array.isArray((value as { content?: unknown }).content)
}
