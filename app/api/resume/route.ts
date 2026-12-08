import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";

export const runtime = "nodejs";

// Accepts a PDF or text file (multipart "file") and returns its text.
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "No file uploaded." }, { status: 400 });
    if (file.size > 5 * 1024 * 1024) return NextResponse.json({ ok: false, error: "File is over 5 MB." }, { status: 400 });
    const buf = new Uint8Array(await file.arrayBuffer());
    let text: string;
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pdf = await getDocumentProxy(buf);
      const out = await extractText(pdf, { mergePages: true });
      text = out.text;
    } else {
      text = new TextDecoder().decode(buf);
    }
    text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim();
    if (!text) return NextResponse.json({ ok: false, error: "No text found. Is it a scanned PDF? Paste the text instead." }, { status: 422 });
    return NextResponse.json({ ok: true, data: { text } });
  } catch (err) {
    return NextResponse.json({ ok: false, error: `Could not read that file: ${(err as Error).message}` }, { status: 500 });
  }
}
