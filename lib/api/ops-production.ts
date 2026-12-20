import "server-only"

import { handleOpsRequest, type OpsDependencies } from "@/lib/api/ops-handler"
import { listMembershipsFromBackend } from "@/lib/api/memberships-handler"
import { getAuthenticatedSession, getDashboardAccessToken, identityConfigured } from "@/lib/auth/session"

export function productionOpsDependencies(): OpsDependencies {
  return {
    identityConfigured,
    getSession: getAuthenticatedSession,
    getAccessToken: getDashboardAccessToken,
    baseUrl: () => process.env.FINTECH_API_BASE_URL ?? "",
    listMemberships: (accessToken) =>
      listMembershipsFromBackend({
        baseUrl: process.env.FINTECH_API_BASE_URL ?? "",
        accessToken,
      }),
  }
}

export function handleProductionOps(request: Request): Promise<Response> {
  return handleOpsRequest(request, productionOpsDependencies())
}
