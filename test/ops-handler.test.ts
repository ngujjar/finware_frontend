import { afterEach, describe, expect, it, vi } from "vitest"

import * as fintech from "@/lib/api/fintech"
import { FintechError } from "@/lib/api/fintech"
import { handleOpsRequest, type OpsDependencies } from "@/lib/api/ops-handler"
import type { MembershipSummary } from "@/lib/api/memberships"
import type { PaymentRecord } from "@/lib/api/payments"

const MERCHANT_A = "11111111-1111-1111-1111-111111111111"
const MERCHANT_B = "22222222-2222-2222-2222-222222222222"
const TOKEN = "user-access-token-a"
const PAYMENT_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"

function payment(overrides: Partial<PaymentRecord> = {}): PaymentRecord {
  return {
    id: PAYMENT_ID,
    merchantId: MERCHANT_A,
    accountId: "33333333-3333-3333-3333-333333333333",
    amount: "10.00",
    currency: "USD",
    status: "AUTHORIZED",
    merchantReference: "ref",
    description: null,
    createdAt: "2026-10-18T08:00:00Z",
    updatedAt: "2026-10-18T08:05:00Z",
    ...overrides,
  }
}

function membership(role: string, merchantId = MERCHANT_A): MembershipSummary {
  return {
    membershipId: "m1",
    merchantId,
    merchantCode: "DEMO",
    merchantName: "Demo Merchant",
    role,
    merchantStatus: "ACTIVE",
  }
}

function deps(overrides: Partial<OpsDependencies> = {}): OpsDependencies {
  return {
    identityConfigured: () => true,
    getSession: async () => ({ userId: "user-a" }),
    getAccessToken: async () => TOKEN,
    baseUrl: () => "http://backend.test",
    listMemberships: vi.fn(async () => [membership("OPERATOR")]),
    ...overrides,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("POST /api/ops authorization", () => {
  it("returns 401 and does not call upstream when signed out", async () => {
    const create = vi.spyOn(fintech, "createPayment")
    const response = await handleOpsRequest(
      new Request("http://localhost/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", merchantId: MERCHANT_A, accountId: "a", amount: "1.00" }),
      }),
      deps({ getSession: async () => null }),
    )
    expect(response.status).toBe(401)
    expect(create).not.toHaveBeenCalled()
    const body = await response.json()
    expect(JSON.stringify(body)).not.toContain(TOKEN)
    expect(JSON.stringify(body)).not.toContain("X-Api-Key")
    expect(JSON.stringify(body)).not.toContain("ftk_")
  })

  it("rejects VIEWER create with OPERATOR_REQUIRED before upstream write", async () => {
    const create = vi.spyOn(fintech, "createPayment")
    const listMemberships = vi.fn(async () => [membership("VIEWER")])
    const response = await handleOpsRequest(
      new Request("http://localhost/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          merchantId: MERCHANT_A,
          accountId: "a",
          amount: "1.00",
          idempotencyKey: "viewer-create-key",
        }),
      }),
      deps({ listMemberships }),
    )
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("OPERATOR_REQUIRED")
    expect(create).not.toHaveBeenCalled()
  })

  it("rejects transition when OPERATOR membership is for a different merchant", async () => {
    const getPayment = vi.spyOn(fintech, "getPayment").mockResolvedValue(payment())
    const transition = vi.spyOn(fintech, "transitionPayment")
    const response = await handleOpsRequest(
      new Request("http://localhost/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transition",
          paymentId: PAYMENT_ID,
          status: "CAPTURED",
          idempotencyKey: "cross-merchant-key",
        }),
      }),
      deps({ listMemberships: vi.fn(async () => [membership("OPERATOR", MERCHANT_B)]) }),
    )
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("OPERATOR_REQUIRED")
    expect(getPayment).toHaveBeenCalled()
    expect(transition).not.toHaveBeenCalled()
  })

  it("allows OPERATOR create and never forwards an API key", async () => {
    const create = vi.spyOn(fintech, "createPayment").mockResolvedValue({
      payment: payment({ status: "CREATED" }),
      replayed: false,
    })
    const response = await handleOpsRequest(
      new Request("http://localhost/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          merchantId: MERCHANT_A,
          accountId: "33333333-3333-3333-3333-333333333333",
          amount: "10.00",
          idempotencyKey: "operator-create-key",
        }),
      }),
      deps(),
    )
    expect(response.status).toBe(201)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: TOKEN,
        idempotencyKey: "operator-create-key",
      }),
    )
    const body = await response.text()
    expect(body).not.toContain(TOKEN)
    expect(body).not.toContain("X-Api-Key")
  })
})

describe("GET /api/ops inspection", () => {
  it("forwards ledger reads with Bearer only", async () => {
    const listLedger = vi.spyOn(fintech, "listLedger").mockResolvedValue([
      { transactionType: "PAYMENT_POSTING", entries: [] },
    ])
    const response = await handleOpsRequest(
      new Request(`http://localhost/api/ops?resource=ledger&paymentId=${PAYMENT_ID}`),
      deps(),
    )
    expect(response.status).toBe(200)
    expect(listLedger).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: TOKEN,
        paymentId: PAYMENT_ID,
      }),
    )
    const body = await response.text()
    expect(body).not.toContain(TOKEN)
    expect(body).not.toContain("X-Api-Key")
  })

  it("maps upstream forbidden without leaking credentials", async () => {
    vi.spyOn(fintech, "listOutboxEvents").mockRejectedValue(new FintechError(403, "UPSTREAM_FORBIDDEN"))
    const response = await handleOpsRequest(
      new Request(`http://localhost/api/ops?resource=outbox&paymentId=${PAYMENT_ID}`),
      deps(),
    )
    expect(response.status).toBe(403)
    const body = await response.json()
    expect(body.code).toBe("UPSTREAM_FORBIDDEN")
    expect(JSON.stringify(body)).not.toContain(TOKEN)
  })
})
