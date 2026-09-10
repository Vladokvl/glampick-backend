import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';
import { Role, SubscriptionTier } from '../src/generated/prisma/enums';

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL || 'admin@glampick.com';
  const password = process.env.SUPER_ADMIN_PASSWORD || 'AdminSuperPassword123!';
  const name = process.env.SUPER_ADMIN_NAME || 'Super Administrator';

  console.log('Starting seed for Super Admin: ' + email);
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      role: Role.SUPER_ADMIN,
      subscriptionTier: SubscriptionTier.EXTENDED,
      name,
    },
    create: {
      email,
      passwordHash,
      name,
      role: Role.SUPER_ADMIN,
      subscriptionTier: SubscriptionTier.EXTENDED,
    },
  });

  console.log('Super Admin ID: ' + admin.id);
  console.log('Super Admin email: ' + admin.email);
  console.log('Super Admin role: ' + admin.role);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
