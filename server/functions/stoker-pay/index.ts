// Emberail: opens a Stripe Checkout page for one shop pack. The price list lives here, on the server.
// With a test key (sk_test_) only the accounts listed in stoker_secrets.shop_testers may buy, so nobody gets gems with a test card.
// Deployed with verify_jwt = true (needs the player's sign-in token). Secret: STRIPE_SECRET_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PACKS: Record<string, { kc: number; cs: string; en: string; once?: boolean }> = {
  starter: { kc: 49, cs: 'Startovní balíček · 300 diamantů + legendární hrdina', en: 'Starter Pack · 300 gems + legendary hero', once: true },
  g650: { kc: 99, cs: 'Hrst diamantů · 650 diamantů', en: 'Handful of Gems · 650 gems' },
  g1800: { kc: 249, cs: 'Truhla diamantů · 1 800 diamantů', en: 'Chest of Gems · 1,800 gems' },
  g4000: { kc: 499, cs: 'Trezor diamantů · 4 000 diamantů', en: 'Vault of Gems · 4,000 gems' },
  g9000: { kc: 999, cs: 'Poklad diamantů · 9 000 diamantů', en: 'Treasure of Gems · 9,000 gems' },
  speedS: { kc: 49, cs: 'Balíček zrychlení · 2 hodiny', en: 'Speed-Up Pack · 2 hours' },
  speedL: { kc: 149, cs: 'Velký balíček zrychlení · 8 hodin', en: 'Big Speed-Up Pack · 8 hours' },
};
const ORIGINS = ['https://emberail.com', 'https://www.emberail.com', 'http://localhost:8642', 'http://127.0.0.1:8642'];

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin') || '';
  const back = ORIGINS.includes(origin) ? origin : 'https://emberail.com';
  const cors = { 'Access-Control-Allow-Origin': back, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return out(405, { error: 'method' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const user = (await createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } }).auth.getUser()).data.user;
  if (!user) return out(401, { error: 'signin' });

  let body: { pack?: string; lang?: string } = {};
  try { body = await req.json(); } catch { /* empty */ }
  const id = String(body.pack || ''), p = PACKS[id];
  if (!p) return out(400, { error: 'pack' });
  const cs = body.lang !== 'en';

  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) return out(503, { error: 'not_ready' });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (key.startsWith('sk_test_')) {
    const { data } = await admin.from('stoker_secrets').select('v').eq('k', 'shop_testers').maybeSingle();
    if (!String(data?.v || '').split(',').map((s) => s.trim()).includes(user.id)) return out(503, { error: 'not_ready' });
  }
  if (p.once) {
    const { count } = await admin.from('stoker_purchases').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('pack', id);
    if (count) return out(409, { error: 'once' });
  }

  const f = new URLSearchParams({
    mode: 'payment',
    success_url: back + '/play.html?paid={CHECKOUT_SESSION_ID}',
    cancel_url: back + '/play.html?paid=cancel',
    client_reference_id: user.id,
    'metadata[user_id]': user.id,
    'metadata[pack]': id,
    'payment_intent_data[metadata][user_id]': user.id,
    'payment_intent_data[metadata][pack]': id,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'czk',
    'line_items[0][price_data][unit_amount]': String(p.kc * 100),
    'line_items[0][price_data][product_data][name]': cs ? p.cs : p.en,
    'line_items[0][price_data][product_data][metadata][pack]': id,
    locale: cs ? 'cs' : 'en',
    'custom_text[submit][message]': cs ? 'Digitální obsah dostaneš do hry hned po zaplacení. Souhlasil(a) jsi, že tím ztrácíš právo odstoupit od smlouvy do 14 dnů.' : 'The digital content is added to your game right after payment. You agreed that this ends your 14-day right of withdrawal.',
  });
  if (user.email) f.set('customer_email', user.email);
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': crypto.randomUUID() }, body: f });
  const j = await r.json();
  if (!r.ok || !j.url) { console.error('stripe', r.status, j && j.error && j.error.message); return out(502, { error: 'stripe' }); }
  return out(200, { url: j.url });
});
