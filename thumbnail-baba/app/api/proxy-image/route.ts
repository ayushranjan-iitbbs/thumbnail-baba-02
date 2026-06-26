/**
 * GET /api/proxy-image?url=https://...
 *
 * Fetches an image from any URL server-side and streams it back as
 * same-origin content. Used by the editor's thumbnail generator to
 * avoid CORS issues when drawing Firebase Storage images onto a canvas.
 *
 * Security note: We restrict to firebasestorage.googleapis.com and
 * known image hosts so this can't be abused as an open proxy.
 */

import { NextRequest, NextResponse } from 'next/server';

/* Force this route to be dynamic so it isn't statically pre-rendered at build
   time. Required because we read request.nextUrl.searchParams which only
   exists at runtime. Some hosts (e.g., Appwrite Sites) aggressively attempt
   static export of API routes by default, which fails for any route that
   needs request data. */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_HOSTS = [
  'firebasestorage.googleapis.com',
  'firebasestorage.app',
  'storage.googleapis.com',
  'lh3.googleusercontent.com',
];

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('url');
  if (!url) {
    return NextResponse.json({ error: 'Missing url param' }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
  }

  // Allow Firebase Storage hosts + subdomains
  const allowed = ALLOWED_HOSTS.some(h => target.hostname.endsWith(h));
  if (!allowed) {
    return NextResponse.json({ error: 'Host not allowed' }, { status: 403 });
  }

  try {
    const upstream = await fetch(target.toString(), { cache: 'no-store' });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream ${upstream.status}` },
        { status: upstream.status }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'image/png';
    const buffer = await upstream.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
        // Critical: serve from our own origin so canvas isn't tainted
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || 'Proxy failed' },
      { status: 500 }
    );
  }
}