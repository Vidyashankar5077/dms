/** Hides all but the last four digits, e.g. `••••••3210`. */
export function maskMobileNumber(mobileNumber: string): string {
  const visible = mobileNumber.slice(-4)
  const hidden = '•'.repeat(Math.max(mobileNumber.length - visible.length, 0))
  return `${hidden}${visible}`
}

/** Thousands-separated integer, e.g. `2,486`. */
export function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}
