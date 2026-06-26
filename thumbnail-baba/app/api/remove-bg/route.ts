// Force runtime execution — these routes need request data + server-only APIs
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/remove-bg
 *
 * Accepts an image (data-URL string in JSON body OR multipart file upload)
 * and proxies it to remove.bg, returning the transparent-PNG result as
 * a data-URL. Keeps the REMOVE_BG_API_KEY server-side so it's not exposed
 * to the browser.
 *
 * Body shape (option A — JSON):
 *   { "imageDataUrl": "data:image/png;base64,..." }
 *
 * Body shape (option B — multipart):
 *   FormData with "image_file" field
 *
 * Response on success:
 *   { "dataUrl": "data:image/png;base64,..." }
 * Response on error:
 *   { "error": "message" } with appropriate status code
 */

export const maxDuration = 60; // remove.bg can take 5-30s for large images

const REMOVE_BG_ENDPOINT = 'https://api.remove.bg/v1.0/removebg';

export async function POST(req: NextRequest) {
  const apiKey = process.env.REMOVE_BG_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: 'Background removal is not configured. Admin: add REMOVE_BG_API_KEY to environment variables. Get a free key (50 images/month) at https://www.remove.bg/api',
      },
      { status: 503 },
    );
  }

  // Build form data for remove.bg. Accept either JSON {imageDataUrl} or
  // a raw multipart upload from the client.
  const contentType = req.headers.get('content-type') || '';
  const upstream = new FormData();
  upstream.append('size', 'auto');         // remove.bg auto-picks output size
  upstream.append('format', 'png');        // transparent PNG

  try {
    if (contentType.includes('application/json')) {
      const { imageDataUrl } = await req.json();
      if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        return NextResponse.json({ error: 'imageDataUrl is required' }, { status: 400 });
      }
      // Strip "data:image/...;base64," prefix and decode to a Blob
      const m = imageDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (!m) {
        return NextResponse.json({ error: 'Invalid data URL' }, { status: 400 });
      }
      const [, mime, b64] = m;
      const bytes = Buffer.from(b64, 'base64');
      upstream.append('image_file', new Blob([bytes], { type: mime }), 'upload.png');
    } else if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('image_file');
      if (!file || !(file instanceof Blob)) {
        return NextResponse.json({ error: 'image_file is required' }, { status: 400 });
      }
      upstream.append('image_file', file, 'upload.png');
    } else {
      return NextResponse.json(
        { error: 'Send JSON {imageDataUrl} or multipart form with image_file' },
        { status: 400 },
      );
    }
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Bad request body' }, { status: 400 });
  }

  // Call remove.bg
  let res: Response;
  try {
    res = await fetch(REMOVE_BG_ENDPOINT, {
      method: 'POST',
      headers: { 'X-Api-Key': apiKey },
      body: upstream,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: `Network error calling remove.bg: ${err?.message || err}` },
      { status: 502 },
    );
  }

  if (!res.ok) {
    // remove.bg returns JSON error bodies — surface a useful message
    let detail = `remove.bg returned ${res.status}`;
    try {
      const j = await res.json();
      detail = j?.errors?.[0]?.title || j?.errors?.[0]?.code || detail;
    } catch {}
    return NextResponse.json({ error: detail }, { status: res.status });
  }

  // Successful response is a binary PNG
  const arrayBuf = await res.arrayBuffer();
  const b64 = Buffer.from(arrayBuf).toString('base64');
  const dataUrl = `data:image/png;base64,${b64}`;
  return NextResponse.json({ dataUrl });
}