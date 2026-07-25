/**
 * Opis: Skrypt CLI tworzący/aktualizujący konto administratora.
 * Użycie: npm run admin:create -- <email> <haslo> ["Imię Nazwisko"]
 */
import 'dotenv/config';
import { prisma } from '../core/database/client.js';
import { hashPassword } from '../core/auth/password.js';

async function main() {
  const [, , email, password, fullName] = process.argv;
  if (!email || !password) {
    console.error('Użycie: npm run admin:create -- <email> <haslo> ["Imię Nazwisko"]');
    process.exit(1);
  }

  const hashed = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { email },
    update: { password: hashed, role: 'ADMIN', isActive: true },
    create: { email, password: hashed, fullName: fullName || 'Administrator', role: 'ADMIN' },
  });

  console.log(`✅ Administrator gotowy: ${user.email} (id: ${user.id})`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
