// Copies the OCR engine (Tesseract.js worker, WebAssembly core, English language data) from node_modules
// into public/ocr so the browser loads everything from this site's own origin: no CDN, no third-party
// request, and it works under the production Content-Security-Policy. Runs before dev and build.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const nm = (...p) => join(root, 'node_modules', ...p)
const out = (...p) => join(root, 'public', 'ocr', ...p)

const files = [
  [nm('tesseract.js', 'dist', 'worker.min.js'), out('worker.min.js')],
  // Tesseract picks one of these at runtime depending on what the browser's WebAssembly supports.
  ...['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'].map((name) => [
    nm('tesseract.js-core', `${name}.wasm.js`),
    out('core', `${name}.wasm.js`),
  ]),
  [nm('@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), out('lang', 'eng.traineddata.gz')],
]

let copied = 0
for (const [from, to] of files) {
  if (!existsSync(from)) {
    console.error(`copy-ocr-assets: missing ${from}\nRun "npm install" first.`)
    process.exit(1)
  }
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  copied++
}
console.log(`copy-ocr-assets: ${copied} copied, ${files.length - copied} already up to date (public/ocr)`)
