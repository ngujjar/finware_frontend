import { FintechError } from "@/lib/api/fintech"
import { parseMemberships, type MembershipSummary } from "@/lib/api/memberships"

export type MembershipDependencies = {
  identityConfigured: () => boolean
  getSession: () => Promise<{ userId: string } | null>
  getAccessToken: (request: Request) => Promise<string | null>
  listMemberships: (accessToken: string) => Promise<MembershipSummary[]>
}

export async function handleMembershipsGet(request: Request, deps: MembershipDependencies): Promise<Response> {
  if (!deps.identityConfigured()) {
    return errorResponse(503, "IDENTITY_NOT_CONFIGURED", "Identity provider is not configured.")
  }
  const session = await deps.getSession()
  const accessToken = await deps.getAccessToken(request)
  if (!session || !accessToken) {
    return errorResponse(401, "UNAUTHENTICATED", "Authentication is required.")
  }
  try {
    const memberships = await deps.listMemberships(accessToken)
    return Response.json(memberships, { status: 200, headers: privateCache() })
  } catch (error) {
    if (error instanceof FintechError) {
      if (error.code === "UPSTREAM_UNAUTHORIZED") {
        return errorResponse(401, "UNAUTHENTICATED", "Authentication is required.")
      }
      if (error.code === "UPSTREAM_FORBIDDEN") {
        return errorResponse(403, "FORBIDDEN", "You do not have access to this merchant.")
      }
    }
    return errorResponse(502, "UPSTREAM_UNAVAILABLE", "Merchant access is temporarily unavailable.")
  }
}

export async function listMembershipsFromBackend(input: {
  baseUrl: string
  accessToken: string
  fetchImpl?: typeof fetch
}): Promise<MembershipSummary[]> {
  if (!input.baseUrl || !input.accessToken) throw new FintechError(503, "BACKEND_NOT_CONFIGURED")
  const response = await (input.fetchImpl ?? fetch)(new URL("/api/v1/me/memberships", input.baseUrl), {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${input.accessToken}`,
    },
  })
  if (!response.ok) {
    throw new FintechError(response.status, response.status === 401 ? "UPSTREAM_UNAUTHORIZED" : response.status === 403 ? "UPSTREAM_FORBIDDEN" : "UPSTREAM_REJECTED")
  }
  try {
    return parseMemberships(await response.json())
  } catch {
    throw new FintechError(502, "MALFORMED_RESPONSE")
  }
}

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status, headers: privateCache() })
}

function privateCache(): HeadersInit {
  return { "Cache-Control": "private, no-store", Pragma: "no-cache" }
}
