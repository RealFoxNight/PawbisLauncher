import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const root = new URL('..', import.meta.url)
const sourcePath = fileURLToPath(new URL('../src/renderer/src/i18n.ts', import.meta.url))
const outputPath = fileURLToPath(new URL('../src/renderer/src/i18n-fa.ts', import.meta.url))

function fileURLToPath(url) {
  return new URL(url).pathname.replace(/^\//, process.platform === 'win32' ? '' : '/')
}

const source = readFileSync(sourcePath, 'utf8')
const ast = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true)
const entries = []

function literal(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : null
}
function propertyName(node) {
  return ts.isIdentifier(node) ? node.text : literal(node)
}
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'dictionary' && ts.isObjectLiteralExpression(node.initializer)) {
    for (const property of node.initializer.properties) {
      if (!ts.isPropertyAssignment(property)) continue
      const key = propertyName(property.name)
      if (!key || !ts.isArrayLiteralExpression(property.initializer)) continue
      const english = literal(property.initializer.elements[0])
      if (english) entries.push([key, english])
    }
  }
  ts.forEachChild(node, visit)
}
visit(ast)

const existing = existsSync(outputPath) ? JSON.parse(readFileSync(outputPath, 'utf8').replace(/^export default /, '').trim().replace(/;$/, '')) : {}
const needed = entries.filter(([key]) => typeof existing[key] !== 'string' || !existing[key].trim())
if (!needed.length) {
  console.log(`Persian translations are complete: ${entries.length} strings.`)
  process.exit(0)
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function translate(text) {
  const placeholders = []
  const protectedText = text.replace(/\{(\w+)\}/g, (_, name) => {
    const token = `__PAWBIS_PH_${placeholders.length}__`
    placeholders.push(name)
    return token
  })
  const url = new URL('https://translate.googleapis.com/translate_a/single')
  url.searchParams.set('client', 'gtx')
  url.searchParams.set('sl', 'en')
  url.searchParams.set('tl', 'fa')
  url.searchParams.set('dt', 't')
  url.searchParams.set('q', protectedText)
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'PawbisLauncher/1.0' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      const translated = Array.isArray(data?.[0]) ? data[0].map(part => part?.[0] ?? '').join('') : ''
      if (!translated) throw new Error('Empty translation')
      return translated.replace(/__PAWBIS_PH_(\d+)__/g, (_, index) => {
        const name = placeholders[Number(index)]
        return name ? `{${name}}` : _
      })
    } catch (error) {
      if (attempt === 4) throw error
      await sleep(350 * attempt)
    }
  }
}

const concurrency = 6
let next = 0
let completed = 0
const queue = async () => {
  while (true) {
    const index = next++
    if (index >= needed.length) return
    const [key, english] = needed[index]
    let translated
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        translated = await translate(english)
        break
      } catch (error) {
        if (attempt === 3) throw new Error(`Failed to translate "${key}": ${error instanceof Error ? error.message : String(error)}`)
        await sleep(1000 * attempt)
      }
    }
    existing[key] = translated
    completed++
    if (completed % 25 === 0 || completed === needed.length) {
      writeFileSync(outputPath, 'export default ' + JSON.stringify(existing, null, 2) + ';\n', 'utf8')
      console.log(`Translated ${completed}/${needed.length}`)
    }
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, needed.length) }, queue))
writeFileSync(outputPath, JSON.stringify(existing, null, 2) + '\n', 'utf8')
console.log(`Generated ${entries.length} Persian translations in ${'src/renderer/src/i18n-fa.json'}.`)
