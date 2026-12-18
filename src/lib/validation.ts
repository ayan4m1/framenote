import { z } from 'zod';

const unit = z.number().min(0).max(1);

export const annotationNote = z
  .string()
  .trim()
  .min(1, 'Note can’t be empty.')
  .max(2000, 'Note must be 2000 characters or fewer.');

export const annotationColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, 'Color must be a hex value like #1e40af.')
  .transform((hex) => hex.toLowerCase());

const annotationMs = z.number().int().min(0);

// startMs and endMs come together so the end can be checked against the start,
// and the box fields come together so it can be checked against the frame.
export const annotationPatch = z
  .object({
    note: annotationNote,
    color: annotationColor,
    startMs: annotationMs,
    endMs: annotationMs.nullable(),
    x: unit,
    y: unit,
    width: unit,
    height: unit
  })
  .partial()
  .refine((p) => (p.startMs === undefined) === (p.endMs === undefined), {
    message: 'Start and end must be set together'
  })
  .refine(
    (p) => p.endMs == null || p.startMs === undefined || p.endMs >= p.startMs,
    {
      message: 'End must be after start',
      path: ['endMs']
    }
  )
  .refine(
    (p) => {
      const set = [p.x, p.y, p.width, p.height].filter((n) => n !== undefined);
      return set.length === 0 || set.length === 4;
    },
    { message: 'Box position and size must be set together' }
  )
  .refine(
    (p) =>
      p.x === undefined ||
      (p.x + p.width! <= 1.0001 && p.y! + p.height! <= 1.0001),
    { message: 'Box must be inside the frame' }
  );

export const annotationInput = z
  .object({
    startMs: annotationMs,
    endMs: annotationMs.nullable(),
    // Box position/size as fractions of the video frame (0..1), so they hold
    // at any render size.
    x: unit,
    y: unit,
    width: unit,
    height: unit,
    note: annotationNote,
    color: annotationColor
  })
  .refine((a) => a.endMs === null || a.endMs >= a.startMs, {
    message: 'End must be after start',
    path: ['endMs']
  })
  .refine((a) => a.x + a.width <= 1.0001 && a.y + a.height <= 1.0001, {
    message: 'Box must be inside the frame'
  });

export type AnnotationInput = z.infer<typeof annotationInput>;

// A drawn annotation's fields; the PNG travels alongside (see
// src/lib/drawings.ts).
export const drawingInput = z
  .object({
    startMs: annotationMs,
    endMs: annotationMs.nullable(),
    color: annotationColor
  })
  .refine((d) => d.endMs === null || d.endMs >= d.startMs, {
    message: 'End must be after start',
    path: ['endMs']
  });

export type DrawingInput = z.infer<typeof drawingInput>;

// Where playback stops, in ms from the start of the video.
export const pausePointMs = z.number().int().min(0);

// Playback speed limits for a time scaling range.
export const TIME_RESCALE_MIN = 0.25;
export const TIME_RESCALE_MAX = 4;

export const timeRescaleInput = z
  .object({
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    factor: z.number().min(TIME_RESCALE_MIN).max(TIME_RESCALE_MAX)
  })
  .refine((r) => r.endMs > r.startMs, {
    message: 'End must be after start',
    path: ['endMs']
  });

// What a clip export applies on top of trimming. Stored as VideoClip.options.
export const clipOptions = z.object({
  burnAnnotations: z.boolean(),
  applyRescales: z.boolean(),
  includePausePoints: z.boolean()
});

export type ClipOptions = z.infer<typeof clipOptions>;

export const clipInput = z
  .object({
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    options: clipOptions
  })
  .refine((c) => c.endMs > c.startMs, {
    message: 'End must be after start',
    path: ['endMs']
  });

export type ClipInput = z.infer<typeof clipInput>;

export const emailInput = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.'));

// bcrypt only looks at the first 72 bytes, so longer passwords would be
// silently truncated; reject them instead.
export const passwordInput = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    'Password must be 72 bytes or fewer.'
  );

const userName = z
  .string()
  .trim()
  .max(100, 'Name must be 100 characters or fewer.');

export const newUserInput = z.object({
  email: emailInput,
  name: userName.optional().transform((name) => name || null),
  password: passwordInput
});

// A blank name clears it, so the user is shown by email.
export const userNameInput = userName.transform((name) => name || null);

export type NewUserInput = z.input<typeof newUserInput>;

export const userRoleInput = z.enum(['USER', 'ADMIN'], 'Choose a valid role.');

export const videoTitle = z
  .string()
  .trim()
  .min(1, 'Title can’t be empty.')
  .max(200, 'Title must be 200 characters or fewer.');

export const shareLinkExpiry = z.enum(['never', '1d', '7d', '30d']);
export type ShareLinkExpiry = z.infer<typeof shareLinkExpiry>;

export const commentBody = z
  .string()
  .trim()
  .min(1, 'Comment can’t be empty.')
  .max(2000, 'Comment must be 2000 characters or fewer.');

export const commentInput = z.object({
  atMs: z.number().int().min(0),
  body: commentBody
});

export type CommentInput = z.infer<typeof commentInput>;

// What a share-link guest signs their comments with.
export const guestName = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(60, 'Name must be 60 characters or fewer.');

const groupName = z
  .string()
  .trim()
  .min(1, 'Name can’t be empty.')
  .max(100, 'Name must be 100 characters or fewer.');

export const userGroupInput = z.object({ name: groupName });

export type UserGroupInput = z.input<typeof userGroupInput>;

// Limit group upload limits are entered in MB (up to 1 PB, so the byte count
// stays a safe integer); null inherits the application default.
const groupLimitMb = z
  .number()
  .positive('Limits must be greater than zero.')
  .max(1000 ** 3, 'Limits must be 1 PB or less.')
  .nullable();

export const limitGroupInput = z.object({
  name: groupName,
  maxUploadSizeMb: groupLimitMb,
  maxTotalUploadSizeMb: groupLimitMb
});

export type LimitGroupInput = z.input<typeof limitGroupInput>;

export const groupId = z.number().int().positive();

export const tagName = z
  .string()
  .trim()
  .min(1, 'Tag can’t be empty.')
  .max(40, 'Tags must be 40 characters or fewer.');

export const tagId = z.number().int().positive();

// Video ids sent by the library's bulk actions.
export const videoIds = z
  .array(z.string().min(1).max(64))
  .min(1, 'Select at least one video.')
  .max(500, 'Select at most 500 videos.');

export const LIBRARY_SORTS = [
  'newest',
  'oldest',
  'title',
  'duration',
  'size'
] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

// The library's URL search params. Anything malformed falls back to the
// default rather than erroring, since these come from hand-editable URLs.
export const LIBRARY_VIEWS = ['mine', 'shared'] as const;
export type LibraryView = (typeof LIBRARY_VIEWS)[number];

// Optional status filter for the library and admin videos page.
const videoStatusFilter = z
  .enum(['UPLOADING', 'PROCESSING', 'READY', 'FAILED'])
  .optional()
  .catch(undefined);

export const libraryQuery = z.object({
  view: z.enum(LIBRARY_VIEWS).catch('mine').default('mine'),
  q: z.string().trim().max(200).catch('').default(''),
  sort: z.enum(LIBRARY_SORTS).catch('newest').default('newest'),
  status: videoStatusFilter,
  tag: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) =>
      [value ?? []]
        .flat()
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0)
    )
    .catch([])
});

export type LibraryQuery = z.infer<typeof libraryQuery>;

// The admin videos page's URL search params: title, owner (name or email)
// and status filters, and a 1-based page. Malformed values fall back like libraryQuery.
export const adminVideoQuery = z.object({
  q: z.string().trim().max(200).catch('').default(''),
  owner: z.string().trim().max(200).catch('').default(''),
  status: videoStatusFilter,
  page: z.coerce.number().int().min(1).catch(1).default(1)
});

export type AdminVideoQuery = z.infer<typeof adminVideoQuery>;
