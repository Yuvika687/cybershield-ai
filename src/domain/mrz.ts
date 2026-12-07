/** ICAO 9303 check digit (weights 7-3-1). Real algorithm, used on specimen and user-entered MRZ text. */
export function mrzCheckDigit(s: string) {
  const w = [7, 3, 1]
  let sum = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    let v = 0
    if (c >= '0' && c <= '9') v = c.charCodeAt(0) - 48
    else if (c >= 'A' && c <= 'Z') v = c.charCodeAt(0) - 55
    else v = 0 // '<'
    sum += v * w[i % 3]
  }
  return sum % 10
}

export interface MrzCheck {
  field: string
  value: string
  expected: number
  found: string
  ok: boolean
}

/** Validates TD3-style line 2 (44 chars): document no, DOB, expiry check digits. */
export function validateMrzLine2(line: string): MrzCheck[] | null {
  const l = line.toUpperCase().replace(/\s/g, '')
  if (l.length !== 44) return null
  const f = (field: string, value: string, found: string): MrzCheck => {
    const expected = mrzCheckDigit(value)
    return { field, value, expected, found, ok: String(expected) === found }
  }
  return [f('Document number', l.slice(0, 9), l[9]), f('Date of birth', l.slice(13, 19), l[19]), f('Expiry date', l.slice(21, 27), l[27])]
}
