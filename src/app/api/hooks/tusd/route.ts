import { prisma } from '@/lib/prisma';
import { enqueueProcessVideo } from '@/lib/queue';
import { sessionFromCookieHeader } from '@/lib/session';

// tusd v2 HTTP hooks (see -hooks-http in docker-compose.yml). Caddy returns
// 404 for /api/hooks/* so only tusd, inside the compose network, reaches this.
type HookRequest = {
  Type: string;
  Event: {
    Upload: {
      ID: string;
      Size: number;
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
  return { RejectUpload: true, HTTPResponse: { StatusCode: statusCode, Body: body } };
}

async function preCreate({ Upload, HTTPRequest }: HookRequest['Event']) {
  const cookie = (HTTPRequest.Header.Cookie ?? HTTPRequest.Header.cookie)?.join('; ');
  const session = sessionFromCookieHeader(cookie);
  if (!session) return reject(401, 'Not signed in');

  const filetype = Upload.MetaData.filetype ?? '';
  if (!filetype.startsWith('video/')) {
    return reject(415, 'Only video files can be uploaded');
  }

  const video = await prisma.video.create({
    data: {
      title: Upload.MetaData.filename?.trim() || 'Untitled video',
      uploaderId: session.userId
    },
    select: { id: true }
  });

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
