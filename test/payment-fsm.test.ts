import { describe, expect, it } from "vitest"

import { allowedTransitions, canTransition } from "@/lib/api/payment-fsm"

describe("payment FSM helpers", () => {
  it("allows the documented happy path and blocks illegal jumps", () => {
    expect(canTransition("CREATED", "PENDING")).toBe(true)
    expect(canTransition("PENDING", "AUTHORIZED")).toBe(true)
    expect(canTransition("AUTHORIZED", "CAPTURED")).toBe(true)
    expect(canTransition("CREATED", "CAPTURED")).toBe(false)
    expect(canTransition("CAPTURED", "CANCELLED")).toBe(false)
    expect(canTransition("AUTHORIZED", "PENDING")).toBe(false)
  })

  it("lists only legal next statuses for UI buttons", () => {
    expect(allowedTransitions("AUTHORIZED")).toEqual(["CAPTURED", "FAILED", "CANCELLED"])
    expect(allowedTransitions("CAPTURED")).toEqual([])
  })
})
