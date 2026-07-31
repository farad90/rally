// Roadmap V2 C1 (Admin Web Panel v1, Phase A) — the ONLY way to create a
// platform admin. There is no self-service grant path (unlike coach's
// activate() endpoint) and no API route that can set isPlatformAdmin —
// deliberately, since this flag gates the entire admin surface. Run with
// direct DB access: `npm run admin:grant -- <userId>`.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('Usage: npm run admin:grant -- <userId>');
    process.exitCode = 1;
    return;
  }
  const user = await prisma.user.update({
    where: { id: userId },
    data: { isPlatformAdmin: true },
    select: { id: true, name: true, isPlatformAdmin: true },
  });
  console.log(
    `Granted platform admin to "${user.name}" (${user.id}). isPlatformAdmin=${user.isPlatformAdmin}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
