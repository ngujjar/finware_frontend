import "server-only"

import type { PaymentPage, PaymentRecord } from "@/lib/api/payments"

const DEFAULT_TIMEOUT_MS = 8_000

export class FintechError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(code)
    this.name = "FintechError"
    this.status = status
    this.code = code
  }
}

export type ListPaymentsInput = {
  baseUrl: string
  accessToken: string
  merchantId?: string | null
  page: number
  size: number
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export type CreatePaymentInput = {
  baseUrl: string
  accessToken: string
  idempotencyKey: string
  body: {
    merchantId: string
    accountId: string
    amount: string
    currency: string
    merchantReference?: string | null
    description?: string | null
  }
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export type TransitionPaymentInput = {
  baseUrl: string
  accessToken: string
  paymentId: string
  idempotencyKey: string
  status: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export type PaymentScopedInput = {
  baseUrl: string
  accessToken: string
  paymentId: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export async function getPayment(input: PaymentScopedInput): Promise<PaymentRecord> {
  return jsonGet(input, `/api/v1/payments/${input.paymentId}`, parsePayment)
}

export async function createPayment(input: CreatePaymentInput): Promise<{ payment: PaymentRecord; replayed: boolean }> {
  const response = await jsonWrite({
    baseUrl: input.baseUrl,
    accessToken: input.accessToken,
    method: "POST",
    path: "/api/v1/payments",
    idempotencyKey: input.idempotencyKey,
    body: input.body,
    fetchImpl: input.fetchImpl,
    timeoutMs: input.timeoutMs,
  })
  return {
    payment: parsePayment(response.json),
    replayed: response.headers.get("Idempotency-Replayed") === "true",
  }
}

export async function transitionPayment(
  input: TransitionPaymentInput,
): Promise<{ payment: PaymentRecord; replayed: boolean }> {
  const response = await jsonWrite({
    baseUrl: input.baseUrl,
    accessToken: input.accessToken,
    method: "POST",
    path: `/api/v1/payments/${input.paymentId}/transitions`,
    idempotencyKey: input.idempotencyKey,
    body: { status: input.status },
    fetchImpl: input.fetchImpl,
    timeoutMs: input.timeoutMs,
  })
  return {
    payment: parsePayment(response.json),
    replayed: response.headers.get("Idempotency-Replayed") === "true",
  }
}

export async function listLedger(input: PaymentScopedInput): Promise<unknown> {
  return jsonGet(input, `/api/v1/payments/${input.paymentId}/ledger`, (payload) => payload)
}

export async function listOutboxEvents(input: PaymentScopedInput): Promise<unknown> {
  return jsonGet(input, `/api/v1/payments/${input.paymentId}/outbox-events`, (payload) => payload)
}

export async function getProjection(input: PaymentScopedInput): Promise<unknown> {
  return jsonGet(input, `/api/v1/payments/${input.paymentId}/projection`, (payload) => payload)
}

export async function listMerchantAccounts(input: {
  baseUrl: string
  accessToken: string
  merchantId: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<unknown> {
  return jsonGet(
    { ...input, paymentId: input.merchantId },
    `/api/v1/merchants/${input.merchantId}/accounts?page=0&size=50`,
    (payload) => payload,
  )
}

async function jsonGet<T>(
  input: PaymentScopedInput,
  path: string,
  parse: (payload: unknown) => T,
): Promise<T> {
  const baseUrl = input.baseUrl.replace(/\/$/, "")
  if (!baseUrl || !input.accessToken) throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const response = await (input.fetchImpl ?? fetch)(new URL(path, ensureHttpUrl(baseUrl)), {
      method: "GET",
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${input.accessToken}`,
      },
    })
    if (response.status >= 300 && response.status < 400) throw new FintechError(502, "UPSTREAM_REDIRECT")
    if (!response.ok) {
      const code = await safeErrorCode(response)
      throw new FintechError(response.status, code ?? upstreamCode(response.status))
    }
    return parse(await response.json())
  } catch (error) {
    if (error instanceof FintechError) throw error
    if (isAbort(error)) throw new FintechError(504, "TIMEOUT")
    throw new FintechError(502, "NETWORK")
  } finally {
    clearTimeout(timeout)
  }
}

async function jsonWrite(input: {
  baseUrl: string
  accessToken: string
  method: string
  path: string
  idempotencyKey: string
  body: unknown
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<{ json: unknown; headers: Headers }> {
  const baseUrl = input.baseUrl.replace(/\/$/, "")
  if (!baseUrl || !input.accessToken) throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  if (!input.idempotencyKey) throw new FintechError(400, "IDEMPOTENCY_KEY_REQUIRED")
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const response = await (input.fetchImpl ?? fetch)(new URL(input.path, ensureHttpUrl(baseUrl)), {
      method: input.method,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.accessToken}`,
        "Idempotency-Key": input.idempotencyKey,
      },
      body: JSON.stringify(input.body),
    })
    if (response.status >= 300 && response.status < 400) throw new FintechError(502, "UPSTREAM_REDIRECT")
    if (!response.ok) {
      const code = await safeErrorCode(response)
      throw new FintechError(response.status, code ?? upstreamCode(response.status))
    }
    return { json: await response.json(), headers: response.headers }
  } catch (error) {
    if (error instanceof FintechError) throw error
    if (isAbort(error)) throw new FintechError(504, "TIMEOUT")
    throw new FintechError(502, "NETWORK")
  } finally {
    clearTimeout(timeout)
  }
}

export async function listPayments(input: ListPaymentsInput): Promise<PaymentPage> {
  const baseUrl = input.baseUrl.replace(/\/$/, "")
  if (!baseUrl || !input.accessToken) {
    throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  }

  const url = new URL("/api/v1/payments", ensureHttpUrl(baseUrl))
  url.searchParams.set("page", String(input.page))
  url.searchParams.set("size", String(input.size))
  if (input.merchantId) {
    url.searchParams.set("merchantId", input.merchantId)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const fetchImpl = input.fetchImpl ?? fetch

  try {
    const response = await fetchImpl(url, {
      method: "GET",
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${input.accessToken}`,
      },
    })

    if (response.status >= 300 && response.status < 400) {
      throw new FintechError(502, "UPSTREAM_REDIRECT")
    }
    if (!response.ok) {
      const code = await safeErrorCode(response)
      throw new FintechError(response.status, code ?? upstreamCode(response.status))
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new FintechError(502, "MALFORMED_RESPONSE")
    }
    return parsePaymentPage(payload)
  } catch (error) {
    if (error instanceof FintechError) throw error
    if (isAbort(error)) throw new FintechError(504, "TIMEOUT")
    throw new FintechError(502, "NETWORK")
  } finally {
    clearTimeout(timeout)
  }
}

function ensureHttpUrl(baseUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(baseUrl)
  } catch {
    throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  }
  return parsed.origin
}

const SAFE_UPSTREAM_CODES = new Set(["MERCHANT_NOT_ACTIVE", "MERCHANT_SELECTION_REQUIRED"])

async function safeErrorCode(response: Response): Promise<string | null> {
  try {
    const payload: unknown = JSON.parse(await response.text())
    if (!payload || typeof payload !== "object" || !("code" in payload)) return null
    const code = (payload as { code?: unknown }).code
    if (typeof code !== "string" || !SAFE_UPSTREAM_CODES.has(code)) return null
    return code
  } catch {
    return null
  }
}

function upstreamCode(status: number): string {
  if (status === 401) return "UPSTREAM_UNAUTHORIZED"
  if (status === 403) return "UPSTREAM_FORBIDDEN"
  if (status === 429) return "RATE_LIMITED"
  if (status >= 500) return "UPSTREAM_ERROR"
  return "UPSTREAM_REJECTED"
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError"
}

function parsePaymentPage(payload: unknown): PaymentPage {
  if (!isRecord(payload) || !Array.isArray(payload.content)) {
    throw new FintechError(502, "MALFORMED_RESPONSE")
  }
  return {
    content: payload.content.map(parsePayment),
    page: requiredNumber(payload.page),
    size: requiredNumber(payload.size),
    totalElements: requiredNumber(payload.totalElements),
    totalPages: requiredNumber(payload.totalPages),
  }
}

function parsePayment(value: unknown): PaymentRecord {
  if (!isRecord(value)) throw new FintechError(502, "MALFORMED_RESPONSE")
  const amount = value.amount
  if (typeof amount !== "number" && typeof amount !== "string") {
    throw new FintechError(502, "MALFORMED_RESPONSE")
  }
  return {
    id: requiredString(value.id),
    merchantId: requiredString(value.merchantId),
    accountId: requiredString(value.accountId),
    amount,
    currency: requiredString(value.currency),
    status: requiredString(value.status),
    merchantReference: optionalString(value.merchantReference),
    description: optionalString(value.description),
    createdAt: requiredString(value.createdAt),
    updatedAt: requiredString(value.updatedAt),
  }
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new FintechError(502, "MALFORMED_RESPONSE")
  }
  return value
}

function optionalString(value: unknown): string | null {
  if (value == null) return null
  if (typeof value !== "string") throw new FintechError(502, "MALFORMED_RESPONSE")
  return value
}

function requiredNumber(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new FintechError(502, "MALFORMED_RESPONSE")
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
