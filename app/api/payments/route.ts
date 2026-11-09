import { handleProductionPaymentsGet } from "@/lib/api/payments-production"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  return handleProductionPaymentsGet(request)
}
