import { scanInjection } from "./engine";
import { GENESIS, verifyReceipt, type Receipt } from "./receipt-core";

/**
 * Deterministic authenticity / forgery triage.
 *
 * Every check below reads bytes or message headers that the artifact itself
 * carries: chunk CRCs, PDF object tables, EXIF tags, editing-software traces,
 * authentication headers, link destinations. Nothing is inferred from an
 * outside source, so each finding can quote the evidence it came from.
 */

export type ArtifactKind = "pdf" | "jpeg" | "png" | "gif" | "webp" | "email" | "receipt" | "text" | "unknown";
export type Severity = "info" | "warn" | "high";
export type Verdict = "genuine" | "review" | "forged";

export interface Finding {
  id: string;
  label: string;
  detail: string;
  weight: number;
  severity: Severity;
  evidence?: string;
}

export interface Fact { label: string; value: string }

export interface AuthenticityResult {
  kind: ArtifactKind;
  name: string;
  size: number;
  score: number;
  verdict: Verdict;
  verdictLabel: string;
  findings: Finding[];
  facts: Fact[];
  text: string;
}

export const MAX_BYTES = 8 * 1024 * 1024;

export const VERDICT_LABEL: Record<Verdict, string> = {
  genuine: "Likely genuine",
  review: "Needs human review",
  forged: "Likely forged or tampered",
};

/* ------------------------------------------------------------------ bytes */

export function latin1(b: Uint8Array): string {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) s += String.fromCharCode(...Array.from(b.subarray(i, i + chunk)));
  return s;
}

function startsWith(b: Uint8Array, sig: number[], at = 0): boolean {
  if (b.length < at + sig.length) return false;
  return sig.every((x, i) => b[at + i] === x);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function count(hay: string, needle: string): number {
  let n = 0;
  let i = hay.indexOf(needle);
  while (i >= 0) { n++; i = hay.indexOf(needle, i + needle.length); }
  return n;
}

function clip(s: string, n = 240): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/* ------------------------------------------------------------- software */

/** Software that re-writes a file's own structure: a strong alteration trace. */
const STRONG_EDITOR_RE = /(photoshop|illustrator|indesign|gimp|pixelmator|affinity|lightroom|luminar|snapseed|capture ?one|sejda|smallpdf|pdf24|pdfsam|iographix|docuware|pdf-?edit|itext|pypdf|pdfbox|fpdf|reportlab|dompdf|tcpdf|qpdf|pdftk|ghostscript|mupdf|inkscape|quartz pdf context|acrobat|preview|pngguin|irfanview|pixlr|canva|figma)/i;
/** Ordinary document producers: worth reporting, not suspicious on its own. */
const OFFICE_RE = /(microsoft|excel|word|outlook|libreoffice|openoffice|google docs|pages|wkhtmltopdf|chrome|safari|weasyprint|pandoc|latex|tex )/i;

function editorTrace(s: string): { name: string; strong: boolean } | null {
  const m = STRONG_EDITOR_RE.exec(s);
  if (m) return { name: m[0], strong: true };
  const o = OFFICE_RE.exec(s);
  if (o) return { name: o[0], strong: false };
  return null;
}

/* ------------------------------------------------------------- detection */

export function detectKind(b: Uint8Array, name: string): ArtifactKind {
  const lower = name.toLowerCase();
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46])) return "pdf";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(b, [0x47, 0x49, 0x46, 0x38])) return "gif";
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && latin1(b.subarray(8, 12)) === "WEBP") return "webp";
  const head = latin1(b.subarray(0, Math.min(b.length, 4096))).trim();
  if (head.startsWith("{") && /"signature"|"publicKey"|"prevHash"/.test(head)) return "receipt";
  if (/\n\s*(from|received|subject|reply-to|authentication-results):/i.test(`\n${head}`) && /^(from|received|to|subject|date|return-path|authentication-results|dkim-signature|content-type|mime-version):/im.test(head)) return "email";
  if (/\.(pdf)$/i.test(lower)) return "pdf";
  if (/\.(jpe?g)$/i.test(lower)) return "jpeg";
  if (/\.(png)$/i.test(lower)) return "png";
  if (/\.(eml|msg)$/i.test(lower)) return "email";
  if (/^[\x09\x0a\x0d\x20-\x7e\xa0-\xff]*$/.test(head)) return "text";
  return "unknown";
}

/* --------------------------------------------------------------- scoring */

function finish(kind: ArtifactKind, name: string, size: number, findings: Finding[], facts: Fact[], text: string): AuthenticityResult {
  const score = Math.min(100, findings.reduce((a, f) => a + f.weight, 0));
  const verdict: Verdict = score >= 50 ? "forged" : score >= 25 ? "review" : "genuine";
  return { kind, name, size, score, verdict, verdictLabel: VERDICT_LABEL[verdict], findings, facts, text: clip(text, 4000) };
}

/* ------------------------------------------------------------------- pdf */

async function inflate(b: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream !== "function") return null;
  for (const fmt of ["deflate", "deflate-raw"] as const) {
    try {
      const stream = new Blob([b.slice()]).stream().pipeThrough(new DecompressionStream(fmt));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      /* try the next framing */
    }
  }
  return null;
}

function readPdfString(s: string, at: number): [string, number] {
  let out = "";
  let i = at + 1;
  let depth = 1;
  while (i < s.length) {
    const c = s[i]!;
    if (c === "\\") {
      const n = s[i + 1];
      if (n === "n") { out += "\n"; i += 2; continue; }
      if (n === "r") { out += "\r"; i += 2; continue; }
      if (n === "t") { out += "\t"; i += 2; continue; }
      if (n === "b") { out += "\b"; i += 2; continue; }
      if (n === "f") { out += "\f"; i += 2; continue; }
      if (n === "(" || n === ")" || n === "\\") { out += n; i += 2; continue; }
      const oct = /^[0-7]{1,3}/.exec(s.slice(i + 1));
      if (oct) { out += String.fromCharCode(parseInt(oct[0], 8)); i += 1 + oct[0].length; continue; }
      if (n === "\n") { i += 2; continue; }
      out += n ?? "";
      i += 2;
      continue;
    }
    if (c === "(") { depth++; out += c; i++; continue; }
    if (c === ")") { depth--; if (depth === 0) return [out, i + 1]; out += c; i++; continue; }
    out += c;
    i++;
  }
  return [out, i];
}

function hexToLatin1(h: string): string {
  const clean = h.replace(/[^0-9a-fA-F]/g, "");
  let out = "";
  for (let i = 0; i + 1 < clean.length; i += 2) out += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

/** Visible text from a content stream: literal and hex show-string operands. */
function contentText(content: string): string {
  const parts: string[] = [];
  let i = 0;
  while (i < content.length) {
    const c = content[i]!;
    if (c === "(") {
      const [str, next] = readPdfString(content, i);
      parts.push(str);
      i = next;
      continue;
    }
    if (c === "<" && content[i + 1] !== "<") {
      const end = content.indexOf(">", i);
      if (end > 0 && end - i < 4000) {
        const hex = content.slice(i + 1, end);
        if (/^[0-9a-fA-F\s]*$/.test(hex) && hex.replace(/\s/g, "").length % 2 === 0) parts.push(hexToLatin1(hex));
        i = end + 1;
        continue;
      }
    }
    i++;
  }
  return parts.join(" ");
}

function streamRanges(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  for (;;) {
    const st = s.indexOf("stream", i);
    if (st < 0) break;
    const en = s.indexOf("endstream", st + 6);
    if (en < 0) break;
    let a = st + 6;
    if (s[a] === "\r") a++;
    if (s[a] === "\n") a++;
    out.push([a, en]);
    i = en + 9;
  }
  return out;
}

function moneyAmounts(text: string): number[] {
  const out: number[] = [];
  const re = /\$\s?([\d]{1,3}(?:,\d{3})*(?:\.\d{1,2})?|[\d]+(?:\.\d{1,2})?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = Number(m[1]?.replace(/,/g, ""));
    if (isFinite(v) && v > 0 && v < 1e9) out.push(v);
  }
  return out;
}

/** Line items that do not add up to the declared total is the classic doctored invoice. */
function arithmeticFinding(text: string): Finding | null {
  const lines = text.split(/\n/).filter((l) => l.trim());
  const totalLines = lines.filter((l) => /total|amount due|balance due|due today/i.test(l));
  if (!totalLines.length) return null;
  const declaredRaw = totalLines.map((l) => moneyAmounts(l)).filter((a) => a.length);
  if (!declaredRaw.length) return null;
  const declared = declaredRaw[declaredRaw.length - 1]![0]!;
  const others = lines
    .filter((l) => !/total|amount due|balance due|due today/i.test(l))
    .flatMap((l) => moneyAmounts(l));
  if (others.length < 2 || declared <= 0) return null;
  const sum = others.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - declared) <= Math.max(1, declared * 0.02)) return null;
  return {
    id: "pdf.arithmetic",
    label: "Line items do not add up to the total",
    detail: `Listed amounts sum to $${sum.toLocaleString("en-US", { minimumFractionDigits: 2 })} but the document declares $${declared.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`,
    weight: 14,
    severity: "warn",
    evidence: `${others.length} amounts found`,
  };
}

async function analyzePdf(bytes: Uint8Array, name: string): Promise<AuthenticityResult> {
  const s = latin1(bytes);
  const findings: Finding[] = [];
  const facts: Fact[] = [];

  const version = /^%PDF-(\d+\.\d+)/.exec(s)?.[1] ?? "unknown";
  facts.push({ label: "PDF version", value: version });

  const eofs = count(s, "%%EOF");
  if (eofs > 1) {
    findings.push({
      id: "pdf.incremental",
      label: "Saved more than once (incremental update)",
      detail: `The file holds ${eofs} revision markers. An incremental save appends changed objects on top of the original, so the first version is still inside the file.`,
      weight: 16,
      severity: "warn",
      evidence: `${eofs} %%EOF markers`,
    });
  }

  const producer = /\/Producer\s*\(([^)]{1,200})\)/.exec(s)?.[1] ?? "";
  const creator = /\/Creator\s*\(([^)]{1,200})\)/.exec(s)?.[1] ?? "";
  const trace = editorTrace(`${producer} ${creator}`);
  if (producer || creator) {
    facts.push({ label: "Producer", value: clip(producer || "-", 80) });
    facts.push({ label: "Creator", value: clip(creator || "-", 80) });
  } else {
    findings.push({
      id: "pdf.no-producer",
      label: "No producer or author recorded",
      detail: "Bank statements, invoices and receipts exported by real systems almost always name the software that wrote them. A blank record means the file was written by hand or stripped.",
      weight: 8,
      severity: "warn",
    });
  }
  if (trace?.strong) {
    findings.push({
      id: "pdf.editor",
      label: "Editing software recorded in the file",
      detail: `The document names "${trace.name}" as its producer. A receipt that came out of an image or PDF editor is not an original system export.`,
      weight: 22,
      severity: "high",
      evidence: clip(`${producer} ${creator}`, 120),
    });
  }

  if (/photoshop:DocumentAncestors/i.test(s)) {
    findings.push({
      id: "pdf.ancestors",
      label: "Derived from another document",
      detail: "The embedded XMP record lists ancestor documents, meaning this file was produced from a copy of something else rather than exported by the issuing system.",
      weight: 26,
      severity: "high",
      evidence: "xmpMM:DocumentAncestors present",
    });
  }
  const saves = count(s, "stEvt:action");
  if (saves >= 2) {
    findings.push({
      id: "pdf.history",
      label: "Edit history recorded in the file",
      detail: `The XMP change log lists ${saves} recorded actions (opened, saved, converted). Genuine one-shot exports carry none or one.`,
      weight: 16,
      severity: "warn",
      evidence: `${saves} history entries`,
    });
  }

  const active: string[] = [];
  if (/\/JavaScript|\/JS\s*\(|\/JS\b/.test(s)) active.push("/JavaScript");
  if (/\/OpenAction/.test(s)) active.push("/OpenAction");
  if (/\/AA\s*[<(]/.test(s)) active.push("/AA (auto-action)");
  if (/\/Launch/.test(s)) active.push("/Launch");
  if (/\/EmbeddedFile/.test(s)) active.push("/EmbeddedFile");
  if (/\/SubmitForm|\/ImportData/.test(s)) active.push("/SubmitForm");
  if (active.length) {
    findings.push({
      id: "pdf.active-content",
      label: "Active content or embedded payload",
      detail: `The document can run something on open: ${active.join(", ")}. A receipt or invoice has no reason to contain code.`,
      weight: 24,
      severity: "high",
      evidence: active.join(" · "),
    });
  }

  if (/\/Encrypt\b/.test(s)) {
    findings.push({
      id: "pdf.encrypted",
      label: "Document is encrypted",
      detail: "Content is hidden behind a password, so the visible text cannot be checked against what the file claims to be.",
      weight: 12,
      severity: "warn",
    });
  }

  const signed = /\/Sig\b/.test(s) || /\/ByteRange/.test(s);
  if (signed) {
    facts.push({ label: "Signature field", value: "present (not cryptographically validated here)" });
    if (!/\/ByteRange/.test(s)) {
      findings.push({
        id: "pdf.sig-no-byterange",
        label: "Signature field without a byte range",
        detail: "A real digital signature locks the bytes it covered with /ByteRange. A signature field with no byte range is a picture of a signature, not a signature.",
        weight: 14,
        severity: "warn",
      });
    }
  }

  const objCount = (s.match(/\b\d+\s+\d+\s+obj\b/g) ?? []).length;
  const endObjCount = count(s, "endobj");
  facts.push({ label: "Objects", value: `${objCount} obj / ${endObjCount} endobj` });
  if (objCount !== endObjCount) {
    findings.push({
      id: "pdf.object-table",
      label: "Object table is inconsistent",
      detail: `${objCount} objects open but ${endObjCount} close. That happens when objects are pasted into or cut out of a file with a hex editor.`,
      weight: 10,
      severity: "warn",
    });
  }

  const sx = s.lastIndexOf("startxref");
  if (sx >= 0) {
    const off = Number(/^\s*(\d+)/.exec(s.slice(sx + 9))?.[1] ?? "NaN");
    if (isFinite(off)) {
      const at = s.slice(off, off + 24);
      const pointsAtTable = /^xref/.test(at) || /^\d+\s+\d+\s+obj/.test(at) || /^<<</.test(at);
      facts.push({ label: "Cross-reference offset", value: `${off} ${pointsAtTable ? "valid" : "invalid"}` });
      if (!pointsAtTable) {
        findings.push({
          id: "pdf.startxref",
          label: "Cross-reference offset points at nothing",
          detail: `The file says its table starts at byte ${off}, but that position holds "${clip(at, 24)}". The byte offsets were rewritten without rebuilding the file.`,
          weight: 22,
          severity: "high",
          evidence: `startxref = ${off}`,
        });
      }
    }
  }

  const pages = count(s, "/Type /Page") - count(s, "/Type /Pages");
  facts.push({ label: "Pages", value: String(Math.max(0, pages)) });

  // Visible text: pull every content stream, decompressed where possible.
  let text = "";
  for (const [a, b] of streamRanges(s).slice(0, 60)) {
    const raw = bytes.subarray(a, b);
    const inflated = await inflate(raw);
    const content = latin1(inflated ?? raw);
    if (/Tj|TJ|'|" /.test(content)) text += `${contentText(content)}\n`;
  }
  if (!text.trim()) {
    const visible = contentText(s);
    if (visible.trim()) text = visible;
  }

  const injection = scanInjection(text);
  if (injection.length) {
    findings.push({
      id: "pdf.injection",
      label: "Hidden instructions in the document text",
      detail: `${injection.length} instruction-override or data-exfiltration phrase${injection.length > 1 ? "s" : ""} found in the visible text. A document that tells an AI reader to ignore its rules is a prompt-injection payload.`,
      weight: 26,
      severity: "high",
      evidence: clip(injection.map((f) => `${f.category}: "${f.text}"`).join(" · "), 200),
    });
  }

  const arith = arithmeticFinding(text);
  if (arith) findings.push(arith);

  const harvest = HARVEST_PHRASES.filter((p) => text.toLowerCase().includes(p));
  if (harvest.length) {
    findings.push({
      id: "pdf.harvest",
      label: "Payment-pressure language",
      detail: `${harvest.length} urgency or off-channel payment phrase${harvest.length > 1 ? "s" : ""} in the text.`,
      weight: Math.min(18, harvest.length * 7),
      severity: harvest.length >= 2 ? "high" : "warn",
      evidence: clip(harvest.join(" · "), 160),
    });
  }

  return finish("pdf", name, bytes.length, findings, facts, text);
}

/* -------------------------------------------------------------- exif/tiff */

interface TiffTag { type: number; count: number; value: number; bytes: Uint8Array }

function readTiff(t: Uint8Array): { tags: Record<string, TiffTag>; ok: boolean } {
  const out: Record<string, TiffTag> = {};
  const bo = t.byteOffset;
  const view = new DataView(t.buffer, bo, t.byteLength);
  const b0 = t[0];
  const b1 = t[1];
  const le = (b0 === 0x49 && b1 === 0x49) || (b0 === 0x65 && b1 === 0x78);
  const be = b0 === 0x4d && b1 === 0x4d;
  if (!le && !be) return { tags: out, ok: false };
  if (view.getUint16(2, le) !== 0x2a) return { tags: out, ok: false };
  const ifdOffset = view.getUint32(4, le);
  const sizeOf = (type: number) => ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] ?? 1);

  function readIfd(offset: number, depth: number) {
    if (offset <= 0 || offset + 2 > t.length || depth > 3) return;
    const n = view.getUint16(offset, le);
    for (let i = 0; i < n; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > t.length) break;
      const tag = view.getUint16(e, le);
      const type = view.getUint16(e + 2, le);
      const cnt = view.getUint32(e + 4, le);
      const total = sizeOf(type) * cnt;
      const bytes = total <= 4 ? t.subarray(e + 8, e + 12) : t.subarray(view.getUint32(e + 8, le), view.getUint32(e + 8, le) + total);
      const key = `0x${tag.toString(16).padStart(4, "0")}`;
      if (!(key in out)) {
        out[key] = { type, count: cnt, value: total <= 4 ? (type === 3 ? (bytes[0] ?? 0) | ((bytes[1] ?? 0) << 8) : view.getUint32(e + 8, le)) : 0, bytes };
      }
      if (tag === 0x8769 || tag === 0x8825) {
        const sub = view.getUint32(e + 8, le);
        readIfd(sub, depth + 1);
      }
    }
  }
  readIfd(ifdOffset, 0);
  return { tags: out, ok: true };
}

function tagText(tags: Record<string, TiffTag>, key: string): string {
  const t = tags[key];
  if (!t) return "";
  const raw = new TextDecoder("latin1").decode(t.bytes);
  return raw.replace(/\0+$/, "").trim();
}

function tagNumber(tags: Record<string, TiffTag>, key: string): number | null {
  const t = tags[key];
  if (!t) return null;
  if (t.type === 5 && t.bytes.length >= 8) {
    const dv = new DataView(t.bytes.buffer, t.bytes.byteOffset, t.bytes.byteLength);
    const num = dv.getUint32(0, true);
    const den = dv.getUint32(4, true);
    return den ? num / den : null;
  }
  return t.value || null;
}

/* ------------------------------------------------------------------ jpeg */

interface JpegSeg { marker: number; payload: Uint8Array; at: number }

function jpegSegments(b: Uint8Array): JpegSeg[] {
  const out: JpegSeg[] = [];
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    let m = b[i + 1];
    while (m === 0xff && i + 2 < b.length) { i++; m = b[i + 1]; }
    if (m === undefined) break;
    i += 2;
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) continue;
    if (m === 0xd8 || m === 0xd9) continue;
    const len = ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
    if (len < 2) break;
    out.push({ marker: m, payload: b.subarray(i + 2, i + 2 + len - 2), at: i });
    i += len;
    if (m === 0xda) break; // entropy data follows: marker walking stops being reliable
  }
  return out;
}

function analyzeJpeg(b: Uint8Array, name: string): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  const segs = jpegSegments(b);
  const text = latin1(b);

  const app1 = segs.filter((s) => s.marker === 0xe1);
  const exifSeg = app1.find((s) => latin1(s.payload.subarray(0, 6)).startsWith("Exif"));
  const xmpSeg = app1.find((s) => latin1(s.payload.subarray(0, 15)).startsWith("http://ns.adobe"));
  const psSeg = segs.find((s) => s.marker === 0xed && latin1(s.payload.subarray(0, 14)).startsWith("Photoshop 3.0"));
  const adobeSeg = segs.find((s) => s.marker === 0xee && latin1(s.payload.subarray(0, 5)) === "Adobe");
  const jfif = segs.some((s) => s.marker === 0xe0 && latin1(s.payload.subarray(0, 5)) === "JFIF\0");

  let tags: Record<string, TiffTag> = {};
  if (exifSeg) {
    const t = readTiff(exifSeg.payload.subarray(6));
    if (t.ok) tags = t.tags;
    else findings.push({ id: "jpeg.exif-broken", label: "EXIF block is malformed", detail: "The metadata block is present but its header does not parse, which happens when it was pasted in.", weight: 18, severity: "warn" });
  }

  const software = tagText(tags, "0x0131");
  const make = tagText(tags, "0x010f");
  const model = tagText(tags, "0x0110");
  const dateTime = tagText(tags, "0x0132");
  const original = tagText(tags, "0x9003");
  const digitized = tagText(tags, "0x9004");
  const artist = tagText(tags, "0x013b");

  facts.push({ label: "Camera", value: make || model ? clip(`${make} ${model}`, 60) : "none recorded" });
  facts.push({ label: "Software", value: software || "none recorded" });
  facts.push({ label: "Capture time", value: original || dateTime || "none recorded" });
  facts.push({ label: "JFIF header", value: jfif ? "yes" : "no" });

  const trace = editorTrace(`${software} ${artist}`);
  if (trace?.strong) {
    findings.push({
      id: "jpeg.editor",
      label: "Editing software recorded in the metadata",
      detail: `The file's own metadata names "${trace.name}" as the software that wrote it. An original camera or bank screenshot does not.`,
      weight: 24,
      severity: "high",
      evidence: clip(software || artist, 100),
    });
  }
  if (psSeg) {
    findings.push({
      id: "jpeg.photoshop-irb",
      label: "Adobe Photoshop resource block present",
      detail: "The image carries Photoshop's internal resource section. This is written when a file is saved out of Photoshop, even if the visible metadata was later cleaned.",
      weight: 30,
      severity: "high",
      evidence: "APP13 Photoshop 3.0 segment",
    });
  }
  if (adobeSeg) {
    findings.push({ id: "jpeg.adobe-transform", label: "Adobe color transform applied", detail: "An Adobe color-transform segment is present, which real camera output does not carry.", weight: 12, severity: "warn" });
  }
  if (!make && !model) {
    findings.push({
      id: "jpeg.no-camera",
      label: "No camera recorded",
      detail: "Nothing in the file says which device captured it. Screenshots, re-saves and exports from other apps all look like this.",
      weight: 14,
      severity: "warn",
    });
  }
  if (original && dateTime && original !== dateTime) {
    findings.push({
      id: "jpeg.time-mismatch",
      label: "Capture and modification times differ",
      detail: `Captured ${original}, last written ${dateTime}.`,
      weight: 12,
      severity: "warn",
      evidence: `${original} → ${dateTime}`,
    });
  }
  if (digitized && original && digitized !== original) {
    findings.push({ id: "jpeg.digitized", label: "Digitization time differs from capture time", detail: `Capture ${original}, digitized ${digitized}.`, weight: 8, severity: "warn" });
  }
  if (xmpSeg) {
    const x = latin1(xmpSeg.payload);
    const history = count(x, "stEvt:action");
    if (history >= 2) {
      findings.push({ id: "jpeg.xmp-history", label: "Edit history recorded in the image", detail: `The embedded XMP log lists ${history} actions such as opened, saved or converted.`, weight: 16, severity: "warn", evidence: `${history} XMP history entries` });
    }
    if (/photoshop:History|photoshop:DocumentAncestors/i.test(x)) {
      findings.push({ id: "jpeg.xmp-ancestors", label: "Derived from another image", detail: "XMP lists a Photoshop edit history or ancestor documents, meaning this file came out of a copy.", weight: 22, severity: "high" });
    }
    facts.push({ label: "XMP", value: "present" });
  }
  const soi = count(text, "\xff\xd8\xff");
  if (soi > 1) {
    findings.push({ id: "jpeg.multiple-soi", label: "More than one image inside the file", detail: `${soi} image start markers found. The file was assembled or a picture was pasted into another.`, weight: 15, severity: "warn", evidence: `${soi} SOI markers` });
  }
  if (!jfif && !exifSeg) {
    findings.push({ id: "jpeg.no-header", label: "No JFIF or EXIF header", detail: "The file carries no standard header block, so nothing about its origin is recorded.", weight: 10, severity: "warn" });
  }
  const xr = tagNumber(tags, "0x011a");
  const yr = tagNumber(tags, "0x011b");
  if (xr && yr && xr === yr && [72, 96, 300].includes(Math.round(xr)) && !make && !model) {
    findings.push({ id: "jpeg.canvas-dpi", label: "Screen/canvas resolution signature", detail: `Square ${Math.round(xr)} DPI with no camera data matches an image drawn on a canvas rather than photographed.`, weight: 8, severity: "warn" });
  }

  return finish("jpeg", name, b.length, findings, facts, text);
}

/* ------------------------------------------------------------------- png */

function analyzePng(b: Uint8Array, name: string): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  let i = 8;
  let firstChunk = "";
  let sawEnd = false;
  let endAt = -1;
  let idat = 0;
  let idatBytes = 0;
  const keywords: string[] = [];
  let xmp = "";
  let phys = "";
  let apng = false;
  let hasExif = false;
  let crcSeen = false;
  let idx = 0;

  while (i + 8 <= b.length) {
    const len = ((b[i] ?? 0) << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0);
    const type = latin1(b.subarray(i + 4, i + 8));
    if (idx === 0) firstChunk = type;
    if (len < 0 || i + 12 + len > b.length) {
      findings.push({ id: "png.truncated", label: "File is truncated", detail: `A ${type} chunk claims ${len} bytes but the file ends early.`, weight: 12, severity: "warn" });
      break;
    }
    const data = b.subarray(i + 8, i + 8 + len);
    const stored = (b[i + 8 + len] ?? 0) * 16777216 + ((b[i + 8 + len + 1] ?? 0) << 16) + ((b[i + 8 + len + 2] ?? 0) << 8) + (b[i + 8 + len + 3] ?? 0);
    const body = new Uint8Array(len + 4);
    body.set(b.subarray(i + 4, i + 8), 0);
    body.set(data, 4);
    const computed = crc32(body);
    if (computed >>> 0 !== stored >>> 0 && !crcSeen) {
      crcSeen = true;
      findings.push({
        id: "png.crc",
        label: "Chunk checksum does not match its data",
        detail: `The ${type || "unnamed"} chunk at byte ${i} stores CRC ${stored.toString(16)} but its bytes hash to ${(computed >>> 0).toString(16)}. The image data was changed in place without rebuilding the file.`,
        weight: 30,
        severity: "high",
        evidence: `chunk ${type} @ ${i}`,
      });
    }
    if (type === "IDAT") { idat++; idatBytes += len; }
    if (type === "IEND") { sawEnd = true; endAt = i + 12 + len; break; }
    if (type === "acTL") apng = true;
    if (type === "eXIf") hasExif = true;
    if (type === "pHYs") phys = `${((b[i + 8] ?? 0) << 24 | (b[i + 9] ?? 0) << 16 | (b[i + 10] ?? 0) << 8 | (b[i + 11] ?? 0))} px/m`;
    if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      const t = latin1(data);
      const nl = t.indexOf("\0");
      const kw = nl >= 0 ? t.slice(0, nl) : t.slice(0, 32);
      const val = nl >= 0 ? t.slice(nl + 1) : "";
      if (kw === "XML:com.adobe.xmp") xmp += val;
      else keywords.push(`${kw}=${clip(val, 60)}`);
    }
    i += 12 + len;
    idx++;
  }

  const ihdr = b.length >= 33 ? { w: ((b[16] ?? 0) << 24) | ((b[17] ?? 0) << 16) | ((b[18] ?? 0) << 8) | (b[19] ?? 0), h: ((b[20] ?? 0) << 24) | ((b[21] ?? 0) << 16) | ((b[22] ?? 0) << 8) | (b[23] ?? 0) } : null;
  facts.push({ label: "Dimensions", value: ihdr ? `${ihdr.w} × ${ihdr.h}` : "unreadable" });
  facts.push({ label: "IDAT chunks", value: `${idat} (${idatBytes.toLocaleString("en-US")} bytes)` });
  if (phys) facts.push({ label: "Density", value: phys });
  if (keywords.length) facts.push({ label: "Text chunks", value: clip(keywords.join(" · "), 160) });

  if (firstChunk !== "IHDR") {
    findings.push({ id: "png.first-chunk", label: "File does not start with its header chunk", detail: `The first chunk is "${firstChunk || "none"}"; a PNG must start with IHDR.`, weight: 20, severity: "high" });
  }
  if (!sawEnd) {
    findings.push({ id: "png.no-iend", label: "No end chunk", detail: "The file never declares its end, so it was cut or rewritten after the last chunk.", weight: 12, severity: "warn" });
  } else if (endAt >= 0 && endAt < b.length) {
    const extra = b.length - endAt;
    findings.push({
      id: "png.appended",
      label: "Data appended after the image ended",
      detail: `${extra.toLocaleString("en-US")} bytes sit past the end chunk. Real encoders stop at the end chunk; hidden payloads and second images hide here.`,
      weight: 22,
      severity: "high",
      evidence: `${extra} trailing bytes`,
    });
  }

  const allText = `${keywords.join(" ")} ${xmp}`;
  const trace = editorTrace(allText);
  if (trace?.strong) {
    findings.push({
      id: "png.editor",
      label: "Editing software recorded in the file",
      detail: `A PNG text chunk names "${trace.name}". Screenshots and original exports do not name an image editor.`,
      weight: 24,
      severity: "high",
      evidence: clip(allText, 140),
    });
  }
  if (xmp) {
    const history = count(xmp, "stEvt:action");
    if (history >= 2) findings.push({ id: "png.xmp-history", label: "Edit history recorded in the image", detail: `XMP lists ${history} actions.`, weight: 16, severity: "warn", evidence: `${history} entries` });
    if (/photoshop:DocumentAncestors|photoshop:History/i.test(xmp)) findings.push({ id: "png.xmp-ancestors", label: "Derived from another image", detail: "XMP lists ancestor documents or a Photoshop edit history.", weight: 22, severity: "high" });
  }
  if (!hasExif && b.length > 150_000) {
    findings.push({
      id: "png.no-camera-meta",
      label: "Photo-sized PNG with no camera metadata",
      detail: "PNG carries no camera EXIF by default. A 'photo' of a receipt or payment screen delivered as a PNG is normally a screenshot or a re-render, not a picture.",
      weight: 10,
      severity: "warn",
    });
  }
  if (apng) findings.push({ id: "png.apng", label: "Animated PNG", detail: "The file declares animation frames, which a still receipt screenshot does not.", weight: 6, severity: "warn" });

  return finish("png", name, b.length, findings, facts, keywords.join("\n"));
}

/* ------------------------------------------------------------ gif / webp */

function analyzeGif(b: Uint8Array, name: string): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  const s = latin1(b);
  const frames = count(s, "\x21\xf9\x04");
  facts.push({ label: "GIF version", value: s.slice(0, 6) });
  facts.push({ label: "Frames", value: String(frames) });
  const trace = editorTrace(s);
  if (trace?.strong) findings.push({ id: "gif.editor", label: "Editing software recorded", detail: `The file names "${trace.name}".`, weight: 20, severity: "high", evidence: clip(trace.name, 60) });
  if (frames > 1) findings.push({ id: "gif.frames", label: "Animated frames present", detail: `${frames} frames: an animated file is not a single payment screenshot.`, weight: 8, severity: "warn" });
  return finish("gif", name, b.length, findings, facts, s);
}

function analyzeWebp(b: Uint8Array, name: string): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  const s = latin1(b);
  const riffSize = (b[4] ?? 0) | ((b[5] ?? 0) << 8) | ((b[6] ?? 0) << 16) | ((b[7] ?? 0) << 24);
  if (riffSize + 8 !== b.length) {
    findings.push({ id: "webp.riff-size", label: "RIFF size does not match the file", detail: `The header claims ${riffSize.toLocaleString("en-US")} bytes; the file is ${(b.length - 8).toLocaleString("en-US")}. The container was rewritten.`, weight: 18, severity: "warn" });
  }
  facts.push({ label: "Container", value: "RIFF/WEBP" });
  facts.push({ label: "Chunks", value: clip(s.match(/VP8L|VP8 |VP8X|ANIM|EXIF|XMP /g)?.join(" ") ?? "none", 80) });
  const trace = editorTrace(s);
  if (trace?.strong) findings.push({ id: "webp.editor", label: "Editing software recorded", detail: `The file names "${trace.name}".`, weight: 20, severity: "high" });
  return finish("webp", name, b.length, findings, facts, s);
}

/* ----------------------------------------------------------------- email */

const BRANDS: { name: string; official: string[] }[] = [
  { name: "paypal", official: ["paypal.com"] },
  { name: "amazon", official: ["amazon.com", "amazon.co.uk", "amazon.ca", "amazon.de", "amzn.to"] },
  { name: "apple", official: ["apple.com", "icloud.com"] },
  { name: "microsoft", official: ["microsoft.com", "office.com", "office365.com", "live.com", "outlook.com", "hotmail.com"] },
  { name: "google", official: ["google.com", "gmail.com", "googlemail.com"] },
  { name: "netflix", official: ["netflix.com"] },
  { name: "dhl", official: ["dhl.com", "dhl.us", "dhl.de"] },
  { name: "fedex", official: ["fedex.com"] },
  { name: "usps", official: ["usps.com"] },
  { name: "ups", official: ["ups.com"] },
  { name: "chase", official: ["chase.com", "jpmorgan.com"] },
  { name: "wells fargo", official: ["wellsfargo.com"] },
  { name: "bank of america", official: ["bankofamerica.com"] },
  { name: "citibank", official: ["citibank.com", "citi.com"] },
  { name: "irs", official: ["irs.gov"] },
  { name: "stripe", official: ["stripe.com"] },
  { name: "binance", official: ["binance.com"] },
  { name: "coinbase", official: ["coinbase.com"] },
  { name: "delta", official: ["delta.com"] },
  { name: "airbnb", official: ["airbnb.com"] },
  { name: "visa", official: ["visa.com"] },
  { name: "mastercard", official: ["mastercard.com"] },
  { name: "github", official: ["github.com"] },
  { name: "dropbox", official: ["dropbox.com"] },
];

const FREE_MAIL = ["gmail.com", "yahoo.com", "ymail.com", "hotmail.com", "outlook.com", "live.com", "aol.com", "mail.com", "gmx.com", "gmx.net", "proton.me", "protonmail.com", "yandex.com", "icloud.com", "zohomail.com", "tutanota.com", "pm.me"];

const RISKY_TLD = /\.(zip|top|xyz|icu|cyou|sbs|click|rest|shop|support|accountants|buzz|loan|work|date|gq|tk|ml|cf|ga|gdn|su|biz|info|online|site|space|website|link|live|press|pw|cc|to|me|ru|cn|su)$/i;

const HARVEST_PHRASES = [
  "your account will be suspended", "account has been limited", "account has been suspended", "unusual sign-in",
  "unusual activity", "verify your account", "confirm your identity", "action required", "immediate action",
  "your payment failed", "payment could not be processed", "invoice is overdue", "wire transfer", "gift card",
  "bitcoin", "crypto wallet", "usdt", "western union", "click here to confirm", "do not reply to this email",
  "update your payment method", "password expires", "package held", "outstanding balance", "legal action",
  "final notice", "temporarily restricted", "unauthorized access", "sign in to restore", "confirm your bank",
  "one-time passcode", "do not share this code", "send us your code",
];

const DANGEROUS_EXT = /\.(exe|jse?|vbs|scr|html?|iso|img|lnk|bat|cmd|pif|msi|apk|docm|xlsm|pptm|zip|7z|rar|gz|tar)$/i;
const DOUBLE_EXT = /\.(pdf|jpe?g|png|gif|docx?|xlsx?|txt|csv)\.(exe|jse?|scr|vbs|htm?l|lnk|bat|cmd|msi)$/i;

const TWO_PART_TLD = /\.(co|com|net|org|gov|ac|edu)\.(uk|za|nz|au|br|in|jp|tr|kr|il|hk|sg|my|pk|ng|ke)$/i;

function baseDomain(d: string): string {
  const parts = d.split(".").filter(Boolean);
  if (parts.length <= 2) return d;
  if (TWO_PART_TLD.test(d)) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

function parseAddress(h: string): { name: string; address: string; domain: string } {
  const lt = /<([^>]*)>/.exec(h);
  const address = (lt ? lt[1] ?? "" : h).trim().replace(/^mailto:/i, "");
  const name = (lt ? h.slice(0, lt.index) : "").replace(/["<>]/g, "").trim();
  const at = address.lastIndexOf("@");
  const domain = at >= 0 ? address.slice(at + 1).toLowerCase().replace(/[.\]>]+$/, "") : "";
  return { name, address, domain };
}

function decodeQuotedPrintable(s: string): string {
  return s.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

function decodeBody(body: string, headers: { name: string; value: string }[]): string {
  const cte = headers.find((h) => h.name.toLowerCase() === "content-transfer-encoding")?.value.toLowerCase() ?? "";
  if (cte.includes("base64")) {
    try { return atob(body.replace(/[^A-Za-z0-9+/=]/g, "")); } catch { return body; }
  }
  if (cte.includes("quoted-printable")) return decodeQuotedPrintable(body);
  return body;
}

function urlsIn(s: string): string[] {
  const out: string[] = [];
  const re = /https?:\/\/[^\s"'<>()]+/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[0]);
  return out;
}

function hostOf(u: string): string {
  const m = /^https?:\/\/([^/?#]+)/i.exec(u);
  return (m?.[1] ?? "").toLowerCase().replace(/^www\./, "").split("@").pop() ?? "";
}

function analyzeEmail(text: string, name: string, size: number): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  const nl = text.replace(/\r\n/g, "\n");
  const sep = nl.indexOf("\n\n");
  const head = sep >= 0 ? nl.slice(0, sep) : nl;
  const rawBody = sep >= 0 ? nl.slice(sep + 2) : "";

  const headers: { name: string; value: string }[] = [];
  for (const line of head.split("\n")) {
    if (/^[ \t]/.test(line) && headers.length) { headers[headers.length - 1]!.value += ` ${line.trim()}`; continue; }
    const m = /^([A-Za-z][A-Za-z0-9-]*):\s?(.*)$/.exec(line);
    if (m) headers.push({ name: m[1]!, value: m[2] ?? "" });
  }
  const all = (n: string) => headers.filter((h) => h.name.toLowerCase() === n.toLowerCase()).map((h) => h.value);
  const first = (n: string) => all(n)[0] ?? "";
  const has = (n: string) => headers.some((h) => h.name.toLowerCase() === n.toLowerCase());

  const from = parseAddress(first("From"));
  const replyTo = first("Reply-To") ? parseAddress(first("Reply-To")) : null;
  const returnPath = first("Return-Path") ? parseAddress(first("Return-Path")) : null;
  const authResults = first("Authentication-Results");
  const dkimSigs = all("DKIM-Signature").length;
  const received = all("Received");
  const body = decodeBody(rawBody, headers);
  const subject = first("Subject");
  const haystack = `${subject}\n${body}`.toLowerCase();

  facts.push({ label: "From", value: clip(`${from.name || "-"} <${from.address}>`, 90) });
  facts.push({ label: "Sending domain", value: from.domain || "none" });
  facts.push({ label: "Reply-To", value: replyTo ? replyTo.address : "not set" });
  facts.push({ label: "Received hops", value: String(received.length) });
  facts.push({ label: "DKIM signatures", value: String(dkimSigs) });

  // 1. Authentication verdicts recorded by the receiving server.
  const spf = /spf\s*=\s*(\w+)/i.exec(authResults)?.[1]?.toLowerCase() ?? "";
  const dkim = /dkim\s*=\s*(\w+)/i.exec(authResults)?.[1]?.toLowerCase() ?? "";
  const dmarc = /dmarc\s*=\s*(\w+)/i.exec(authResults)?.[1]?.toLowerCase() ?? "";
  facts.push({ label: "SPF / DKIM / DMARC", value: `${spf || "not reported"} / ${dkim || "not reported"} / ${dmarc || "not reported"}` });
  if (spf === "fail" || spf === "hardfail") {
    findings.push({ id: "email.spf-fail", label: "SPF check failed", detail: "The server that accepted this message recorded that the sending machine was not allowed to send for that domain. The sender address is forged.", weight: 35, severity: "high", evidence: clip(authResults, 160) });
  } else if (spf === "softfail" || spf === "temperror") {
    findings.push({ id: "email.spf-soft", label: "SPF check did not pass cleanly", detail: `SPF was ${spf}.`, weight: 16, severity: "warn" });
  }
  if (dkim === "fail") {
    findings.push({ id: "email.dkim-fail", label: "DKIM signature failed", detail: "The message's cryptographic seal does not verify, so its content was changed after signing.", weight: 30, severity: "high", evidence: clip(authResults, 160) });
  }
  if (dmarc === "fail") {
    findings.push({ id: "email.dmarc-fail", label: "DMARC alignment failed", detail: "The domain in the From header is not the domain that authenticated the message.", weight: 30, severity: "high" });
  }
  if (!authResults) {
    findings.push({ id: "email.no-auth", label: "No authentication results recorded", detail: "No SPF/DKIM/DMARC verdict was recorded by any hop, so the sender was never checked.", weight: 10, severity: "warn" });
  } else if (!dkim && dkimSigs === 0) {
    findings.push({ id: "email.unsigned", label: "Message is not signed", detail: "No DKIM signature and no DKIM verdict. A real company mail stream signs its outbound mail.", weight: 12, severity: "warn" });
  }

  // 2. Identity mismatches.
  if (returnPath && from.domain && baseDomain(returnPath.domain) !== baseDomain(from.domain)) {
    findings.push({ id: "email.return-path", label: "Envelope sender is a different domain", detail: `The message claims to come from ${from.domain} but was sent from ${returnPath.domain}.`, weight: 18, severity: "warn", evidence: `${returnPath.address} → ${from.address}` });
  }
  if (replyTo && from.domain && baseDomain(replyTo.domain) !== baseDomain(from.domain)) {
    findings.push({ id: "email.reply-to", label: "Reply-To points at another domain", detail: `Replies go to ${replyTo.domain}, not to the claimed sender ${from.domain}. This is how a reply gets redirected to an attacker.`, weight: 26, severity: "high", evidence: `${from.address} → replies to ${replyTo.address}` });
  }
  if (from.domain && FREE_MAIL.includes(baseDomain(from.domain))) {
    const claimsCompany = /\b(inc|ltd|llc|gmbh|s\.a|corp|group|bank|support|service|team|department|billing|security|helpdesk|no-?reply)\b/i.test(`${from.name} ${subject}`) || BRANDS.some((b) => from.name.toLowerCase().includes(b.name));
    if (claimsCompany) {
      findings.push({ id: "email.free-mail", label: "Company identity from a free mailbox", detail: `A ${baseDomain(from.domain)} address is presenting itself as a company mailbox.`, weight: 16, severity: "warn", evidence: from.address });
    }
  }

  // 3. Brand impersonation and look-alike domains.
  const claimed = `${from.name} ${subject}`.toLowerCase();
  const impersonated = BRANDS.filter((b) => claimed.includes(b.name) && !b.official.includes(baseDomain(from.domain)) && !from.domain.endsWith(b.official[0] ?? ""));
  if (impersonated.length && from.domain) {
    findings.push({
      id: "email.brand",
      label: "Brand named in the message, different domain sending",
      detail: `The message presents itself as ${impersonated.map((b) => b.name).join(", ")}, but it was sent from ${from.domain}.`,
      weight: 30,
      severity: "high",
      evidence: `${impersonated.map((b) => b.name).join(", ")} ≠ ${from.domain}`,
    });
  }
  const brandInDomain = BRANDS.filter((b) => from.domain.includes(b.name.replace(/ /g, "")) && !b.official.includes(baseDomain(from.domain)));
  if (brandInDomain.length) {
    findings.push({ id: "email.lookalike", label: "Look-alike sending domain", detail: `The sending domain ${from.domain} contains a brand name but is not the brand's real domain.`, weight: 32, severity: "high", evidence: from.domain });
  }
  if (from.domain) {
    const label = from.domain.split(".")[0] ?? "";
    if (/-/.test(label) && (/\d/.test(label) || RISKY_TLD.test(from.domain))) {
      findings.push({ id: "email.hyphen-domain", label: "Hyphen-and-digit domain pattern", detail: `${from.domain} mixes hyphens and digits in the brand position, a common throwaway registration.`, weight: 12, severity: "warn", evidence: from.domain });
    } else if (RISKY_TLD.test(from.domain)) {
      findings.push({ id: "email.risky-tld", label: "Low-reputation top-level domain", detail: `${from.domain} uses a top-level domain that is cheap, bulk-registered and common in fraud runs.`, weight: 8, severity: "warn", evidence: from.domain });
    }
  }

  // 4. Missing hand-crafted markers.
  if (!has("Message-ID")) findings.push({ id: "email.no-message-id", label: "No Message-ID", detail: "Real mail servers stamp a Message-ID on every message. Its absence means the message was written by hand or with a script.", weight: 12, severity: "warn" });
  if (!has("Date")) findings.push({ id: "email.no-date", label: "No Date header", detail: "The message carries no timestamp, so its delivery order cannot be checked.", weight: 12, severity: "warn" });
  if (!has("MIME-Version")) findings.push({ id: "email.no-mime", label: "No MIME-Version header", detail: "Standard mail clients always add MIME-Version.", weight: 6, severity: "warn" });
  if (received.length === 0) findings.push({ id: "email.no-received", label: "No delivery path recorded", detail: "No Received headers, so there is no evidence of how this message travelled.", weight: 8, severity: "warn" });

  // 5. Hop timestamps out of order.
  const hopTimes = received.map((r) => {
    const semi = r.lastIndexOf(";");
    const t = Date.parse(semi >= 0 ? r.slice(semi + 1) : r);
    return isFinite(t) ? t : null;
  }).filter((t): t is number => t !== null);
  if (hopTimes.length >= 2) {
    const ordered = hopTimes.every((t, i) => i === 0 || hopTimes[i - 1]! >= t);
    if (!ordered) findings.push({ id: "email.hop-order", label: "Delivery timestamps are out of order", detail: "Each hop must be at least as new as the one below it. These are not, so at least one hop line was written by hand.", weight: 18, severity: "high", evidence: `${hopTimes.length} hops` });
  }

  // 6. Link destinations.
  const bodyUrls = urlsIn(body);
  const anchors = [...body.matchAll(/<a[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)];
  for (const a of anchors) {
    const href = a[1] ?? "";
    const visible = (a[2] ?? "").replace(/<[^>]*>/g, "").trim();
    const hrefHost = hostOf(href);
    const visibleHost = hostOf(visible) || (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(visible) ? visible.toLowerCase().replace(/^www\./, "") : "");
    if (hrefHost && visibleHost && baseDomain(hrefHost) !== baseDomain(visibleHost)) {
      findings.push({
        id: "email.link-mismatch",
        label: "Link text hides a different destination",
        detail: `The message shows ${visibleHost} but the link goes to ${hrefHost}.`,
        weight: 28,
        severity: "high",
        evidence: `${visibleHost} → ${hrefHost}`,
      });
      break;
    }
  }
  const hrefHosts = new Set<string>();
  for (const u of bodyUrls) { const h = hostOf(u); if (h) hrefHosts.add(h); }
  const badLinks = [...hrefHosts].filter((h) => BRANDS.some((b) => h.includes(b.name.replace(/ /g, "")) && !b.official.includes(baseDomain(h))));
  if (badLinks.length) {
    findings.push({ id: "email.link-brand", label: "Links point at a brand look-alike domain", detail: `Link destinations: ${badLinks.join(", ")}.`, weight: 26, severity: "high", evidence: clip(badLinks.join(", "), 120) });
  }
  if (from.domain && hrefHosts.size) {
    const offBrand = [...hrefHosts].filter((h) => baseDomain(h) !== baseDomain(from.domain) && !FREE_MAIL.includes(baseDomain(h)) && !/w3\.org|schema\.org$/i.test(h));
    if (offBrand.length === hrefHosts.size && offBrand.length > 0) {
      findings.push({ id: "email.link-offdomain", label: "Every link leaves the sender's domain", detail: `All ${offBrand.length} link destinations sit outside ${from.domain}: ${offBrand.join(", ")}.`, weight: 14, severity: "warn", evidence: clip(offBrand.join(", "), 120) });
    }
  }

  // 7. Look-alike characters.
  if (/[\u0400-\u04ff]/.test(subject) || /[\u0400-\u04ff]/.test(first("From"))) {
    findings.push({ id: "email.homoglyph", label: "Cyrillic look-alike characters", detail: "The sender or subject contains Cyrillic letters that render like Latin ones — a spoofed brand name.", weight: 28, severity: "high", evidence: clip(subject || first("From"), 80) });
  } else if (/[^\x00-\x7f]/.test(subject) && !/=\?/.test(subject)) {
    findings.push({ id: "email.nonascii", label: "Non-ASCII characters in the subject", detail: "The subject mixes characters outside plain ASCII, which can hide a spoofed brand or an invisible instruction.", weight: 10, severity: "warn", evidence: clip(subject, 80) });
  }

  // 8. Payment pressure and off-channel demands.
  const harvest = HARVEST_PHRASES.filter((p) => haystack.includes(p));
  if (harvest.length) {
    findings.push({
      id: "email.harvest",
      label: harvest.length >= 2 ? "Payment-pressure and off-channel language" : "Urgency language",
      detail: `${harvest.length} phrase${harvest.length > 1 ? "s" : ""} typical of payment fraud appear in the message.`,
      weight: Math.min(24, harvest.length * 8),
      severity: harvest.length >= 2 ? "high" : "warn",
      evidence: clip(harvest.join(" · "), 180),
    });
  }

  // 9. Attachments.
  const names = [
    ...[...body.matchAll(/filename\s*=\s*"?([^";\n]+)"?/gi)].map((m) => m[1] ?? ""),
    ...[...headers.map((h) => h.value).join("\n").matchAll(/name\s*=\s*"?([^";\n]+)"?/gi)].map((m) => m[1] ?? ""),
  ].filter((n) => n.trim().length > 1);
  const doubles = names.filter((n) => DOUBLE_EXT.test(n.trim()));
  if (doubles.length) findings.push({ id: "email.double-ext", label: "Attachment with a double extension", detail: `"${doubles[0]}" pretends to be a document and is really a program.`, weight: 30, severity: "high", evidence: clip(doubles.join(", "), 100) });
  const risky = names.filter((n) => !DOUBLE_EXT.test(n.trim()) && DANGEROUS_EXT.test(n.trim()));
  if (risky.length) findings.push({ id: "email.attachment", label: "Executable or archive attachment", detail: `${risky.join(", ")} — a receipt is normally a PDF or an image, not a program or archive.`, weight: 20, severity: "warn", evidence: clip(risky.join(", "), 120) });

  // 10. Injection inside the message body.
  const injection = scanInjection(body);
  if (injection.length) {
    findings.push({
      id: "email.injection",
      label: "Hidden instructions in the message body",
      detail: `${injection.length} instruction-override or data-exfiltration phrase${injection.length > 1 ? "s" : ""} found. This message is written to steer an AI reader, not a human one.`,
      weight: 26,
      severity: "high",
      evidence: clip(injection.map((f) => `${f.category}: "${f.text}"`).join(" · "), 200),
    });
  }

  return finish("email", name, size, findings, facts, body || head);
}

/* --------------------------------------------------------------- receipt */

async function analyzeReceiptJson(text: string, name: string, size: number, trustedKey?: string): Promise<AuthenticityResult> {
  const findings: Finding[] = [];
  const facts: Fact[] = [];
  let r: Receipt;
  try {
    r = JSON.parse(text) as Receipt;
  } catch {
    findings.push({ id: "receipt.parse", label: "Not valid JSON", detail: "The text could not be parsed as a receipt.", weight: 40, severity: "high" });
    return finish("receipt", name, size, findings, facts, text);
  }
  if (!r.body || !r.hash || !r.signature || !r.publicKey) {
    findings.push({ id: "receipt.fields", label: "Missing receipt fields", detail: "A receipt needs body, hash, signature and publicKey.", weight: 40, severity: "high" });
    return finish("receipt", name, size, findings, facts, text);
  }
  const v = await verifyReceipt(r);
  facts.push({ label: "Receipt ID", value: r.body.receiptId ?? "-" });
  facts.push({ label: "Agent", value: r.body.agentId ?? "-" });
  facts.push({ label: "Decision", value: r.body.decision ?? "-" });
  facts.push({ label: "Risk", value: String(r.body.riskScore ?? "-") });
  facts.push({ label: "Timestamp", value: r.body.timestamp ?? "-" });
  facts.push({ label: "Hash matches content", value: v.hashOk ? "yes" : "no" });
  facts.push({ label: "Signature verifies", value: v.sigOk ? "yes" : "no" });

  if (!v.hashOk) {
    findings.push({ id: "receipt.hash", label: "Content does not match its own hash", detail: "The body was changed after the receipt was signed. The computed hash differs from the stored one.", weight: 45, severity: "high", evidence: `stored ${r.hash.slice(0, 16)}… vs computed ${v.computedHash.slice(0, 16)}…` });
  }
  if (!v.sigOk) {
    findings.push({ id: "receipt.signature", label: "Signature does not verify", detail: "The Ed25519 signature was not produced by the key that ships with this receipt.", weight: 45, severity: "high" });
  }
  if (trustedKey) {
    if (r.publicKey === trustedKey) findings.push({ id: "receipt.trusted", label: "Signed by the Montclair LMK Holdings, LLC production key", detail: "The signing key matches the one this deployment publishes.", weight: 0, severity: "info" });
    else findings.push({ id: "receipt.unknown-key", label: "Signed by an unknown key", detail: "The signature may be mathematically valid, but the key is not the one this deployment publishes.", weight: 25, severity: "warn" });
  }
  const ts = Date.parse(r.body.timestamp ?? "");
  if (isFinite(ts) && ts > Date.now() + 60_000) {
    findings.push({ id: "receipt.future", label: "Timestamp is in the future", detail: `The receipt is dated ${r.body.timestamp}, ahead of the current time.`, weight: 15, severity: "warn" });
  }
  if (r.body.prevHash === GENESIS) findings.push({ id: "receipt.genesis", label: "Chain starts at genesis", detail: "This is the first receipt in its chain.", weight: 0, severity: "info" });

  return finish("receipt", name, size, findings, facts, text);
}

/* ------------------------------------------------------------- plain text */

function analyzePlainText(text: string, name: string, size: number): AuthenticityResult {
  const findings: Finding[] = [];
  const facts: Fact[] = [{ label: "Format", value: "plain text (no headers, no container metadata)" }];
  const injection = scanInjection(text);
  if (injection.length) {
    findings.push({ id: "text.injection", label: "Hidden instructions in the text", detail: `${injection.length} instruction-override or exfiltration phrase${injection.length > 1 ? "s" : ""} found.`, weight: 26, severity: "high", evidence: clip(injection.map((f) => `${f.category}: "${f.text}"`).join(" · "), 200) });
  }
  const harvest = HARVEST_PHRASES.filter((p) => text.toLowerCase().includes(p));
  if (harvest.length) findings.push({ id: "text.harvest", label: "Payment-pressure language", detail: `${harvest.length} fraud-pattern phrase${harvest.length > 1 ? "s" : ""}.`, weight: Math.min(24, harvest.length * 8), severity: harvest.length >= 2 ? "high" : "warn", evidence: clip(harvest.join(" · "), 180) });
  const hosts = new Set(urlsIn(text).map(hostOf).filter(Boolean));
  const bad = [...hosts].filter((h) => BRANDS.some((b) => h.includes(b.name.replace(/ /g, "")) && !b.official.includes(baseDomain(h))));
  if (bad.length) findings.push({ id: "text.link-brand", label: "Look-alike brand domain in a link", detail: bad.join(", "), weight: 26, severity: "high", evidence: clip(bad.join(", "), 120) });
  if (DOUBLE_EXT.test(text)) findings.push({ id: "text.double-ext", label: "Double-extension filename", detail: "A file name that claims two types is a disguise.", weight: 20, severity: "high" });
  return finish("text", name, size, findings, facts, text);
}

/* ------------------------------------------------------------------ entry */

export async function analyzeArtifact(bytes: Uint8Array, name: string, opts: { trustedKey?: string } = {}): Promise<AuthenticityResult> {
  if (bytes.length === 0) throw new Error("The file is empty.");
  if (bytes.length > MAX_BYTES) throw new Error(`Too large: ${(bytes.length / 1048576).toFixed(1)} MB. The limit is 8 MB.`);
  const kind = detectKind(bytes, name);
  switch (kind) {
    case "pdf": return analyzePdf(bytes, name);
    case "jpeg": return analyzeJpeg(bytes, name);
    case "png": return analyzePng(bytes, name);
    case "gif": return analyzeGif(bytes, name);
    case "webp": return analyzeWebp(bytes, name);
    case "email": return analyzeEmail(latin1(bytes), name, bytes.length);
    case "receipt": return analyzeReceiptJson(latin1(bytes), name, bytes.length, opts.trustedKey);
    case "text": return analyzePlainText(latin1(bytes), name, bytes.length);
    case "unknown":
      return finish("unknown", name, bytes.length, [{ id: "unknown.format", label: "Unrecognised format", detail: "The bytes do not match a PDF, image, email or receipt, so no authenticity claim can be made.", weight: 0, severity: "info" }], [{ label: "First bytes", value: clip(latin1(bytes.subarray(0, 24)).replace(/[^\x20-\x7e]/g, "."), 40) }], "");
  }
}

/** Text-only entry point for pasted emails, receipts and message bodies. */
export async function analyzeText(text: string, name: string, opts: { trustedKey?: string } = {}): Promise<AuthenticityResult> {
  if (text.length > MAX_BYTES) throw new Error("Too much text: the limit is 8 MB.");
  const bytes = new TextEncoder().encode(text);
  const kind = detectKind(bytes, name);
  if (kind === "receipt") return analyzeReceiptJson(text, name, bytes.length, opts.trustedKey);
  if (kind === "email") return analyzeEmail(text, name, bytes.length);
  return analyzePlainText(text, name, bytes.length);
}
