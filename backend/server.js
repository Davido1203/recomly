require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const QRCode = require('qrcode');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cors());
app.use(helmet());
app.use(morgan('dev'));

/** Configuration constants */
const REWARD_CENTS = 700; // €7 per confirmed referral
const PACKAGE_SIZES = [
  { size: 5,  priceCents: 1000 },
  { size: 10, priceCents: 2000 },
  { size: 20, priceCents: 3500 },
  { size: 30, priceCents: 5000 },
];

/** Dev auth middleware */
function requireAuth(req, res, next) {
  if (process.env.NODE_ENV === 'development') {
    req.user = { id: process.env.DEV_USER_ID || 'dev-user' };
    return next();
  }
  const hdr = req.headers.authorization || '';
  if (!hdr.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  return res.status(501).json({ error: 'JWT not implemented in boilerplate' });
}

function genStaffCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}
function toGeohashPlaceholder(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

/** Auth */
app.post('/auth/signup', async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!email || !password) return res.status(422).json({ error: 'email & password required' });
  try {
    const user = await prisma.user.create({ data: { email, name } });
    await prisma.profile.create({ data: { userId: user.id } });
    return res.status(201).json({ token: 'dev-token', refreshToken: 'dev-refresh', userId: user.id });
  } catch (e) {
    if (e.code === 'P2002') return res.status(409).json({ error: 'email_exists' });
    return res.status(500).json({ error: 'signup_failed' });
  }
});
app.post('/auth/login', async (req, res) => {
  const { email } = req.body || {};
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ error: 'invalid_credentials' });
  return res.json({ token: 'dev-token', refreshToken: 'dev-refresh', userId: user.id });
});

/** Me */
app.get('/me', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: 'not_found' });
  const pending = await prisma.reward.aggregate({ where: { userId, status:'PENDING' }, _sum:{ amountCents:true } });
  const paid = await prisma.reward.aggregate({ where: { userId, status:'PAID' }, _sum:{ amountCents:true } });
  res.json({ id:user.id, email:user.email, role:user.role, balanceCents: paid._sum.amountCents||0, pendingRewardsCents: pending._sum.amountCents||0 });
});

/** Places proxy (mock if no key) */
app.get('/places/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);
  const key = process.env.GOOGLE_PLACES_KEY;
  if (!key) return res.json([{ placeId:'PLACE_DEMO_123', name:'Demo Bistro', address:'123 Demo St', openingHours:[] }]);
  try {
    const url = new URL('https://maps.googleapis.com/maps/api/place/textsearch/json');
    url.searchParams.set('query', q);
    url.searchParams.set('key', key);
    const resp = await fetch(url);
    const data = await resp.json();
    const items = (data.results || []).map(r => ({ placeId:r.place_id, name:r.name, address:r.formatted_address, openingHours:r.opening_hours?.weekday_text || [] }));
    res.json(items);
  } catch (e) { res.status(500).json({ error:'places_error' }); }
});

/** Create recommendation */
app.post('/recommendations', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const { placeId, note } = req.body || {};
  if (!placeId) return res.status(422).json({ error: 'placeId_required' });
  let restaurant = await prisma.restaurant.findUnique({ where: { placeId } });
  if (!restaurant) restaurant = await prisma.restaurant.create({ data:{ placeId, name:'Unknown', address:'Unknown' } });
  const recommendation = await prisma.recommendation.create({
    data: { userId, restaurantId: restaurant.id, note: note || null, referralId: `ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}` }
  });
  const qrUrl = `${process.env.PUBLIC_BASE_URL || 'http://localhost:3000'}/r/${recommendation.referralId}`;
  res.status(201).json({ id: recommendation.id, referralId: recommendation.referralId, qrUrl, status:'POSTED' });
});

/** QR image */
app.get('/recommendations/:id/qr', requireAuth, async (req, res) => {
  const id = String(req.params.id);
  const rec = await prisma.recommendation.findUnique({ where: { id } });
  if (!rec) return res.status(404).end();
  const url = `${process.env.PUBLIC_BASE_URL || 'http://localhost:3000'}/r/${rec.referralId}`;
  res.setHeader('Content-Type', 'image/png');
  const stream = await QRCode.toBuffer(url, { width: 512 });
  res.end(stream);
});

/** Guest claim → generate staff code */
app.post('/scan/claim', async (req, res) => {
  const { referralId, lat, lng, userAgent } = req.body || {};
  if (!referralId) return res.status(422).json({ error: 'referralId_required' });
  const rec = await prisma.recommendation.findFirst({ where: { referralId } });
  if (!rec) return res.status(404).json({ error: 'ref_not_found' });
  if (rec.status !== 'POSTED') return res.status(200).json({ ok:true, status: rec.status });

  const geoHash = toGeohashPlaceholder(Number(lat), Number(lng));
  const staffCode = genStaffCode();
  const staffCodeExpiresAt = new Date(Date.now() + 10*60*1000);

  await prisma.recommendation.update({
    where: { id: rec.id },
    data: {
      status: 'CLAIMED',
      scan: { create: { deviceHash: (userAgent||'ua') + ':' + (''), ip:null, geoHash, claimedAt:new Date(), staffCode, staffCodeExpiresAt } }
    }
  });

  res.status(201).json({ ok:true, status:'CLAIMED', staffCode, staffCodeExpiresAt });
});

/** Confirm by referralId (classic) */
app.post('/scan/confirm', requireAuth, async (req, res) => {
  const { referralId } = req.body || {};
  if (!referralId) return res.status(422).json({ error: 'referralId_required' });
  const rec = await prisma.recommendation.findFirst({ where:{ referralId }, include:{ restaurant:true, scan:true } });
  if (!rec) return res.status(404).json({ error:'ref_not_found' });
  if (rec.status === 'CONFIRMED') return res.json({ ok:true, status:'CONFIRMED' });

  const pkgs = await prisma.package.findMany({ where:{ restaurantId: rec.restaurantId }, orderBy:{ createdAt:'desc' } });
  const pkg = pkgs.find(p => p.quota > p.used);
  if (!pkg) return res.status(409).json({ error: 'no_quota' });

  await prisma.$transaction(async (tx) => {
    await tx.package.update({ where:{ id: pkg.id }, data:{ used: { increment: 1 } } });
    await tx.recommendation.update({ where:{ id: rec.id }, data:{ status:'CONFIRMED', scan:{ update:{ confirmedAt: new Date() } } } });
    await tx.reward.create({ data:{ userId: rec.userId, recommendationId: rec.id, amountCents: REWARD_CENTS, status:'PENDING' } });
  });
  res.json({ ok:true, status:'CONFIRMED' });
});

/** Confirm by staff code (easiest MVP) */
app.post('/scan/confirm-code', requireAuth, async (req, res) => {
  const { code, restaurantId } = req.body || {};
  if (!code || !restaurantId) return res.status(422).json({ error:'code_and_restaurantId_required' });

  const rec = await prisma.recommendation.findFirst({
    where: { restaurantId: String(restaurantId), status:'CLAIMED', scan: { is: { staffCode: String(code) } } },
    include: { scan: true }
  });
  if (!rec) return res.status(404).json({ error:'code_not_found' });
  if (!rec.scan?.staffCodeExpiresAt || new Date(rec.scan.staffCodeExpiresAt).getTime() < Date.now()) {
    return res.status(410).json({ error:'code_expired' });
  }

  const pkgs = await prisma.package.findMany({ where:{ restaurantId: rec.restaurantId }, orderBy:{ createdAt:'desc' } });
  const pkg = pkgs.find(p => p.quota > p.used);
  if (!pkg) return res.status(409).json({ error:'no_quota' });

  await prisma.$transaction(async (tx) => {
    await tx.package.update({ where:{ id: pkg.id }, data:{ used: { increment: 1 } } });
    await tx.recommendation.update({ where:{ id: rec.id }, data:{ status:'CONFIRMED', scan:{ update:{ confirmedAt:new Date(), staffCode:null, staffCodeExpiresAt:null } } } });
    await tx.reward.create({ data:{ userId: rec.userId, recommendationId: rec.id, amountCents: REWARD_CENTS, status:'PENDING' } });
  });

  res.json({ ok:true, status:'CONFIRMED' });
});

/** Merchant helpers */
app.post('/merchant/restaurants', requireAuth, async (req, res) => {
  const { placeId, name, address, tz } = req.body || {};
  if (!placeId) return res.status(422).json({ error: 'placeId_required' });
  let r = await prisma.restaurant.findUnique({ where: { placeId } });
  if (!r) {
    r = await prisma.restaurant.create({ data:{ placeId, name:name||'Unknown', address:address||'Unknown', tz: tz || 'Europe/Lisbon', ownerUserId: req.user.id } });
    await prisma.package.create({ data:{ restaurantId: r.id, quota: 3, source:'free' } });
  }
  return res.status(201).json(r);
});
app.get('/merchant/restaurants', requireAuth, async (req, res) => {
  const list = await prisma.restaurant.findMany({ orderBy:{ createdAt:'desc' } });
  res.json(list);
});
app.get('/merchant/packages', requireAuth, async (req, res) => {
  const restaurantId = String(req.query.restaurantId || '');
  if (!restaurantId) return res.status(422).json({ error: 'restaurantId_required' });
  const pkgs = await prisma.package.findMany({ where: { restaurantId } });
  const quota = pkgs.reduce((a,p)=>a+p.quota,0);
  const used = pkgs.reduce((a,p)=>a+p.used,0);
  res.json({ quota, used, freeQuota: Math.max(0, quota-used) });
});
app.get('/merchant/tables', requireAuth, async (req, res) => {
  const { restaurantId } = req.query;
  if (!restaurantId) return res.status(422).json({ error:'restaurantId_required' });
  const tables = await prisma.table.findMany({ where:{ restaurantId:String(restaurantId) } });
  res.json(tables);
});
app.post('/merchant/tables', requireAuth, async (req, res) => {
  const { restaurantId, label } = req.body || {};
  if (!restaurantId) return res.status(422).json({ error:'restaurantId_required' });
  const qrid = 'tbl_' + Math.random().toString(36).slice(2,10);
  const table = await prisma.table.create({ data:{ restaurantId, label: label || null, qrid } });
  res.status(201).json(table);
});

/** Billing */
app.get('/billing/packages', (req, res) => { res.json(PACKAGE_SIZES); });
app.post('/billing/checkout-session', requireAuth, async (req, res) => {
  const { restaurantId, packageSize } = req.body || {};
  if (!restaurantId || ![5,10,20,30].includes(Number(packageSize))) return res.status(422).json({ error:'invalid_params' });
  await prisma.package.create({ data:{ restaurantId, quota: Number(packageSize), source:'stripe' } });
  res.json({ checkoutUrl: 'about:blank' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API listening on :${port}`));
