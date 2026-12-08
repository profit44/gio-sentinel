// Probe CoinGecko endpoints. Key from env; never printed.
import fs from 'node:fs';
const key = process.env.COINGECKO_API_KEY; if (!key) { console.log('NO KEY'); process.exit(1); }
const path = process.argv[2]; const out = process.argv[3];
for (const [base, hdr] of [["https://pro-api.coingecko.com/api/v3","x-cg-pro-api-key"],["https://api.coingecko.com/api/v3","x-cg-demo-api-key"]]) {
  const r = await fetch(base + path, { headers: { [hdr]: key, accept: 'application/json' } });
  const t = await r.text();
  console.log(base.includes('pro')?'pro':'demo', r.status, t.length, r.headers.get('x-ratelimit-remaining') ?? '');
  if (r.ok) { if (out) fs.writeFileSync(out, t); break; }
  else console.log(t.slice(0,200));
}
