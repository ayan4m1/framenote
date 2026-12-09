import 'server-only';
import { prisma } from '@/lib/prisma';
import { maxUploadSize, maxUserUploadSize } from '@/lib/uploads';

// The user's groups override the env defaults; with several groups the
// largest override wins. _max skips groups that leave a limit null.
export async function getUploadLimits(userId: number) {
  const { _max } = await prisma.userGroup.aggregate({
    where: { users: { some: { id: userId } } },
    _max: { maxUploadSize: true, maxTotalUploadSize: true }
  });
  return {
    perFile:
      _max.maxUploadSize === null
        ? maxUploadSize()
        : Number(_max.maxUploadSize),
    total:
      _max.maxTotalUploadSize === null
        ? maxUserUploadSize()
        : Number(_max.maxTotalUploadSize)
  };
}
