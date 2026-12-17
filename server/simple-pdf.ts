// Bağımlılıksız tek sayfalık metin PDF üreticisi: demo verisi ve test fikstürleri için.
// ---------------------------------------------------------------- PDF üretimi
export const asciiTr = (t: string) => t.replace(/ğ/g, 'g').replace(/Ğ/g, 'G').replace(/ş/g, 's').replace(/Ş/g, 'S').replace(/ı/g, 'i').replace(/İ/g, 'I');
const pdfEscape = (t: string) => asciiTr(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Tek sayfalık, metin içeren geçerli bir PDF üretir (WinAnsi, Helvetica). */
export function buildPdf(title: string, lines: string[]): Buffer {
  let stream = `BT /F2 18 Tf 50 790 Td (${pdfEscape(title)}) Tj ET\nBT /F1 10.5 Tf 50 762 Td 15 TL\n`;
  for (const line of lines) {
    if (line.startsWith('## ')) stream += `/F2 12 Tf (${pdfEscape(line.slice(3))}) Tj T* /F1 10.5 Tf\n`;
    else stream += `(${pdfEscape(line)}) Tj T*\n`;
  }
  stream += 'ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

