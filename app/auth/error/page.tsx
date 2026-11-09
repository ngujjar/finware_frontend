import { safeAuthError } from "@/lib/auth/session-policy"

const MESSAGES: Record<string, string> = {
  Configuration: "Sign-in is not configured.",
  AccessDenied: "Sign-in was denied.",
  Verification: "The sign-in link could not be verified.",
  OAuthSignin: "The identity provider could not start sign-in.",
  OAuthCallbackError: "The identity provider callback failed.",
  OAuthAccountNotLinked: "This account is not linked.",
  SessionRequired: "Authentication is required.",
  Callback: "The sign-in callback failed.",
  SignInFailed: "Sign-in failed.",
}

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams
  const code = safeAuthError(params.error)
  return (
    <main className="page-content">
      <h1>Sign-in</h1>
      <p className="payments-state">{MESSAGES[code]}</p>
      <p className="payments-state">
        <a href="/api/auth/signin">Try again</a>
      </p>
    </main>
  )
}
