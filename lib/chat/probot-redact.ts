const REDACTED = '[private]'

const EMAIL =
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi

const PHONE =
  /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g

const STREET =
  /\b\d{1,6}\s+[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+){0,5}\s+(?:Street|St|Avenue|Ave|Boulevard|Blvd|Drive|Dr|Road|Rd|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl|Parkway|Pkwy|Highway|Hwy|Trail|Trl)\b\.?/gi

/** Remove email, phone, and street lines before a turn is sent to the model. */
export function redactForModel(text: string): string {
  return text.replace(EMAIL, REDACTED).replace(PHONE, REDACTED).replace(STREET, REDACTED)
}

/**
 * The same cleaning, but each hidden detail gets a numbered placeholder ("[phone 1]", "[email 1]",
 * "[address 1]") the model can pass into a tool. The real values stay on the server in the vault
 * for this turn: fillPrivate puts them back in the pro's own action cards and in the reply shown to
 * them, so the AI provider never sees them. The same value keeps the same placeholder in a turn.
 */
export interface PrivateVault {
  /** "[phone 1]" -> "702 555 1234" */
  values: Map<string, string>
}

export function createPrivateVault(): PrivateVault {
  return { values: new Map() }
}

const KINDS: Array<{ kind: 'email' | 'phone' | 'address'; pattern: RegExp }> = [
  { kind: 'email', pattern: EMAIL },
  { kind: 'phone', pattern: PHONE },
  { kind: 'address', pattern: STREET },
]

export function redactWithTokens(text: string, vault: PrivateVault): string {
  let out = text
  for (const { kind, pattern } of KINDS) {
    out = out.replace(pattern, (match) => {
      const value = match.trim()
      for (const [token, known] of vault.values) {
        if (known === value && token.startsWith(`[${kind} `)) return token
      }
      const count = [...vault.values.keys()].filter((token) => token.startsWith(`[${kind} `)).length
      const token = `[${kind} ${count + 1}]`
      vault.values.set(token, value)
      return token
    })
  }
  return out
}

const TOKEN = /\[(?:email|phone|address) \d+\]/g

/** Put the real values back where the model wrote a placeholder. Unknown placeholders stay as they are. */
export function fillPrivate(text: string, vault: PrivateVault): string {
  if (vault.values.size === 0) return text
  return text.replace(TOKEN, (token) => vault.values.get(token) ?? token)
}

/** fillPrivate on every string in tool arguments (nested objects and lists too). */
export function fillPrivateArgs<T>(value: T, vault: PrivateVault): T {
  if (vault.values.size === 0) return value
  if (typeof value === 'string') return fillPrivate(value, vault) as T
  if (Array.isArray(value)) return value.map((item) => fillPrivateArgs(item, vault)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillPrivateArgs(item, vault)])) as T
  }
  return value
}
