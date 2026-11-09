const LOOPBACK = new Set(["localhost", "127.0.0.1"])

export function trustedIssuer(value: string | undefined): boolean {
  if (!value) return false
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.username || url.password || url.search || url.hash) return false
  if (url.protocol === "https:") return true
  return url.protocol === "http:" && LOOPBACK.has(url.hostname)
}

export function trustedApplicationUrl(value: string | undefined): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

export function identityEnvironmentReady(env: Record<string, string | undefined>): boolean {
  return (
    Boolean(env.AUTH_SECRET) &&
    trustedIssuer(env.AUTH_OIDC_ISSUER) &&
    Boolean(env.AUTH_OIDC_CLIENT_ID) &&
    Boolean(env.AUTH_OIDC_CLIENT_SECRET) &&
    Boolean(env.AUTH_OIDC_AUDIENCE) &&
    trustedApplicationUrl(env.AUTH_URL)
  )
}

function jwtShape(value: string): boolean {
  const parts = value.split(".")
  return parts.length === 3 && parts.every((part) => part.length > 0)
}

export function serverIdToken(account: { access_token?: unknown; id_token?: unknown } | null | undefined): string | null {
  const idToken = account?.id_token
  if (typeof idToken !== "string" || !jwtShape(idToken)) return null
  return idToken
}

export function publicSessionUser(subject: unknown): { id: string } | null {
  if (typeof subject !== "string" || subject.length === 0) return null
  return { id: subject }
}

const AUTH_ERROR_CODES = new Set([
  "Configuration",
  "AccessDenied",
  "Verification",
  "OAuthSignin",
  "OAuthCallbackError",
  "OAuthAccountNotLinked",
  "SessionRequired",
  "Callback",
])

export function safeAuthError(code: string | undefined): string {
  if (code && AUTH_ERROR_CODES.has(code)) return code
  return "SignInFailed"
}
