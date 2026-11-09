import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import { FintechError, listPayments } from "@/lib/api/fintech"
import { handlePaymentsGet, type PaymentsDependencies } from "@/lib/api/payments-handler"
import type { PaymentPage } from "@/lib/api/payments"
const MERCHANT_A = "11111111-1111-1111-1111-111111111111"
const MERCHANT_B = "22222222-2222-2222-2222-222222222222"
const TOKEN_A = "user-access-token-a"
const TOKEN_B = "user-access-token-b"

function pageFor(merchantId: string, id: string): PaymentPage {
  return {
    content: [
      {
        id,
        merchantId,
        accountId: "33333333-3333-3333-3333-333333333333",
        amount: 12.5,
        currency: "USD",
        status: "CAPTURED",
        merchantReference: `ref-${id}`,
        description: null,
        createdAt: "2026-10-18T08:00:00Z",
        updatedAt: "2026-10-18T08:05:00Z",
      },
    ],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  }
}

function deps(overrides: Partial<PaymentsDependencies> = {}): PaymentsDependencies {
  return {
    identityConfigured: () => true,
    getSession: async () => ({ userId: "user-a" }),
    getAccessToken: async () => TOKEN_A,
    listPayments: vi.fn(async () => pageFor(MERCHANT_A, "pay-a")),
    ...overrides,
  }
}

async function call(url: string, dependencies: PaymentsDependencies) {
  return handlePaymentsGet(new Request(url), dependencies)
}

describe("GET /api/payments authorization", () => {
  it("returns 401 and does not call the backend when signed out", async () => {
    const list = vi.fn()
    const response = await call(
      "http://localhost/api/payments",
      deps({ getSession: async () => null, listPayments: list }),
    )
    expect(response.status).toBe(401)
    expect(list).not.toHaveBeenCalled()
    const body = await response.json()
    expect(JSON.stringify(body)).not.toContain("ftk_")
    expect(JSON.stringify(body)).not.toContain(TOKEN_A)
    expect(body.code).toBe("UNAUTHENTICATED")
  })

  it("returns 401 when the session has no access token and does not call the backend", async () => {
    const list = vi.fn()
    const response = await call(
      "http://localhost/api/payments",
      deps({ getAccessToken: async () => null, listPayments: list }),
    )
    expect(response.status).toBe(401)
    expect(list).not.toHaveBeenCalled()
  })

  it("forwards a browser merchant id for the backend to authorize", async () => {
    const list = vi.fn(async () => {
      throw new FintechError(403, "UPSTREAM_FORBIDDEN")
    })
    const response = await call(
      `http://localhost/api/payments?merchantId=${MERCHANT_B}`,
      deps({ listPayments: list }),
    )
    expect(response.status).toBe(403)
    expect(list).toHaveBeenCalledWith({
      accessToken: TOKEN_A,
      merchantId: MERCHANT_B,
      page: 0,
      size: 20,
    })
    const body = await response.text()
    expect(body).not.toContain(TOKEN_A)
    expect(body).not.toContain("X-Api-Key")
  })

  it("returns the backend denial when the user has no membership", async () => {
    const list = vi.fn(async () => {
      throw new FintechError(403, "UPSTREAM_FORBIDDEN")
    })
    const response = await call("http://localhost/api/payments", deps({ listPayments: list }))
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("FORBIDDEN")
  })

  it("fails closed when the identity provider is not configured", async () => {
    const list = vi.fn()
    const response = await call(
      "http://localhost/api/payments",
      deps({ identityConfigured: () => false, listPayments: list }),
    )
    expect(response.status).toBe(503)
    expect((await response.json()).code).toBe("IDENTITY_NOT_CONFIGURED")
    expect(list).not.toHaveBeenCalled()
  })

  it("keeps two tenant contexts on their own payments and credentials", async () => {
    const calls: Array<{ accessToken: string; merchantId: string | null }> = []
    const list = vi.fn(async (input: { accessToken: string; merchantId: string | null }) => {
      calls.push(input)
      const merchantId = input.accessToken === TOKEN_A ? MERCHANT_A : MERCHANT_B
      return pageFor(merchantId, merchantId === MERCHANT_A ? "pay-a" : "pay-b")
    })
    const first = await call(
      `http://localhost/api/payments?merchantId=${MERCHANT_A}`,
      deps({
        getSession: async () => ({ userId: "user-a" }),
        getAccessToken: async () => TOKEN_A,
        listPayments: list,
      }),
    )
    const second = await call(
      `http://localhost/api/payments?merchantId=${MERCHANT_B}`,
      deps({
        getSession: async () => ({ userId: "user-b" }),
        getAccessToken: async () => TOKEN_B,
        listPayments: list,
      }),
    )
    const firstBody = await first.json()
    const secondBody = await second.json()
    expect(firstBody.content[0].id).toBe("pay-a")
    expect(secondBody.content[0].id).toBe("pay-b")
    expect(calls).toEqual([
      { accessToken: TOKEN_A, merchantId: MERCHANT_A, page: 0, size: 20 },
      { accessToken: TOKEN_B, merchantId: MERCHANT_B, page: 0, size: 20 },
    ])
    expect(first.headers.get("cache-control")).toBe("private, no-store")
    expect(second.headers.get("cache-control")).toBe("private, no-store")
    expect(JSON.stringify(firstBody)).not.toContain(TOKEN_A)
    expect(JSON.stringify(secondBody)).not.toContain(TOKEN_B)
  })

  it("rejects a page size above the backend maximum", async () => {
    const list = vi.fn()
    const response = await call("http://localhost/api/payments?size=101", deps({ listPayments: list }))
    expect(response.status).toBe(400)
    expect(list).not.toHaveBeenCalled()
  })
})

describe("fintech payments client", () => {
  const backendPage = {
    content: [
      {
        id: "pay-1",
        merchantId: MERCHANT_A,
        accountId: "33333333-3333-3333-3333-333333333333",
        amount: 12.5,
        currency: "USD",
        status: "PENDING",
        merchantReference: "order-1",
        description: "example",
        createdAt: "2026-10-18T08:00:00Z",
        updatedAt: "2026-10-18T08:00:00Z",
        internalNote: "do-not-forward",
      },
    ],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  }

  it("calls the server base URL with the merchant-scoped API key", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json(backendPage, { status: 200 }),
    )
    const page = await listPayments({
      baseUrl: "https://payments.internal",
      accessToken: TOKEN_A,
      merchantId: MERCHANT_A,
      page: 0,
      size: 20,
      fetchImpl,
    })
    const [url, init] = fetchImpl.mock.calls[0]
    expect(String(url)).toBe(
      `https://payments.internal/api/v1/payments?page=0&size=20&merchantId=${MERCHANT_A}`,
    )
    const headers = new Headers(init?.headers)
    expect(headers.get("Authorization")).toBe(`Bearer ${TOKEN_A}`)
    expect(headers.get("X-Api-Key")).toBeNull()
    expect(init?.cache).toBe("no-store")
    expect(page.content[0].id).toBe("pay-1")
    expect(page.content[0]).not.toHaveProperty("internalNote")
  })

  it.each([
    [401, "UPSTREAM_UNAUTHORIZED"],
    [403, "UPSTREAM_FORBIDDEN"],
    [429, "RATE_LIMITED"],
    [500, "UPSTREAM_ERROR"],
  ])("maps backend %s without returning the response body", async (status, code) => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      new Response(`secret ${TOKEN_A} and payment body`, { status }),
    )
    await expect(
      listPayments({
        baseUrl: "https://payments.internal",
        accessToken: TOKEN_A,
        merchantId: MERCHANT_A,
        page: 0,
        size: 20,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ status, code })
  })

  it("maps timeout, malformed JSON, and network failure", async () => {
    const abortingFetch: typeof fetch = (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
        })
      })
    await expect(
      listPayments({
        baseUrl: "https://payments.internal",
        accessToken: TOKEN_A,
        merchantId: MERCHANT_A,
        page: 0,
        size: 20,
        timeoutMs: 5,
        fetchImpl: abortingFetch,
      }),
    ).rejects.toMatchObject({ code: "TIMEOUT", status: 504 })

    await expect(
      listPayments({
        baseUrl: "https://payments.internal",
        accessToken: TOKEN_A,
        merchantId: MERCHANT_A,
        page: 0,
        size: 20,
        fetchImpl: vi.fn<typeof fetch>(async () => new Response("not-json", { status: 200 })),
      }),
    ).rejects.toMatchObject({ code: "MALFORMED_RESPONSE" })

    await expect(
      listPayments({
        baseUrl: "https://payments.internal",
        accessToken: TOKEN_A,
        merchantId: MERCHANT_A,
        page: 0,
        size: 20,
        fetchImpl: vi.fn<typeof fetch>(async () => {
          throw new TypeError("socket hang up")
        }),
      }),
    ).rejects.toMatchObject({ code: "NETWORK", status: 502 })
  })

  it("does not log credentials or payment bodies", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    await listPayments({
      baseUrl: "https://payments.internal",
      accessToken: TOKEN_A,
      merchantId: MERCHANT_A,
      page: 0,
      size: 20,
      fetchImpl: vi.fn<typeof fetch>(async () => Response.json(backendPage)),
    }).catch(() => undefined)
    const calls = [...log.mock.calls, ...error.mock.calls, ...info.mock.calls]
    expect(JSON.stringify(calls)).not.toContain(TOKEN_A)
    expect(JSON.stringify(calls)).not.toContain("order-1")
    log.mockRestore()
    error.mockRestore()
    info.mockRestore()
  })

  it("maps a suspended merchant without copying the backend message", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ code: "MERCHANT_NOT_ACTIVE", message: "Merchant must be active", secret: TOKEN_A }), {
        status: 409,
      }),
    )
    await expect(
      listPayments({
        baseUrl: "https://payments.internal",
        accessToken: TOKEN_A,
        page: 0,
        size: 20,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ status: 409, code: "MERCHANT_NOT_ACTIVE" })

    const response = await call(
      "http://localhost/api/payments",
      deps({
        listPayments: async () => {
          throw new FintechError(409, "MERCHANT_NOT_ACTIVE")
        },
      }),
    )
    expect(response.status).toBe(409)
    const body = await response.json()
    expect(body.code).toBe("MERCHANT_NOT_ACTIVE")
    expect(JSON.stringify(body)).not.toContain(TOKEN_A)
    expect(JSON.stringify(body)).not.toContain("Merchant must be active")
  })

  it("surfaces rate limits through the handler without upstream text", async () => {
    const response = await call(
      "http://localhost/api/payments",
      deps({
        listPayments: async () => {
          throw new FintechError(429, "RATE_LIMITED")
        },
      }),
    )
    expect(response.status).toBe(429)
    const body = await response.json()
    expect(body.code).toBe("RATE_LIMITED")
    expect(JSON.stringify(body)).not.toContain(TOKEN_A)
  })
})

describe("client bundle boundary", () => {
  it("does not place backend credentials in client source", () => {
    const root = path.resolve(__dirname, "..")
    const files = ["app/page.tsx", "components/payments-panel.tsx", "lib/api/payments.ts"]
    const source = files.map((file) => readFileSync(path.join(root, file), "utf8")).join("\n")
    expect(source).not.toContain("X-Api-Key")
    expect(source).not.toContain("AUTH_SECRET")
    expect(source).not.toContain("AUTH_OIDC_CLIENT_SECRET")
    expect(source).not.toContain("ftk_")
    expect(source).not.toContain("Northstar Labs")
    expect(source).not.toContain("pay_8K4X92LM")
  })

  it("sends the user access token and not an API key", () => {
    const root = path.resolve(__dirname, "..")
    const source = ["lib/api/fintech.ts", "lib/api/payments-handler.ts", "lib/api/payments-production.ts", "lib/api/memberships-handler.ts", "lib/api/memberships-production.ts", "lib/tenancy/merchant-access.ts"]
      .map((file) => readFileSync(path.join(root, file), "utf8"))
      .join("\n")
    expect(source).toContain("Authorization")
    expect(source).not.toContain("X-Api-Key")
    expect(source).not.toContain("apiKey")
    expect(source).not.toContain("AUTH_OIDC_CLIENT_SECRET")
  })
})
