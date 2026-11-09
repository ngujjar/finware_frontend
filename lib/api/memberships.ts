export type MembershipSummary = {
  membershipId: string
  merchantId: string
  merchantCode: string
  merchantName: string
  role: string
  merchantStatus: string
}

export function parseMemberships(payload: unknown): MembershipSummary[] {
  if (!Array.isArray(payload)) {
    throw new Error("MALFORMED_RESPONSE")
  }
  return payload.map(parseMembership)
}

function parseMembership(value: unknown): MembershipSummary {
  if (!value || typeof value !== "object") throw new Error("MALFORMED_RESPONSE")
  const record = value as Record<string, unknown>
  return {
    membershipId: requiredString(record.membershipId),
    merchantId: requiredString(record.merchantId),
    merchantCode: requiredString(record.merchantCode),
    merchantName: requiredString(record.merchantName),
    role: requiredString(record.role),
    merchantStatus: requiredString(record.merchantStatus),
  }
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new Error("MALFORMED_RESPONSE")
  return value
}
