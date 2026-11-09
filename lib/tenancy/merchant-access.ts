import "server-only"

/**
 * Merchant membership is resolved only by Spring Boot from merchant_memberships.
 * This module must not return or store a merchant API key.
 * A browser merchantId is a selection hint forwarded to the backend, which
 * checks it against the authenticated user's active membership.
 */
export {}
