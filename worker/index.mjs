function json(status, body, headers) {
  return Response.json(body, { status, headers });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const siteOrigins = env.SITE_ORIGINS?.split(',').map(value => value.trim()) ?? [];
    const localPreview = origin && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin);
    const originAllowed = origin && (localPreview || siteOrigins.includes(origin));
    const headers = {
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    if (originAllowed) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
    }

    if (new URL(request.url).pathname !== '/api/orders') return json(404, { ok: false }, headers);
    if (!originAllowed) return json(403, { ok: false }, headers);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') {
      headers.Allow = 'POST, OPTIONS';
      return json(405, { ok: false }, headers);
    }
    const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
      return json(415, { ok: false }, headers);
    }

    try {
      return await submitOrder(request, env, headers);
    } catch (error) {
      console.error('Order request failed', error instanceof Error ? error.name : 'Unknown');
      return json(500, { ok: false }, headers);
    }
  },
};

async function submitOrder(request, env, headers) {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const limit = await env.ORDER_LIMIT.limit({ key: ip });
  if (!limit.success) return json(429, { ok: false }, headers);

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 16_384) return json(413, { ok: false }, headers);

  let order;
  try {
    order = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return json(400, { ok: false }, headers);
  }
  const text = order?.text;
  if (typeof text !== 'string' || !text.startsWith('Заявка · Сахар и Роза\n') || text.length > 4096) {
    return json(400, { ok: false }, headers);
  }
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chat) return json(503, { ok: false }, headers);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }),
      redirect: 'manual',
      signal: controller.signal,
    });
    if (response.ok && (await response.json()).ok === true) {
      return json(200, { ok: true }, headers);
    }
    console.error('Telegram HTTP status', response.status);
    return json(502, { ok: false }, headers);
  } catch (error) {
    console.error('Telegram request failed', error instanceof Error ? error.name : 'Unknown');
    return json(504, { ok: false }, headers);
  } finally {
    clearTimeout(timeout);
  }
}
