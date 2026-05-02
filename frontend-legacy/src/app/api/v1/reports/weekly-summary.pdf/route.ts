import { NextResponse } from "next/server";
import { incidents, users } from "../../../_mock/data";

// Tiny single-page PDF generator (Courier 10pt, US Letter). Mirrors the
// backend's pure-stdlib emitter so mock-mode produces a real, viewable PDF.

function escapePdf(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildPdf(lines: string[]): Uint8Array {
  let stream = "BT\n/F1 10 Tf\n12 TL\n72 740 Td\n";
  lines.forEach((line, i) => {
    stream += i === 0 ? `(${escapePdf(line)}) Tj\n` : `T*\n(${escapePdf(line)}) Tj\n`;
  });
  stream += "ET\n";
  const streamBytes = new TextEncoder().encode(stream);

  const objects: Uint8Array[] = [
    new TextEncoder().encode("<< /Type /Catalog /Pages 2 0 R >>"),
    new TextEncoder().encode("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    new TextEncoder().encode(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    ),
    concatBytes(
      new TextEncoder().encode(`<< /Length ${streamBytes.byteLength} >>\nstream\n`),
      streamBytes,
      new TextEncoder().encode("endstream"),
    ),
    new TextEncoder().encode("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"),
  ];

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let pos = 0;
  const push = (b: Uint8Array) => {
    chunks.push(b);
    pos += b.byteLength;
  };
  push(new TextEncoder().encode("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"));
  objects.forEach((body, idx) => {
    offsets.push(pos);
    push(new TextEncoder().encode(`${idx + 1} 0 obj\n`));
    push(body);
    push(new TextEncoder().encode("\nendobj\n"));
  });
  const xref = pos;
  push(new TextEncoder().encode(`xref\n0 ${objects.length + 1}\n`));
  push(new TextEncoder().encode("0000000000 65535 f \n"));
  for (const off of offsets.slice(1)) {
    push(new TextEncoder().encode(`${off.toString().padStart(10, "0")} 00000 n \n`));
  }
  push(new TextEncoder().encode(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return concatBytes(...chunks);
}

function concatBytes(...arrs: Uint8Array[]): Uint8Array {
  const total = arrs.reduce((s, a) => s + a.byteLength, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.byteLength;
  }
  return out;
}

export async function GET() {
  const now = new Date();
  const blocked = incidents.filter((i) => i.blocked).length;
  const avg =
    incidents.length > 0 ? incidents.reduce((a, i) => a + i.riskScore, 0) / incidents.length : 0;

  const lines = [
    "SENTINEL — Weekly Security Summary",
    `Generated: ${now.toISOString()}`,
    "",
    "OVERVIEW",
    `  Total incidents : ${incidents.length}`,
    `  Blocked         : ${blocked}`,
    `  Avg risk score  : ${avg.toFixed(1)}`,
    "",
    "TOP RISK USERS",
    ...users
      .slice()
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 5)
      .map((u) => `  ${u.username.padEnd(20)}  risk ${String(u.riskScore).padStart(3)}   incidents ${u.incidentCount}`),
    "",
    "HIGHEST-RISK INCIDENTS",
    ...incidents
      .slice()
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 10)
      .map(
        (i) =>
          `  ${new Date(i.timestamp).toISOString().slice(0, 16)}  risk ${String(i.riskScore).padStart(3)}  ${i.username.padEnd(14)}  →  ${i.destination.slice(0, 40)}`,
      ),
  ];

  const pdf = buildPdf(lines);
  // Buffer.from gives an unambiguous BlobPart across TS lib versions.
  const buffer = Buffer.from(pdf);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=sentinel-weekly-summary.pdf",
    },
  });
}
