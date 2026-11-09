import { NextResponse, type NextRequest } from "next/server"

import { getNextAuth } from "@/lib/auth/config"

export const dynamic = "force-dynamic"

function unavailable() {
  return NextResponse.json(
    { code: "IDENTITY_NOT_CONFIGURED", message: "Identity provider is not configured." },
    { status: 503, headers: { "Cache-Control": "private, no-store" } },
  )
}

export async function GET(request: NextRequest) {
  const auth = getNextAuth()
  if (!auth) return unavailable()
  return auth.handlers.GET(request)
}

export async function POST(request: NextRequest) {
  const auth = getNextAuth()
  if (!auth) return unavailable()
  return auth.handlers.POST(request)
}
