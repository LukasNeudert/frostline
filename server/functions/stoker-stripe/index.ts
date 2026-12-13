// Emberail: Stripe webhook. Checks Stripe's signature, then records the paid pack for the player.
// The game picks it up with the stoker_claim() function and adds the gems and items.
// Deployed with verify_jwt = false (Stripe calls it). Secret: STRIPE_WEBHOOK_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PACKS = ['starter', 'g300', 'g650', 'g1800', 'g4000', 'g9000', 'g20000', 'month', 'explorer', 'legend', 'speedS', 'speedL', 'pass'];
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
function same(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

async function verified(raw: string, header: string, secret: string) {
  const parts = header.split(',').map((x) => x.split('='));
  const t = parts.find((x) => x[0] === 't')?.[1];
  const sigs = parts.filter((x) => x[0] === 'v1').map((x) => x[1]);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mine = hex(await crypto.subtle.sign('HMAC', k, enc.encode(t + '.' + raw)));
  return sigs.some((s) => same(s, mine));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('not configured', { status: 503 });
  const raw = await req.text();
  if (!(await verified(raw, req.headers.get('Stripe-Signature') || '', secret))) return new Response('bad signature', { status: 400 });

  const ev = JSON.parse(raw);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  /* money went back (full refund in Stripe) or the buyer disputed the payment with the bank: the game takes the content back */
  if (ev.type === 'charge.refunded' || ev.type === 'charge.dispute.created') {
    const o = ev.data.object, pi = o.payment_intent;
    if (ev.type === 'charge.refunded' && !o.refunded) return new Response('partial refund ignored', { status: 200 });
    if (!pi) return new Response('no payment', { status: 200 });
    const { error } = await admin.from('stoker_purchases').update({ refunded_at: new Date().toISOString(), refund_reason: ev.type === 'charge.refunded' ? 'refund' : 'dispute' }).eq('payment_intent', pi).is('refunded_at', null);
    if (error) { console.error('db', error.message); return new Response('db', { status: 500 }); }
    return new Response('ok', { status: 200 });
  }
  if (ev.type !== 'checkout.session.completed' && ev.type !== 'checkout.session.async_payment_succeeded') return new Response('ignored', { status: 200 });
  const s = ev.data.object;
  if (s.payment_status !== 'paid') return new Response('not paid yet', { status: 200 });
  const pack = s.metadata?.pack, uid = s.metadata?.user_id || s.client_reference_id;
  if (!PACKS.includes(pack) || !uid) { console.error('unknown purchase', s.id); return new Response('unknown', { status: 200 }); }

  /* the first purchase of each gem pack per account pays double */
  let bonus = false;
  if (pack.startsWith('g')) {
    const { count } = await admin.from('stoker_purchases').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('pack', pack).eq('live', !!ev.livemode).neq('session_id', s.id);
    bonus = !count;
  }
  const { error } = await admin.from('stoker_purchases').upsert({ session_id: s.id, user_id: uid, pack, amount: s.amount_total, currency: s.currency, live: !!ev.livemode, bonus, payment_intent: s.payment_intent || null }, { onConflict: 'session_id', ignoreDuplicates: true });
  if (error) { console.error('db', error.message); return new Response('db', { status: 500 }); }   // Stripe retries later
  return new Response('ok', { status: 200 });
});
