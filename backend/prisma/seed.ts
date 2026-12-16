import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
     // Default ticket tiers available when the application starts.
  const tiers = [
    { id: 'VIP', name: 'VIP', priceUsd: 100, totalQuantity: 50, availableQuantity: 50 },
    { id: 'FRONT_ROW', name: 'Front Row', priceUsd: 50, totalQuantity: 100, availableQuantity: 100 },
    { id: 'GA', name: 'General Admission', priceUsd: 10, totalQuantity: 500, availableQuantity: 500 },
  ];

  // Create missing tiers without overwriting existing inventory.
  for (const tier of tiers) {
    await prisma.ticketTier.upsert({
      where: { id: tier.id },
      update: {},
      create: tier,
    });
  }

  console.log('Seeded ticket tiers: VIP ($100), Front Row ($50), GA ($10)');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });