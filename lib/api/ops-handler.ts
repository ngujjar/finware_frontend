import {
  FintechError,
  createPayment,
  getPayment,
  getProjection,
  listLedger,
  listMerchantAccounts,
  listOutboxEvents,
  transitionPayment,
} from "@/lib/api/fintech"
import type { MembershipSummary } from "@/lib/api/memberships"

export type OpsDependencies = {
  identityConfigured: () => boolean
  getSession: () => Promise<{ userId: string } | null>
  getAccessToken: (request: Request) => Promise<string | null>
  baseUrl: () => string
  listMemberships: (accessToken: string) => Promise<MembershipSummary[]>
}

function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

export async function handleOpsRequest(request: Request, deps: OpsDependencies): Promise<Response> {
  if (!deps.identityConfigured()) {
    return error(503, "IDENTITY_NOT_CONFIGURED", "Identity provider is not configured.")
  }
  const session = await deps.getSession()
  const accessToken = await deps.getAccessToken(request)
  if (!session || !accessToken) {
    return error(401, "UNAUTHENTICATED", "Authentication is required.")
  }

  const url = new URL(request.url)
  const baseUrl = deps.baseUrl()
  const paymentId = url.searchParams.get("paymentId")
  const merchantId = url.searchParams.get("merchantId")

  try {
    if (request.method === "GET") {
      const resource = url.searchParams.get("resource")
      if (!paymentId && resource !== "accounts") {
        return error(400, "INVALID_QUERY", "paymentId is required.")
      }
      if (resource === "payment" && paymentId) {
        return Response.json(await getPayment({ baseUrl, accessToken, paymentId }), { headers: noStore() })
      }
      if (resource === "ledger" && paymentId) {
        return Response.json(await listLedger({ baseUrl, accessToken, paymentId }), { headers: noStore() })
      }
      if (resource === "outbox" && paymentId) {
        return Response.json(await listOutboxEvents({ baseUrl, accessToken, paymentId }), { headers: noStore() })
      }
      if (resource === "projection" && paymentId) {
        return Response.json(await getProjection({ baseUrl, accessToken, paymentId }), { headers: noStore() })
      }
      if (resource === "accounts" && merchantId) {
        return Response.json(await listMerchantAccounts({ baseUrl, accessToken, merchantId }), {
          headers: noStore(),
        })
      }
      return error(400, "INVALID_QUERY", "Unknown resource.")
    }

    if (request.method === "POST") {
      const body = (await request.json()) as Record<string, unknown>
      const action = typeof body.action === "string" ? body.action : ""
      const idempotencyKey =
        typeof body.idempotencyKey === "string" && body.idempotencyKey.length >= 8
          ? body.idempotencyKey
          : newIdempotencyKey()

      if (action === "create") {
        const merchant = String(body.merchantId ?? "")
        await requireOperator(deps, accessToken, merchant)
        const accountId = String(body.accountId ?? "")
        const amount = String(body.amount ?? "")
        const currency = String(body.currency ?? "USD")
        const result = await createPayment({
          baseUrl,
          accessToken,
          idempotencyKey,
          body: {
            merchantId: merchant,
            accountId,
            amount,
            currency,
            merchantReference: typeof body.merchantReference === "string" ? body.merchantReference : null,
            description: typeof body.description === "string" ? body.description : null,
          },
        })
        return Response.json(
          { ...result.payment, idempotencyReplayed: result.replayed, idempotencyKey },
          { status: 201, headers: noStore() },
        )
      }

      if (action === "transition") {
        const id = String(body.paymentId ?? "")
        const status = String(body.status ?? "")
        const payment = await getPayment({ baseUrl, accessToken, paymentId: id })
        await requireOperator(deps, accessToken, payment.merchantId)
        const result = await transitionPayment({
          baseUrl,
          accessToken,
          paymentId: id,
          idempotencyKey,
          status,
        })
        return Response.json(
          { ...result.payment, idempotencyReplayed: result.replayed, idempotencyKey },
          { headers: noStore() },
        )
      }

      return error(400, "INVALID_ACTION", "Unknown action.")
    }

    return error(405, "METHOD_NOT_ALLOWED", "Method not allowed.")
  } catch (err) {
    if (err instanceof FintechError) {
      return error(err.status >= 400 && err.status < 600 ? err.status : 502, err.code, err.code)
    }
    if (err instanceof OperatorRequiredError) {
      return error(403, "OPERATOR_REQUIRED", "OPERATOR membership is required for this action.")
    }
    return error(502, "UPSTREAM_UNAVAILABLE", "Upstream unavailable.")
  }
}

class OperatorRequiredError extends Error {}

async function requireOperator(deps: OpsDependencies, accessToken: string, merchantId: string): Promise<void> {
  if (!merchantId) {
    throw new OperatorRequiredError()
  }
  const memberships = await deps.listMemberships(accessToken)
  const match = memberships.find((m) => m.merchantId === merchantId && m.role === "OPERATOR")
  if (!match) {
    throw new OperatorRequiredError()
  }
}

function error(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status, headers: noStore() })
}

function noStore(): HeadersInit {
  return { "Cache-Control": "private, no-store", Pragma: "no-cache" }
}
