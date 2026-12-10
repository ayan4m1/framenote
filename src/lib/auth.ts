import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import type { UserRole } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';

export type CurrentUser = {
  id: number;
  email: string;
  name: string | null;
  role: UserRole;
};

// Deduplicated per request; reading cookies makes callers dynamic, so render
// them behind <Suspense>.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session) {
    return null;
  }
  return prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, name: true, role: true }
  });
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}

// Non-admins get a 404, so admin pages don't reveal that they exist.
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== 'ADMIN') {
    notFound();
  }
  return user;
}
