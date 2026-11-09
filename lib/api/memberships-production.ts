import "server-only"

import { getAuthenticatedSession, getDashboardAccessToken, identityConfigured } from "@/lib/auth/session"
import { handleMembershipsGet, listMembershipsFromBackend, type MembershipDependencies } from "@/lib/api/memberships-handler"

export function productionMembershipDependencies(): MembershipDependencies {
  return {
    identityConfigured,
    getSession: getAuthenticatedSession,
    getAccessToken: getDashboardAccessToken,
    listMemberships: (accessToken) =>
      listMembershipsFromBackend({
        baseUrl: process.env.FINTECH_API_BASE_URL ?? "",
        accessToken,
      }),
  }
}

export function handleProductionMembershipsGet(request: Request): Promise<Response> {
  return handleMembershipsGet(request, productionMembershipDependencies())
}
