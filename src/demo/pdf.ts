/**
 * Builds a minimal, valid one-page PDF (Helvetica text) with no library.
 * DEMO ONLY: used to exercise preview, download and ZIP when the backend gives
 * no file locations.
 */

/** PDF text strings here are Latin-1 only; anything else becomes "?" so byte offsets stay exact. */
function pdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

export function buildDemoPdf(title: string, lines: readonly string[]): Uint8Array {
  const content: string[] = ['BT', '/F1 20 Tf', '50 780 Td', `(${pdfText(title)}) Tj`, '/F1 12 Tf']
  for (const line of lines) content.push('0 -26 Td', `(${pdfText(line)}) Tj`)
  content.push('ET')
  const stream = content.join('\n')

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(pdf.length)
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefAt = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`

  // Every character is ASCII (see pdfText), so string length equals byte length.
  const bytes = new Uint8Array(pdf.length)
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i)
  return bytes
}
