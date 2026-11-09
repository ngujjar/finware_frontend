import { handleProductionMembershipsGet } from "@/lib/api/memberships-production"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  return handleProductionMembershipsGet(request)
}
