export type PaymentLifecycleStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "CANCELLED"

const ALLOWED: Record<PaymentLifecycleStatus, readonly PaymentLifecycleStatus[]> = {
  CREATED: ["PENDING", "CANCELLED"],
  PENDING: ["AUTHORIZED", "FAILED", "CANCELLED"],
  AUTHORIZED: ["CAPTURED", "FAILED", "CANCELLED"],
  CAPTURED: [],
  FAILED: [],
  CANCELLED: [],
}

export function isPaymentLifecycleStatus(value: string): value is PaymentLifecycleStatus {
  return Object.prototype.hasOwnProperty.call(ALLOWED, value)
}

/** UI helper only — Spring FSM remains the security boundary. */
export function canTransition(from: string, to: string): boolean {
  if (!isPaymentLifecycleStatus(from) || !isPaymentLifecycleStatus(to)) return false
  return ALLOWED[from].includes(to)
}

export function allowedTransitions(from: string): PaymentLifecycleStatus[] {
  if (!isPaymentLifecycleStatus(from)) return []
  return [...ALLOWED[from]]
}
