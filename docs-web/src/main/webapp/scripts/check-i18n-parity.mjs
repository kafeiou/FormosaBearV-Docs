import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { baseCompile } from '@intlify/message-compiler'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const localeDir = path.resolve(__dirname, '..', 'src', 'locale')

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flatten(v, key, out)
    } else {
      out[key] = v
    }
  }
  return out
}

const files = fs.readdirSync(localeDir).filter((f) => f.endsWith('.json')).sort()
if (!files.includes('en.json')) {
  console.error('Missing base locale en.json')
  process.exit(1)
}

const baseFlat = flatten(JSON.parse(fs.readFileSync(path.join(localeDir, 'en.json'), 'utf8')))
const baseKeys = Object.keys(baseFlat)

let errors = 0
for (const file of files) {
  const fullPath = path.join(localeDir, file)
  const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  const flat = flatten(data)

  // Check missing keys compared to en.json
  const missing = baseKeys.filter((k) => !(k in flat))
  if (missing.length > 0) {
    console.error(`[${file}] Missing ${missing.length} key(s): ${missing.slice(0, 10).join(', ')}`)
    errors += missing.length
  }

  // Compile every string with vue-i18n message compiler
  for (const [k, v] of Object.entries(flat)) {
    if (typeof v !== 'string') continue
    let compileErr = null
    baseCompile(v, {
      onError(err) {
        compileErr = err
      },
    })
    if (compileErr) {
      console.error(`[${file}] Invalid vue-i18n syntax at "${k}": ${compileErr.message} -> ${JSON.stringify(v)}`)
      errors++
    }
  }
}

// Verify every static t('...') key referenced in src/**/*.{vue,ts} resolves to a string in en.json
const srcRoot = path.resolve(__dirname, '..', 'src')
function walkSource(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walkSource(p, out)
    else if (p.endsWith('.vue') || p.endsWith('.ts')) out.push(p)
  }
  return out
}
const keyPattern = /\bt\(\s*'([a-zA-Z0-9_.-]+)'/g
for (const srcFile of walkSource(srcRoot)) {
  const txt = fs.readFileSync(srcFile, 'utf8')
  let match
  while ((match = keyPattern.exec(txt)) !== null) {
    const k = match[1]
    if (typeof baseFlat[k] !== 'string') {
      console.error(`[${path.relative(srcRoot, srcFile)}] Invalid or non-string i18n key: "${k}"`)
      errors++
    }
  }
}

if (errors > 0) {
  console.error(`i18n parity check failed with ${errors} error(s).`)
  process.exit(1)
}

console.log(`i18n check PASSED: ${files.length} locales, ${baseKeys.length} keys each, 0 syntax or missing-key errors.`)
