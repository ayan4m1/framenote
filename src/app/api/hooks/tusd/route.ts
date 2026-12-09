import { prisma } from '@/lib/prisma';
import { enqueueProcessVideo } from '@/lib/queue';
import { sessionFromCookieHeader } from '@/lib/session';
import { getUploadLimits } from '@/lib/dal/upload-limits';
import { formatBytes } from '@/lib/uploads';

// tusd v2 HTTP hooks (see -hooks-http in docker-compose.yml). Caddy returns
// 404 for /api/hooks/* so only tusd, inside the compose network, reaches this.
type HookRequest = {
  Type: string;
  Event: {
    Upload: {
      ID: string;
      Size: number;
      SizeIsDeferred: boolean;
      MetaData: Record<string, string>;
    };
    HTTPRequest: { Header: Record<string, string[]> };
  };
};

type HookResponse = {
  HTTPResponse?: { StatusCode: number; Body?: string };
  RejectUpload?: boolean;
  ChangeFileInfo?: { ID?: string };
};

function reject(statusCode: number, body: string): HookResponse {
  return {
    RejectUpload: true,
    HTTPResponse: { StatusCode: statusCode, Body: body }
  };
}

async function preCreate({ Upload, HTTPRequest }: HookRequest['Event']) {
  const cookie = (HTTPRequest.Header.Cookie ?? HTTPRequest.Header.cookie)?.join(
    '; '
  );
  const session = sessionFromCookieHeader(cookie);
  if (!session) return reject(401, 'Not signed in');

  const filetype = Upload.MetaData.filetype ?? '';
  if (!filetype.startsWith('video/')) {
    return reject(415, 'Only video files can be uploaded');
  }

  // The quota check needs the final size up front.
  if (Upload.SizeIsDeferred) return reject(411, 'Upload size is required');

  // tusd's -max-size is only a ceiling; group overrides may set a lower one.
  const { perFile, total: limit } = await getUploadLimits(session.userId);
  if (Upload.Size > perFile) {
    return reject(413, `Files can be at most ${formatBytes(perFile)}`);
  }

  const video = await prisma.$transaction(async (tx) => {
    // Lock the user's row so concurrent uploads can't both pass the check.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${session.userId} FOR UPDATE`;
    const { _sum } = await tx.video.aggregate({
      where: { uploaderId: session.userId },
      _sum: { sizeBytes: true }
    });
    const used = Number(_sum.sizeBytes ?? 0);
    if (used + Upload.Size > limit) return null;
    return tx.video.create({
      data: {
        title: Upload.MetaData.filename?.trim() || 'Untitled video',
        sizeBytes: Upload.Size,
        uploaderId: session.userId
      },
      select: { id: true }
    });
  });
  if (!video) {
    return reject(
      413,
      `Not enough upload space: you can store up to ${formatBytes(limit)} of videos. Delete some to free up space.`
    );
  }

  // The tus upload ID becomes the video ID, so the uploaded file lands at
  // UPLOAD_DIR/<videoId> and the client can link straight to the video.
  return { ChangeFileInfo: { ID: video.id } } satisfies HookResponse;
}

async function postFinish({ Upload }: HookRequest['Event']) {
  const { count } = await prisma.video.updateMany({
    where: { id: Upload.ID, status: 'UPLOADING' },
    data: { status: 'PROCESSING' }
  });
  if (count > 0) await enqueueProcessVideo({ videoId: Upload.ID });
  return {} satisfies HookResponse;
}

export async function POST(request: Request) {
  const hook = (await request.json()) as HookRequest;
  switch (hook.Type) {
    case 'pre-create':
      return Response.json(await preCreate(hook.Event));
    case 'post-finish':
      return Response.json(await postFinish(hook.Event));
    default:
      return Response.json({});
  }
}
