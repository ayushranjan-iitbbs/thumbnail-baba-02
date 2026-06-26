// Force runtime execution — these routes need request data + server-only APIs
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/ai-text
 *
 * Rewrites or generates short headline text for thumbnails.
 *
 * Body:
 *   { prompt: string, mode?: 'rewrite' | 'generate' }
 *
 * Response:
 *   { text: string }
 *
 * Uses OPENAI_API_KEY if available, otherwise returns a basic capitalized
 * version of the input as a fallback so the UI still works.
 */

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  let body: { prompt?: string; mode?: 'rewrite' | 'generate' };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const { prompt = '', mode = 'rewrite' } = body;
  if (!prompt.trim()) return NextResponse.json({ error: 'prompt is required' }, { status: 400 });

  const openaiKey = process.env.OPENAI_API_KEY;

  if (!openaiKey) {
    // No API key — return a simple uppercase version as fallback
    return NextResponse.json({
      text: prompt.toUpperCase().slice(0, 60),
      provider: 'fallback',
    });
  }

  const systemMsg = mode === 'generate'
    ? 'You are a YouTube thumbnail expert. Write a short, punchy, attention-grabbing headline (max 8 words, ALL CAPS) for the topic the user gives. Reply with ONLY the headline text, nothing else.'
    : 'You are a YouTube thumbnail expert. Rewrite the user\'s text to be more punchy and attention-grabbing for a thumbnail (max 8 words, ALL CAPS where appropriate). Reply with ONLY the new headline, nothing else.';

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemMsg },
          { role: 'user', content: prompt },
        ],
        max_tokens: 60,
        temperature: 0.8,
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e?.error?.message || `OpenAI returned ${res.status}`);
    }
    const j = await res.json();
    const text = j?.choices?.[0]?.message?.content?.trim() || prompt.toUpperCase();
    return NextResponse.json({ text, provider: 'openai' });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'AI text failed' }, { status: 502 });
  }
}