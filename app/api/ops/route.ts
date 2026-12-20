import { handleProductionOps } from "@/lib/api/ops-production"

export async function GET(request: Request): Promise<Response> {
  return handleProductionOps(request)
}

export async function POST(request: Request): Promise<Response> {
  return handleProductionOps(request)
}
