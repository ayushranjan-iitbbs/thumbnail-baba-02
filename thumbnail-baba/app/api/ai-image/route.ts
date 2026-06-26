// Force runtime execution — these routes need request data + server-only APIs
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 90;  // OpenAI HD generation can take 30-60s

/* AI image generation — OpenAI-only.
   - Model: gpt-image-1 (OpenAI's best image model, 2025)
   - Quality: 'high' (maximum — sharpest results for premium thumbnails)
   - Reference image attached → /v1/images/edits (true image-to-image)
   - No reference                → /v1/images/generations (text-to-image)
   - Aspect ratio auto-mapped to gpt-image-1's three supported sizes
   - 90-second timeout because high-quality runs can take 30-60s
   - Returns base64 data URL */

export async function POST(req: NextRequest) {
  let body: { prompt?: string; imageDataUrl?: string; width?: number; height?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const { prompt, imageDataUrl, width = 1024, height = 1024 } = body;
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: 'OpenAI is not configured. Admin: add OPENAI_API_KEY to environment variables.',
      },
      { status: 503 },
    );
  }

  try {
    const dataUrl = await generateWithOpenAI(apiKey, prompt.trim(), imageDataUrl, width, height);
    return NextResponse.json({
      dataUrl,
      provider: imageDataUrl ? 'openai-edit' : 'openai-generate',
      model: 'gpt-image-1',
      quality: 'high',
    });
  } catch (err: any) {
    console.error('[ai-image] OpenAI failed:', err);
    return NextResponse.json(
      { error: err?.message || 'Image generation failed' },
      { status: 502 },
    );
  }
}

/* OpenAI image generation with gpt-image-1 at MAX quality.
   Two modes:
   1. With reference image → /v1/images/edits (true img2img — the reference
      drives the subject, pose, composition, and lighting)
   2. No reference → /v1/images/generations (text-to-image)
   Always uses quality: 'high' for maximum sharpness. */
async function generateWithOpenAI(
  apiKey: string,
  prompt: string,
  imageDataUrl: string | undefined,
  width: number,
  height: number,
): Promise<string> {
  const size = pickOpenAISize(width, height);

  if (imageDataUrl) {
    return await openaiEdit(apiKey, prompt, imageDataUrl, size);
  } else {
    return await openaiGenerate(apiKey, prompt, size);
  }
}

/* IMAGE-TO-IMAGE via the Edits endpoint.
   Sends the reference image + prompt as multipart form data. The reference
   guides composition, subject, and style; the prompt adjusts/transforms it. */
async function openaiEdit(
  apiKey: string,
  prompt: string,
  imageDataUrl: string,
  size: string,
): Promise<string> {
  const m = imageDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
  if (!m) throw new Error('Invalid reference image data URL — expected data:image/...;base64,...');

  const mime = m[1];
  const b64 = m[2];

  // gpt-image-1 edit endpoint accepts png, jpeg, webp. Normalize the filename
  // extension so the API doesn't reject the upload.
  const ext = mime.includes('png') ? 'png'
            : mime.includes('webp') ? 'webp'
            : mime.includes('jpeg') || mime.includes('jpg') ? 'jpg'
            : 'png';

  const buffer = Buffer.from(b64, 'base64');
  const blob = new Blob([buffer], { type: mime });

  const form = new FormData();
  form.append('model', 'gpt-image-1');
  form.append('image', blob, `reference.${ext}`);
  form.append('prompt', prompt);
  form.append('size', size);
  form.append('quality', 'high');   // MAX quality
  form.append('n', '1');

  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('[openai-edit] HTTP', res.status, errText.slice(0, 800));
    throw new Error(parseOpenAIError(res.status, errText));
  }

  const json = await res.json();
  return extractImageFromOpenAIResponse(json);
}

/* TEXT-TO-IMAGE via the Generations endpoint.
   Pure prompt → image. Used when no reference image is attached. */
async function openaiGenerate(
  apiKey: string,
  prompt: string,
  size: string,
): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-image-1',
      prompt,
      size,
      quality: 'high',           // MAX quality
      n: 1,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('[openai-generate] HTTP', res.status, errText.slice(0, 800));
    throw new Error(parseOpenAIError(res.status, errText));
  }

  const json = await res.json();
  return extractImageFromOpenAIResponse(json);
}

/* Parse a base64 image data URL out of OpenAI's response. Tries both b64_json
   (default) and url (fallback) shapes. */
async function extractImageFromOpenAIResponse(json: any): Promise<string> {
  const item = json?.data?.[0];
  if (!item) {
    console.error('[ai-image] empty data array:', JSON.stringify(json).slice(0, 500));
    throw new Error('OpenAI returned no image data');
  }
  if (item.b64_json) {
    return `data:image/png;base64,${item.b64_json}`;
  }
  if (item.url) {
    // Older API responses use signed URLs that expire — fetch and convert to data URL
    const r = await fetch(item.url);
    if (!r.ok) throw new Error(`Failed to fetch generated image URL: ${r.status}`);
    const buf = await r.arrayBuffer();
    return `data:image/png;base64,${Buffer.from(buf).toString('base64')}`;
  }
  throw new Error('OpenAI response had no b64_json or url field');
}

/* Make OpenAI errors user-friendly. The most common ones get specific guidance,
   everything else falls through to the raw message. */
function parseOpenAIError(status: number, errText: string): string {
  let parsed: any = null;
  try { parsed = JSON.parse(errText); } catch {}
  const msg = parsed?.error?.message || errText.slice(0, 200);
  const code = parsed?.error?.code || '';

  if (status === 401) return 'Invalid OpenAI API key. Admin: check OPENAI_API_KEY in env vars.';
  if (status === 429) return 'OpenAI rate limit hit. Please wait a few seconds and try again.';
  if (status === 400 && /verification/i.test(msg)) {
    return 'OpenAI organization must be verified to use gpt-image-1. Admin: complete verification at platform.openai.com/settings/organization/general';
  }
  if (status === 400 && /safety|content policy/i.test(msg)) {
    return 'This prompt was blocked by OpenAI\'s content policy. Try a different description.';
  }
  if (status === 400 && /billing/i.test(msg)) {
    return 'OpenAI billing not active. Admin: add a payment method at platform.openai.com/account/billing';
  }
  if (code === 'insufficient_quota') {
    return 'OpenAI account is out of credits. Admin: add billing at platform.openai.com/account/billing';
  }
  return msg || `OpenAI returned ${status}`;
}

/* gpt-image-1 supports exactly three sizes:
   - 1024x1024 (square)
   - 1536x1024 (landscape)
   - 1024x1536 (portrait)
   Pick whichever matches the user's requested aspect ratio. */
function pickOpenAISize(w: number, h: number): '1024x1024' | '1536x1024' | '1024x1536' {
  const aspect = w / h;
  if (aspect > 1.15) return '1536x1024';   // landscape — YouTube thumbnails (16:9 etc)
  if (aspect < 0.87) return '1024x1536';   // portrait — Instagram reels, stories
  return '1024x1024';                       // square — IG posts, generic
}