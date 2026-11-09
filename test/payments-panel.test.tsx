/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PaymentsPanel } from "@/components/payments-panel"
import { PAYMENT_STATUSES, paymentStatusLabel } from "@/lib/api/payments"

const payment = {
  id: "pay-real-1",
  merchantId: "11111111-1111-1111-1111-111111111111",
  accountId: "33333333-3333-3333-3333-333333333333",
  amount: 12480,
  currency: "USD",
  status: "CAPTURED",
  merchantReference: "order-real",
  description: null,
  createdAt: "2026-10-18T08:00:00Z",
  updatedAt: "2026-10-18T08:05:00Z",
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function jsonResponse(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  )
}

describe("payments panel", () => {
  it("shows a loading state and then real payment fields", async () => {
    let resolveFetch: (value: Response) => void = () => undefined
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      ),
    )
    render(<PaymentsPanel />)
    expect(screen.getByText("Loading payments…")).toBeTruthy()
    resolveFetch(
      new Response(
        JSON.stringify({
          content: [payment],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    )
    expect(await screen.findByText("pay-real-1")).toBeTruthy()
    expect(screen.getByText("order-real")).toBeTruthy()
    expect(screen.getByText("$12,480.00")).toBeTruthy()
    expect(screen.getByText("Captured")).toBeTruthy()
    expect(screen.queryByText("Northstar Labs")).toBeNull()
    expect(screen.queryByText("Succeeded")).toBeNull()
  })

  it("shows an empty state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        jsonResponse(200, { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
      ),
    )
    render(<PaymentsPanel />)
    expect(await screen.findByText("No payments for this merchant.")).toBeTruthy()
  })

  it("renders every known status and an unknown status", async () => {
    const content = [
      ...PAYMENT_STATUSES.map((status) => ({ ...payment, id: `pay-${status}`, status })),
      { ...payment, id: "pay-unknown", status: "SETTLED_EXTERNALLY" },
    ]
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        jsonResponse(200, { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 }),
      ),
    )
    render(<PaymentsPanel />)
    for (const status of PAYMENT_STATUSES) {
      expect(await screen.findByText(paymentStatusLabel(status))).toBeTruthy()
    }
    expect(screen.getByText("SETTLED_EXTERNALLY")).toBeTruthy()
  })

  it("shows an error and retries", async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(() => jsonResponse(502, { code: "UPSTREAM_UNAVAILABLE" }))
      .mockImplementationOnce(() =>
        jsonResponse(200, {
          content: [{ ...payment, status: "FAILED" }],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
      )
    vi.stubGlobal("fetch", fetchImpl)
    render(<PaymentsPanel />)
    expect(await screen.findByText(/temporarily unavailable/)).toBeTruthy()
    screen.getByRole("button", { name: "Retry" }).click()
    await waitFor(() => expect(screen.getByText("Failed")).toBeTruthy())
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it("asks the signed-in user to choose one of their merchants", async () => {
    const merchantA = "11111111-1111-1111-1111-111111111111"
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(() => jsonResponse(409, { code: "MERCHANT_SELECTION_REQUIRED" }))
      .mockImplementationOnce(() =>
        jsonResponse(200, [
          {
            membershipId: "44444444-4444-4444-4444-444444444444",
            merchantId: merchantA,
            merchantCode: "MEMB1",
            merchantName: "Acme",
            role: "VIEWER",
            merchantStatus: "ACTIVE",
          },
        ]),
      )
      .mockImplementationOnce(() =>
        jsonResponse(200, {
          content: [payment],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
      )
    vi.stubGlobal("fetch", fetchImpl)
    render(<PaymentsPanel />)
    expect(await screen.findByText("Select one of your merchants.")).toBeTruthy()
    screen.getByRole("button", { name: "Acme (MEMB1)" }).click()
    expect(await screen.findByText("pay-real-1")).toBeTruthy()
    const selected = String(fetchImpl.mock.calls[2][0])
    expect(selected).toContain(`merchantId=${merchantA}`)
    expect(selected).not.toContain("22222222-2222-2222-2222-222222222222")
  })

  it("clears payments when the session is missing", async () => {
    vi.stubGlobal("fetch", vi.fn(() => jsonResponse(401, { code: "UNAUTHENTICATED" })))
    render(<PaymentsPanel />)
    expect(await screen.findByText(/Authentication is required/)).toBeTruthy()
    expect(screen.queryByText("pay-real-1")).toBeNull()
  })
})
