#!/usr/bin/env node
/**
 * Local MOCK of the five Allsoft document-management endpoints, for trying the app without a
 * registered mobile number. Development and demo tool only: it is not part of the build.
 *
 * !! The response BODIES below are INVENTED. The real success responses of validateOTP, search,
 * !! saveDocumentEntry and documentTags have not been observed (see docs/API_INTEGRATION_DOCUMENTATION.md).
 * !! The request side (paths, `token` header, multipart `file` + `data`) mirrors the Postman collection.
 *
 * Usage:   npm run mock:api            then, in a second terminal:   npm run dev:mock
 * Login:   mobile 9000000000, OTP 123456
 *
 * Simulate failures while the app is running:
 *   http://localhost:4181/__ctl?down=1          drop every connection (network failure, offline fallback)
 *   http://localhost:4181/__ctl?failUpload=1    saveDocumentEntry answers HTTP 500 (optimistic rollback)
 *   http://localhost:4181/__ctl?holdUpload=1    saveDocumentEntry takes 4 s (watch the "Syncing" row)
 * Use =0 to switch a flag off again.
 */
import http from 'node:http'

const PORT = Number(process.env.MOCK_API_PORT ?? 4181)
const TOTAL = Number(process.env.MOCK_DOCS ?? 1500)
const MOBILE = '9000000000'
const OTP = '123456'
const TOKEN = 'mock-token-not-a-secret'

const flags = { down: false, failUpload: false, holdUpload: false }

const HEADS = {
  Personal: ['John', 'Tom', 'Emily', 'Sophia', 'Michael'],
  Professional: ['Accounts', 'HR', 'IT', 'Finance', 'Legal', 'Operations'],
}

/** Like the real API: documents are listed OLDEST FIRST, and every row carries `upload_time` (no timezone). */
const SEED_START = Date.UTC(2026, 0, 1)
const uploadTime = (ms) => new Date(ms).toISOString().slice(0, 19)

const docs = Array.from({ length: TOTAL }, (_, index) => {
  const id = index + 1
  const major = id % 2 ? 'Professional' : 'Personal'
  const minors = HEADS[major]
  return {
    document_id: id,
    file_name: `Invoice ${id}.${id % 3 === 0 ? 'png' : 'pdf'}`,
    major_head: major,
    minor_head: minors[id % minors.length],
    document_date: `${String((id % 28) + 1).padStart(2, '0')}-${String((id % 9) + 1).padStart(2, '0')}-2026`,
    document_remarks: `Invoice ${id}`,
    tags: [{ tag_name: id % 2 ? 'finance' : 'family' }, { tag_name: `batch${id % 5}` }],
    uploaded_by: 'mock-user',
    upload_time: uploadTime(SEED_START + id * 60_000),
    file_url: `http://localhost:${PORT}/files/${id}`,
  }
})
const knownTags = new Set(docs.flatMap((doc) => doc.tags.map((tag) => tag.tag_name)))

/** A tiny but valid one-page PDF. */
function pdf(label) {
  const content = `BT /F1 24 Tf 72 700 Td (${label}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offsets = []
  objects.forEach((body, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(out, 'latin1')
}
/** A 1x1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'token,content-type')
  res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS')
}
function send(res, status, body) {
  cors(res)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')

    if (url.pathname === '/__ctl') {
      for (const [key, value] of url.searchParams) if (key in flags) flags[key] = value === '1'
      return send(res, 200, flags)
    }
    if (req.method === 'OPTIONS') {
      cors(res)
      return res.end()
    }
    if (flags.down) return req.socket.destroy()

    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', async () => {
      const raw = Buffer.concat(chunks)
      const path = url.pathname

      if (path.startsWith('/files/')) {
        const id = Number(path.split('/').pop())
        cors(res)
        if (id % 3 === 0) {
          res.setHeader('Content-Type', 'image/png')
          return res.end(PNG)
        }
        res.setHeader('Content-Type', 'application/pdf')
        return res.end(pdf(`Mock document ${id}`))
      }

      const json = () => {
        try {
          return JSON.parse(raw.toString('utf8'))
        } catch {
          return {}
        }
      }

      if (path.endsWith('/generateOTP')) {
        return json().mobile_number === MOBILE
          ? send(res, 200, { status: true, message: 'OTP sent' })
          : send(res, 200, { status: false, data: 'This Mobile Number is not yet Registered.' })
      }
      if (path.endsWith('/validateOTP')) {
        return json().otp === OTP
          ? send(res, 200, { status: true, data: { token: TOKEN } })
          : send(res, 200, { status: false, message: 'Error : Invalid OTP' })
      }

      if (req.headers.token !== TOKEN) return send(res, 401, { message: 'Un-Authorized Request.', status: false })

      if (path.endsWith('/documentTags')) {
        const term = String(json().term ?? '').toLowerCase()
        const data = [...knownTags].filter((tag) => tag.toLowerCase().includes(term)).map((tag_name) => ({ tag_name }))
        return send(res, 200, { status: true, data })
      }

      if (path.endsWith('/saveDocumentEntry')) {
        if (flags.holdUpload) await sleep(4000)
        if (flags.failUpload) return send(res, 500, { status: false, message: 'Simulated server failure' })
        const match = /name="data"\r\n\r\n([\s\S]*?)\r\n--/.exec(raw.toString('latin1'))
        let data = {}
        try {
          data = JSON.parse(match?.[1] ?? '{}')
        } catch {
          // keep the empty object; the mock accepts anything
        }
        const tags = (data.tags ?? []).map((tag) => (typeof tag === 'string' ? tag : tag.tag_name))
        tags.forEach((tag) => knownTags.add(tag))
        const id = docs.length + 1
        docs.push({ // oldest first, like the real API: a new upload goes to the END of the list
          document_id: id,
          file_name: `uploaded-${id}.pdf`,
          major_head: data.major_head,
          minor_head: data.minor_head,
          document_date: data.document_date,
          document_remarks: data.document_remarks ?? '',
          tags: tags.map((tag_name) => ({ tag_name })),
          uploaded_by: 'mock-user',
          upload_time: uploadTime(Date.now()),
          file_url: `http://localhost:${PORT}/files/${id}`,
        })
        return send(res, 200, { status: true, message: 'Document saved' })
      }

      if (path.endsWith('/searchDocumentEntry')) {
        const body = json()
        let list = docs
        if (body.major_head) list = list.filter((doc) => doc.major_head === body.major_head)
        if (body.minor_head) list = list.filter((doc) => doc.minor_head === body.minor_head)
        const wanted = (body.tags ?? []).map((tag) => String(tag.tag_name ?? tag).toLowerCase())
        if (wanted.length > 0) {
          list = list.filter((doc) => doc.tags.some((tag) => wanted.includes(tag.tag_name.toLowerCase())))
        }
        const query = String(body.search?.value ?? '').toLowerCase()
        if (query) list = list.filter((doc) => doc.document_remarks.toLowerCase().includes(query))
        const start = Number(body.start) || 0
        const length = Number(body.length) || 10
        return send(res, 200, {
          status: true,
          data: list.slice(start, start + length),
          recordsTotal: docs.length,
          recordsFiltered: list.length,
        })
      }

      send(res, 404, { status: false, message: `No such endpoint: ${path}` })
    })
  })
  .listen(PORT, () => {
    console.log(`Mock Allsoft API on http://localhost:${PORT}/api  (${TOTAL} documents)`)
    console.log(`Sign in with mobile ${MOBILE} and OTP ${OTP}. Bodies are invented; see the file header.`)
  })
