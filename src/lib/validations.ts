import { z } from "zod";
import { MEDIA_LIMITS } from "./constants";

// Username: 3-30 chars, lowercase letters/numbers/dots/underscores,
// cannot start or end with a dot (docs/01-PRD.md §3)
const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(
    /^[a-z0-9._]+$/,
    "Username may only contain lowercase letters, numbers, dots, and underscores",
  )
  .refine((v) => !v.startsWith(".") && !v.endsWith("."), {
    message: "Username cannot start or end with a dot",
  });

export const signupSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  username: usernameSchema,
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  dateOfBirth: z.string().optional(), // ISO date string
  gender: z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]).optional(),
});

export const loginSchema = z.object({
  identifier: z.string().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
});

export const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  username: usernameSchema.optional(),
  bio: z.string().max(150).optional().nullable(),
  website: z.string().max(100).url("Invalid URL").optional().nullable(),
  location: z.string().max(100).optional().nullable(),
  avatarUrl: z.string().url().optional().nullable(),
  coverUrl: z.string().url().optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z
    .enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"])
    .optional()
    .nullable(),
  isPrivate: z.boolean().optional(),
  showLastSeen: z.boolean().optional(),
  whoCanMessage: z.enum(["EVERYONE", "FOLLOWERS"]).optional(),
  muteAllNotifications: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

export const createPostSchema = z
  .object({
    caption: z.string().max(2200).optional(),
    location: z.string().max(100).optional(),
    media: z
      .array(
        z.object({
          url: z.string().url(),
          type: z.enum(["IMAGE", "VIDEO"]),
          width: z.number().optional(),
          height: z.number().optional(),
          duration: z.number().optional(),
          size: z
            .number()
            .int()
            .positive()
            .max(MEDIA_LIMITS.POST_VIDEO_MAX_BYTES)
            .optional(),
        }),
      )
      .max(10),
    taggedUserIds: z.array(z.string()).optional(),
  })
  .superRefine((value, ctx) => {
    // Per-type caps mirror the client MEDIA_LIMITS (image 10MB, video 100MB).
    for (const [i, item] of value.media.entries()) {
      const max =
        item.type === "VIDEO"
          ? MEDIA_LIMITS.POST_VIDEO_MAX_BYTES
          : MEDIA_LIMITS.POST_IMAGE_MAX_BYTES;
      if (item.size !== undefined && item.size > max) {
        ctx.addIssue({
          code: "custom",
          path: ["media", i, "size"],
          message: `${item.type === "VIDEO" ? "Videos" : "Images"} must be ${Math.round(max / (1024 * 1024))}MB or smaller`,
        });
      }
    }
  });

export const createCommentSchema = z.object({
  body: z.string().min(1).max(2200),
  parentId: z.string().optional(),
});

export const createStorySchema = z.object({
  mediaUrl: z.string().url(),
  mediaType: z.enum(["IMAGE", "VIDEO"]),
  caption: z.string().max(200).optional(),
});

export const createConversationSchema = z.object({
  userId: z.string().min(1),
});

export const createGroupSchema = z.object({
  name: z.string().min(1).max(100),
  memberIds: z.array(z.string()).min(1).max(49), // creator + 49 = 50 max
  photoUrl: z.string().url().optional(),
});

export const messageSendSchema = z
  .object({
    conversationId: z.string().min(1),
    clientTempId: z.string().min(1).max(100),
    type: z
      .enum(["TEXT", "IMAGE", "VIDEO", "FILE", "VOICE", "POST_SHARE"])
      .default("TEXT"),
    body: z.string().max(5000).optional(),
    mediaUrl: z.string().url().optional(),
    mediaName: z.string().max(255).optional(),
    mediaSize: z
      .number()
      .int()
      .positive()
      .max(25 * 1024 * 1024)
      .optional(),
    mediaDuration: z
      .number()
      .int()
      .positive()
      .max(60 * 60)
      .optional(),
    replyToId: z.string().min(1).optional(),
    sharedPostId: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    const hasBody = Boolean(value.body?.trim());
    const hasMedia = Boolean(value.mediaUrl);
    if (value.type === "TEXT" && !hasBody) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Message text is required",
      });
    }
    if (value.type !== "TEXT" && value.type !== "POST_SHARE" && !hasMedia) {
      ctx.addIssue({
        code: "custom",
        path: ["mediaUrl"],
        message: "Media URL is required",
      });
    }
    if (value.type === "POST_SHARE" && !value.sharedPostId) {
      ctx.addIssue({
        code: "custom",
        path: ["sharedPostId"],
        message: "Shared post is required",
      });
    }
    if (
      value.type === "VOICE" &&
      value.mediaSize &&
      value.mediaSize > 5 * 1024 * 1024
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["mediaSize"],
        message: "Voice notes must be 5MB or smaller",
      });
    }
  });

export const messageEditSchema = z.object({
  messageId: z.string().min(1),
  body: z.string().min(1).max(5000),
});

export const updateConversationSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    photoUrl: z.string().url().nullable().optional(),
    isMuted: z.boolean().optional(),
    isPinned: z.boolean().optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "No changes supplied",
  });

export const conversationMemberSchema = z.object({
  userId: z.string().min(1),
});

export const messageReactionSchema = z.object({
  messageId: z.string().min(1),
  emoji: z.string().min(1).max(16),
});

export const messageReadSchema = z.object({
  conversationId: z.string().min(1),
  upToMessageId: z.string().min(1),
});
