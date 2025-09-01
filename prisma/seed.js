// prisma/seed.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Recommendy demo data...');

  const user = await prisma.user.upsert({
    where: { email: 'demo@recommendy.app' },
    update: {},
    create: {
      email: 'demo@recommendy.app',
      name: 'Demo User',
      role: 'USER',
      profile: { create: { payoutWallet: 'paypal:demo@example.com' } },
    },
  });

  const restaurant = await prisma.restaurant.upsert({
    where: { placeId: 'PLACE_DEMO_123' },
    update: {},
    create: {
      placeId: 'PLACE_DEMO_123',
      name: 'Demo Bistro',
      address: '123 Demo Street, Demo City',
      tz: 'Europe/Lisbon',
    },
  });

  await prisma.package.create({
    data: { restaurantId: restaurant.id, quota: 3, source: 'free' },
  });

  const table = await prisma.table.create({
    data: { restaurantId: restaurant.id, label: 'Main Table', qrid: 'tbl-demo-1' },
  });

  const recPosted = await prisma.recommendation.create({
    data: {
      userId: user.id,
      restaurantId: restaurant.id,
      note: 'Try the house special!',
      referralId: 'ref-posted-1',
      status: 'POSTED',
    },
  });

  const recClaimed = await prisma.recommendation.create({
    data: {
      userId: user.id,
      restaurantId: restaurant.id,
      note: 'Great lunch menu',
      referralId: 'ref-claimed-1',
      status: 'CLAIMED',
      scan: {
        create: {
          deviceHash: 'device-abc',
          ip: '203.0.113.10',
          geoHash: 'ezs42',
          claimedAt: new Date(Date.now() - 15 * 60 * 1000),
          staffCode: '1234',
          staffCodeExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          tableId: table.id,
        },
      },
    },
  });

  const recConfirmed = await prisma.recommendation.create({
    data: {
      userId: user.id,
      restaurantId: restaurant.id,
      note: 'Perfect dinner spot',
      referralId: 'ref-confirmed-1',
      status: 'CONFIRMED',
      scan: {
        create: {
          deviceHash: 'device-xyz',
          ip: '203.0.113.11',
          geoHash: 'ezs43',
          claimedAt: new Date(Date.now() - 60 * 60 * 1000),
          confirmedAt: new Date(),
          tableId: table.id,
        },
      },
      rewards: {
        create: [{ userId: user.id, amountCents: 700, status: 'PENDING' }],
      },
    },
  });

  console.log({ user: user.email, restaurant: restaurant.name, recs: [recPosted.id, recClaimed.id, recConfirmed.id] });
}

main().then(()=>prisma.$disconnect()).catch(async e=>{console.error(e); await prisma.$disconnect(); process.exit(1);});
