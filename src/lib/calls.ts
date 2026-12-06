import type { Prisma } from "@prisma/client";
import { postAuthorSelect, serializeAuthor } from "@/src/lib/posts";
import type { CallDTO, CallStatus, CallType } from "@/src/types";

// Shared Prisma selection + DTO serialization for calls (docs/05, docs/07).

export const callInclude = {
  caller: { select: postAuthorSelect },
  callee: { select: postAuthorSelect },
} satisfies Prisma.CallInclude;

type CallWithUsers = Prisma.CallGetPayload<{ include: typeof callInclude }>;

export function serializeCall(call: CallWithUsers): CallDTO {
  return {
    id: call.id,
    conversationId: call.conversationId,
    caller: serializeAuthor(call.caller),
    callee: serializeAuthor(call.callee),
    type: call.type as CallType,
    status: call.status as CallStatus,
    startedAt: call.startedAt ? call.startedAt.toISOString() : null,
    endedAt: call.endedAt ? call.endedAt.toISOString() : null,
    durationSec: call.durationSec,
    createdAt: call.createdAt.toISOString(),
  };
}
