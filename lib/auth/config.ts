import "server-only"

import NextAuth, { type NextAuthResult } from "next-auth"
import type { OIDCConfig } from "next-auth/providers"

import { identityEnvironmentReady, publicSessionUser, serverIdToken } from "@/lib/auth/session-policy"

let cached: NextAuthResult | undefined

export function identityConfigured(): boolean {
  return identityEnvironmentReady(process.env)
}

export function getNextAuth(): NextAuthResult | null {
  if (!identityConfigured()) return null
  if (cached) return cached

  const issuer = process.env.AUTH_OIDC_ISSUER
  const clientId = process.env.AUTH_OIDC_CLIENT_ID
  const clientSecret = process.env.AUTH_OIDC_CLIENT_SECRET
  const audience = process.env.AUTH_OIDC_AUDIENCE
  if (!issuer || !clientId || !clientSecret || !audience) return null

  const organization: OIDCConfig<Record<string, unknown>> = {
    id: "organization",
    name: "Organization",
    type: "oidc",
    issuer,
    clientId,
    clientSecret,
    checks: ["pkce", "state"],
    authorization: {
      params: {
        audience,
      },
    },
  }

  cached = NextAuth({
    trustHost: true,
    secret: process.env.AUTH_SECRET,
    session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
    pages: { error: "/auth/error" },
    useSecureCookies: process.env.NODE_ENV === "production",
    cookies: {
      sessionToken: {
        options: {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
        },
      },
    },
    providers: [organization],
    callbacks: {
      signIn({ account }) {
        return serverIdToken(account) !== null
      },
      jwt({ token, account }) {
        if (account) {
          const idToken = serverIdToken(account)
          if (idToken) token.idToken = idToken
          else delete token.idToken
        }
        return token
      },
      session({ session, token }) {
        const user = publicSessionUser(token.sub)
        if (user) session.user = { ...session.user, id: user.id }
        return session
      },
    },
  })

  return cached
}
