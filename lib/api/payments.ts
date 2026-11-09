export const PAYMENT_STATUSES = [
  "CREATED",
  "PENDING",
  "AUTHORIZED",
  "CAPTURED",
  "FAILED",
  "CANCELLED",
] as const

export type KnownPaymentStatus = (typeof PAYMENT_STATUSES)[number]

export type PaymentRecord = {
  id: string
  merchantId: string
  accountId: string
  amount: string | number
  currency: string
  status: string
  merchantReference: string | null
  description: string | null
  createdAt: string
  updatedAt: string
}

export type PaymentPage = {
  content: PaymentRecord[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

const STATUS_LABELS: Record<KnownPaymentStatus, string> = {
  CREATED: "Created",
  PENDING: "Pending",
  AUTHORIZED: "Authorized",
  CAPTURED: "Captured",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
}

export function paymentStatusLabel(status: string): string {
  if (status in STATUS_LABELS) return STATUS_LABELS[status as KnownPaymentStatus]
  return status.length > 0 ? status : "Unknown"
}

export function paymentStatusTone(status: string): "success" | "pending" | "failed" {
  if (status === "CAPTURED" || status === "AUTHORIZED") return "success"
  if (status === "CREATED" || status === "PENDING") return "pending"
  return "failed"
}

export function formatAmount(amount: string | number, currency: string): string {
  const numeric = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(numeric)) return `${amount} ${currency}`
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 4,
    }).format(numeric)
  } catch {
    return `${amount} ${currency}`
  }
}

export function formatCreatedAt(value: string, locale = "en-US"): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Unknown time"
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}
