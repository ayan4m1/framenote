import 'server-only';
import { prisma } from '@/lib/prisma';
import { uploadLimits } from '@/lib/storage';

export function getUploadLimits(userId: number) {
  return uploadLimits(prisma, userId);
}
