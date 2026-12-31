// node parity.cjs [filter] : same pages of today's shop and the new one; writes pictures and a report to $S/parity
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const sharp = require(path.resolve(__dirname, '../../apps/server/node_modules/sharp'));
const S = process.env.TMPDIR ?? '/tmp', OUT = process.env.OUT ?? S + '/parity'; fs.mkdirSync(OUT, { recursive: true });
const OLD = process.env.OLD ?? 'http://localhost:6150', NEW = process.env.NEW ?? 'http://localhost:6180';
const P = '/san-pham/mnp-xh04-ne-zha-na-tra-mau-goc';
const PUBLIC = ['', '/cua-hang', '/cua-hang?q=gundam', '/cua-hang?q=khong-co-gi', P, '/uu-dai', '/huong-dan', '/services', '/services/loyalty', '/services/sell', '/services/trade', '/services/pawn', '/services/partner', '/services/reserve', '/reservations', '/about', '/contact', '/cart', '/wishlist', '/auth/signin', '/auth/signup', '/auth/forgot-password', '/auth/reset-password', '/thank-you', '/khong-co-trang-nay', '/assistant'];
const MINE = ['/user-profile', '/order-history', '/account/addresses', '/account/notifications', '/wishlist', '/cart', '/reservations', '/partner/inventory', '/services/loyalty'];
const [filter = '', widths = '390,1440', langs = 'vi,en'] = process.argv.slice(2);
const slug = (s) => s.replace(/[^a-z0-9]+/gi, '_') || 'home';
const FREEZE = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important;caret-color:transparent!important}html{scroll-behavior:auto!important}';
const visit = async (context, url) => {
  const page = await context.newPage(); await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()))); const problems = [];
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 150)));
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch((e) => problems.push('goto ' + e.message.slice(0, 80)));
  await page.addStyleTag({ content: FREEZE }).catch(() => {});
  // Pictures further down load only when they come near.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); await Promise.race([Promise.all([...document.images].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 4000))]); await document.fonts.ready; });
  await page.waitForTimeout(250);
  const text = (await page.evaluate(() => document.body.innerText)).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const image = await page.screenshot({ fullPage: true });
  await page.close(); return { text, image, problems };
};
const diffLines = (a, b) => { const left = new Map(); for (const l of b) left.set(l, (left.get(l) ?? 0) + 1); const only = []; for (const l of a) { const n = left.get(l) ?? 0; if (n) left.set(l, n - 1); else only.push(l); } return only; };
const compare = async (a, b, file) => {
  const [ma, mb] = [await sharp(a).metadata(), await sharp(b).metadata()]; const width = Math.max(ma.width, mb.width), height = Math.max(ma.height, mb.height);
  const raw = (i, m) => sharp(i).extend({ right: width - m.width, bottom: height - m.height, background: '#f0f' }).removeAlpha().raw().toBuffer();
  const [ra, rb] = [await raw(a, ma), await raw(b, mb)]; let n = 0, first = -1; const out = Buffer.from(rb);
  for (let i = 0; i < ra.length; i += 3) if (Math.abs(ra[i] - rb[i]) + Math.abs(ra[i + 1] - rb[i + 1]) + Math.abs(ra[i + 2] - rb[i + 2]) > 45) { n++; if (first < 0) first = Math.floor(i / 3 / width); out[i] = 255; out[i + 1] = 0; out[i + 2] = 0; }
  if (n) { await sharp({ create: { width: width * 3 + 20, height, channels: 3, background: '#888' } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: width + 10, top: 0 }, { input: await sharp(out, { raw: { width, height, channels: 3 } }).png().toBuffer(), left: width * 2 + 20, top: 0 }]).png().toFile(file); }
  return { percent: (100 * n) / (width * height), first, heights: [ma.height, mb.height] };
};
(async () => {
  const browser = await chromium.launch(); const report = [];
  const jobs = [];
  for (const lang of langs.split(',')) for (const width of widths.split(',').map(Number)) {
    const make = () => browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, reducedMotion: 'reduce', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', isMobile: width < 500, hasTouch: width < 500 });
    const signedIn = async () => { const [o, n] = [await make(), await make()]; const data = { email: 'customer1@example.com', password: 'Customer@123' };
      const r1 = await o.request.post(OLD + '/api/auth/login', { data, headers: { origin: OLD } }).catch((e) => e); const r2 = await n.request.post(NEW + '/api/v1/auth/login', { data, headers: { origin: NEW } }).catch((e) => e);
      for (const r of [r1, r2]) if (!r.ok || !r.ok()) console.log('sign-in', r.status?.(), r.url?.()); return [o, n]; };
    let guest, member;
    for (const [kind, pages] of [['guest', PUBLIC], ['member', MINE]]) for (const p of pages) { const name = `${kind}_${lang}_${width}_${slug(p)}`; if (filter && !new RegExp(filter).test(name)) continue;
      jobs.push(async () => { guest ??= Promise.all([make(), make()]); if (kind === 'member') member ??= signedIn(); const [o, n] = await (kind === 'member' ? member : guest);
        const [a, b] = await Promise.all([visit(o, `${OLD}/${lang}${p}`), visit(n, `${NEW}/${lang}${p}`)]);
        const d = await compare(a.image, b.image, `${OUT}/${name}.png`); report.push({ name, ...d, onlyOld: diffLines(a.text, b.text), onlyNew: diffLines(b.text, a.text), problems: b.problems }); }); } }
  const next = async () => { for (let j; (j = jobs.shift()); ) await j().catch((e) => console.log('failed', e.message.slice(0, 200))); };
  await Promise.all([next(), next(), next()]); await browser.close();
  report.sort((a, b) => a.name.localeCompare(b.name)); fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
  for (const r of report) console.log(`${r.percent.toFixed(2).padStart(6)}%  ${r.name}  height ${r.heights.join('/')} from y=${r.first}  text -${r.onlyOld.length} +${r.onlyNew.length}${r.problems.length ? '  ' + r.problems[0] : ''}`);
})();
