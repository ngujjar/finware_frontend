import "server-only"

import { getToken } from "next-auth/jwt"

import { getNextAuth, identityConfigured } from "@/lib/auth/config"

export type AuthenticatedSession = {
  userId: string
}

export { identityConfigured }

export async function getAuthenticatedSession(): Promise<AuthenticatedSession | null> {
  const nextAuth = getNextAuth()
  if (!nextAuth) return null

  const session = await nextAuth.auth()
  const userId = session?.user?.id
  if (!userId) return null
  return { userId }
}

export async function getDashboardAccessToken(request: Request): Promise<string | null> {
  if (!identityConfigured()) return null
  const token = await getToken({ req: request, secret: process.env.AUTH_SECRET })
  const idToken = token?.idToken
  return typeof idToken === "string" && idToken.length > 0 ? idToken : null
}
