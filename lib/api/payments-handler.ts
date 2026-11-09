import { FintechError } from "@/lib/api/fintech"
import type { PaymentPage } from "@/lib/api/payments"

const MAX_PAGE_SIZE = 100

export type PaymentsDependencies = {
  identityConfigured: () => boolean
  getSession: () => Promise<{ userId: string } | null>
  getAccessToken: (request: Request) => Promise<string | null>
  listPayments: (input: {
    accessToken: string
    merchantId: string | null
    page: number
    size: number
  }) => Promise<PaymentPage>
}

export async function handlePaymentsGet(
  request: Request,
  deps: PaymentsDependencies,
): Promise<Response> {
  if (!deps.identityConfigured()) {
    return errorResponse(503, "IDENTITY_NOT_CONFIGURED", "Identity provider is not configured.")
  }

  const session = await deps.getSession()
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Authentication is required.")
  }

  const accessToken = await deps.getAccessToken(request)
  if (!accessToken) {
    return errorResponse(401, "UNAUTHENTICATED", "Authentication is required.")
  }

  const requestedMerchant = new URL(request.url).searchParams.get("merchantId")
  const pagination = readPagination(new URL(request.url))
  if (!pagination.ok) {
    return errorResponse(400, "INVALID_QUERY", "Page and size must be within the allowed range.")
  }

  try {
    const page = await deps.listPayments({
      accessToken,
      merchantId: requestedMerchant,
      page: pagination.page,
      size: pagination.size,
    })
    return jsonResponse(200, page)
  } catch (error) {
    if (error instanceof FintechError) return mapUpstream(error)
    return errorResponse(502, "UPSTREAM_UNAVAILABLE", "Payments are temporarily unavailable.")
  }
}

function readPagination(url: URL): { ok: true; page: number; size: number } | { ok: false } {
  const page = readInteger(url.searchParams.get("page"), 0)
  const size = readInteger(url.searchParams.get("size"), 20)
  if (page === null || size === null) return { ok: false }
  if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) return { ok: false }
  return { ok: true, page, size }
}

function readInteger(value: string | null, fallback: number): number | null {
  if (value === null || value === "") return fallback
  if (!/^\d+$/.test(value)) return null
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) return null
  return parsed
}

function mapUpstream(error: FintechError): Response {
  if (error.code === "RATE_LIMITED") {
    return errorResponse(429, "RATE_LIMITED", "Too many payment requests. Try again shortly.")
  }
  if (error.code === "TIMEOUT") {
    return errorResponse(504, "TIMEOUT", "The payments service timed out.")
  }
  if (error.code === "BACKEND_NOT_CONFIGURED") {
    return errorResponse(503, "BACKEND_NOT_CONFIGURED", "The payments service is not configured.")
  }
  if (error.code === "UPSTREAM_UNAUTHORIZED") {
    return errorResponse(401, "UNAUTHENTICATED", "Authentication is required.")
  }
  if (error.code === "UPSTREAM_FORBIDDEN") {
    return errorResponse(403, "FORBIDDEN", "You do not have access to this merchant.")
  }
  if (error.code === "MERCHANT_NOT_ACTIVE") {
    return errorResponse(409, "MERCHANT_NOT_ACTIVE", "This merchant is not active.")
  }
  if (error.code === "MERCHANT_SELECTION_REQUIRED" || error.status === 409) {
    return errorResponse(409, "MERCHANT_SELECTION_REQUIRED", "Select one of your merchants.")
  }
  return errorResponse(502, "UPSTREAM_UNAVAILABLE", "Payments are temporarily unavailable.")
}

function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse(status, { code, message })
}

function jsonResponse(status: number, body: unknown): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Pragma: "no-cache",
    },
  })
}
