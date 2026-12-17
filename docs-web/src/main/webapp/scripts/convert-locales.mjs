import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const localeDir = path.resolve(__dirname, '..', 'src', 'locale')

/**
 * Converts AngularJS angular-translate strings to vue-i18n v11 safe message strings:
 * 1. {{ key }} -> {key}
 * 2. Escapes literal '@' (e.g. email examples) as {'@'} so vue-i18n does not treat it as linked message syntax.
 * 3. Escapes stray single '{' or '}' that are NOT valid {identifier} placeholders.
 */
function convertValue(str) {
  if (typeof str !== 'string') return str

  // Step 1: Temporarily replace valid AngularJS {{ key }} with sentinel tokens
  const placeholders = []
  let s = str.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key) => {
    const idx = placeholders.length
    placeholders.push(key)
    return `__PH_${idx}__`
  })

  // Step 2: Escape any remaining literal '{', '}', '@' (not inside sentinel)
  // Note: escape braces first so we don't double-escape the braces we introduce for '@'
  s = s.replace(/\{/g, '__LBRACE__').replace(/\}/g, '__RBRACE__')
  s = s.replace(/@/g, "{'@'}")
  s = s.replace(/__LBRACE__/g, "{'{'}").replace(/__RBRACE__/g, "{'}'}")

  // Step 3: Restore valid placeholders as {key}
  s = s.replace(/__PH_(\d+)__/g, (_, idx) => `{${placeholders[Number(idx)]}}`)

  return s
}

function walk(obj) {
  if (typeof obj === 'string') return convertValue(obj)
  if (Array.isArray(obj)) return obj.map(walk)
  if (obj && typeof obj === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(obj)) {
      out[k] = walk(v)
    }
    return out
  }
  return obj
}

const files = fs.readdirSync(localeDir).filter((f) => f.endsWith('.json')).sort()
for (const file of files) {
  const fullPath = path.join(localeDir, file)
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  const converted = walk(raw)
  fs.writeFileSync(fullPath, JSON.stringify(converted, null, 2) + '\n', 'utf8')
}
console.log(`Converted ${files.length} locale files to vue-i18n v11 syntax.`)
