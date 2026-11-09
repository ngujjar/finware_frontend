import { describe, expect, it } from "vitest"

import {
  identityEnvironmentReady,
  publicSessionUser,
  safeAuthError,
  serverIdToken,
  trustedIssuer,
} from "@/lib/auth/session-policy"

const ready = {
  AUTH_SECRET: "server-only-secret",
  AUTH_OIDC_ISSUER: "https://idp.example/realms/fin",
  AUTH_OIDC_CLIENT_ID: "fin-dashboard",
  AUTH_OIDC_CLIENT_SECRET: "server-only-client-secret",
  AUTH_OIDC_AUDIENCE: "https://api.example",
  AUTH_URL: "https://dashboard.example",
}

describe("oidc session policy", () => {
  it("accepts a configured https issuer and keeps the access token off the public session", () => {
    expect(identityEnvironmentReady(ready)).toBe(true)
    expect(serverIdToken({ access_token: "opaque-access", id_token: "header.payload.signature" })).toBe(
      "header.payload.signature",
    )
    expect(publicSessionUser("subject-1")).toEqual({ id: "subject-1" })
    expect(publicSessionUser("subject-1")).not.toHaveProperty("accessToken")
  })

  it("fails closed for a missing issuer, an http issuer, an id token, or a raw callback error", () => {
    expect(identityEnvironmentReady({ ...ready, AUTH_OIDC_ISSUER: "" })).toBe(false)
    expect(identityEnvironmentReady({ ...ready, AUTH_OIDC_AUDIENCE: "" })).toBe(false)
    expect(trustedIssuer("http://idp.example")).toBe(false)
    expect(trustedIssuer("http://127.0.0.1:8080/realms/fin")).toBe(true)
    expect(serverIdToken({ access_token: "opaque-access" })).toBeNull()
    expect(serverIdToken({ access_token: "header.payload.signature", id_token: "not-a-jwt" })).toBeNull()
    expect(safeAuthError("access_token=secret")).toBe("SignInFailed")
  })
})