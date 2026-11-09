import "server-only"

import { listPayments } from "@/lib/api/fintech"
import { handlePaymentsGet, type PaymentsDependencies } from "@/lib/api/payments-handler"
import { getAuthenticatedSession, getDashboardAccessToken, identityConfigured } from "@/lib/auth/session"

export function productionPaymentsDependencies(): PaymentsDependencies {
  return {
    identityConfigured,
    getSession: getAuthenticatedSession,
    getAccessToken: getDashboardAccessToken,
    listPayments: ({ accessToken, merchantId, page, size }) =>
      listPayments({
        baseUrl: process.env.FINTECH_API_BASE_URL ?? "",
        accessToken,
        merchantId,
        page,
        size,
      }),
  }
}

export function handleProductionPaymentsGet(request: Request): Promise<Response> {
  return handlePaymentsGet(request, productionPaymentsDependencies())
}
