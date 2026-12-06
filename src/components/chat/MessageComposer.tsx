"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Camera,
  File as FileIcon,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Textarea } from "@/src/components/ui/textarea";
import {
  useSocket,
  sendChatMessage,
  type SendMessageInput,
} from "@/src/hooks/useSocket";
import { SOCKET_EVENTS, MEDIA_LIMITS } from "@/src/lib/constants";
import { uploadToCloudinary } from "@/src/lib/upload";
import { formatBytes } from "@/src/components/chat/chat-utils";
import { cn } from "@/src/lib/utils";
import type { MessageDTO, SendableMessageType } from "@/src/types";

interface PendingAttachment {
  type: Exclude<SendableMessageType, "TEXT" | "POST_SHARE">;
  mediaUrl: string;
  mediaName: string;
  mediaSize: number;
  mediaDuration?: number;
  previewUrl?: string;
}

interface MessageComposerProps {
  conversationId: string;
  replyTo: MessageDTO | null;
  onCancelReply: () => void;
  onSent?: () => void;
}

const EMOJIS = ["😀", "😂", "🥰", "😍", "😊", "👍", "🙏", "🎉", "❤️", "🔥"];
const FILE_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,audio/*";

export function MessageComposer({
  conversationId,
  replyTo,
  onCancelReply,
  onSent,
}: MessageComposerProps) {
  const { socket } = useSocket();
  const { data: session } = useSession();
  const viewerId = session?.user?.id ?? "";
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [slideOffset, setSlideOffset] = useState(0);
  const [showEmojis, setShowEmojis] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingRef = useRef(0);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const recordingPressRef = useRef(false);
  const recordingCancelledRef = useRef(false);
  const recordingStartXRef = useRef(0);

  const releaseAttachment = useCallback(() => {
    setAttachment((current) => {
      if (current?.previewUrl) {
        URL.revokeObjectURL(current.previewUrl);
        objectUrlsRef.current.delete(current.previewUrl);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingCancelledRef.current = true;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function stopTyping() {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;
    socket?.emit(SOCKET_EVENTS.TYPING_STOP, { conversationId });
  }

  function handleTextChange(value: string) {
    setText(value);
    if (!socket?.connected) return;
    const now = Date.now();
    if (value.trim() && now - lastTypingRef.current > 1000) {
      lastTypingRef.current = now;
      socket.emit(SOCKET_EVENTS.TYPING_START, { conversationId });
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(stopTyping, 3000);
  }

  async function uploadFile(
    file: File,
    forcedType?: PendingAttachment["type"],
  ): Promise<PendingAttachment | null> {
    const isAudio = file.type.startsWith("audio/") || forcedType === "VOICE";
    const maxBytes = isAudio
      ? MEDIA_LIMITS.VOICE_NOTE_MAX_BYTES
      : MEDIA_LIMITS.CHAT_FILE_MAX_BYTES;
    if (file.size > maxBytes) {
      toast.error(
        isAudio
          ? "Voice notes must be 5MB or smaller."
          : "Chat attachments must be 25MB or smaller.",
      );
      return null;
    }
    setUploading(true);
    setProgress(0);
    try {
      const uploaded = await uploadToCloudinary(file, "chat", setProgress);
      const type =
        forcedType ??
        (file.type.startsWith("image/")
          ? "IMAGE"
          : file.type.startsWith("video/")
            ? "VIDEO"
            : isAudio
              ? "VOICE"
              : "FILE");
      const previewUrl =
        type === "IMAGE" || type === "VIDEO"
          ? URL.createObjectURL(file)
          : undefined;
      if (previewUrl) objectUrlsRef.current.add(previewUrl);
      const pending: PendingAttachment = {
        type,
        mediaUrl: uploaded.url,
        mediaName: file.name,
        mediaSize: file.size,
        mediaDuration: uploaded.duration,
        previewUrl,
      };
      setAttachment(pending);
      return pending;
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Upload failed.");
      return null;
    } finally {
      setUploading(false);
    }
  }

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    releaseAttachment();
    void uploadFile(file);
  }

  function clearFileInputs() {
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (documentInputRef.current) documentInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function cancelRecording() {
    recordingPressRef.current = false;
    recordingCancelledRef.current = true;
    setSlideOffset(0);
    stopRecording();
    if (recorderRef.current?.state === "inactive") {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }

  function finishRecording(send: boolean) {
    if (!recordingPressRef.current) return;
    recordingPressRef.current = false;
    recordingCancelledRef.current = !send;
    setSlideOffset(0);
    if (send && recorderRef.current?.state !== "recording") {
      // Permission may still be pending after a quick tap. Let recording start
      // normally; the visible Stop button remains available as a fallback.
      recordingCancelledRef.current = false;
      return;
    }
    stopRecording();
  }

  async function startRecording() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (recordingCancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "";
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
        setRecording(false);
        setSlideOffset(0);
        if (recordingCancelledRef.current) return;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size === 0) return;
        const extension = blob.type.includes("mp4") ? "m4a" : "webm";
        const file = new File([blob], `voice-note.${extension}`, {
          type: blob.type,
        });
        void uploadFile(file, "VOICE").then((uploaded) => {
          if (!uploaded || recordingCancelledRef.current) {
            if (uploaded) releaseAttachment();
            return;
          }
          releaseAttachment();
          void sendMessage(uploaded);
        });
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setRecording(true);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((seconds) => Math.min(seconds + 1, 300));
      }, 1000);
    } catch {
      recordingCancelledRef.current = true;
      toast.error("Microphone access is required to record a voice note.");
    }
  }

  function beginRecordingPress(clientX: number) {
    if (uploading || sending || recording) return;
    recordingPressRef.current = true;
    recordingCancelledRef.current = false;
    recordingStartXRef.current = clientX;
    setSlideOffset(0);
    void startRecording();
  }

  useEffect(() => {
    if (recording && recordingSeconds >= 300) stopRecording();
  }, [recording, recordingSeconds]);

  async function sendMessage(attachmentOverride?: PendingAttachment) {
    const body = text.trim();
    const outgoingAttachment = attachmentOverride ?? attachment;
    if (
      (!body && !outgoingAttachment) ||
      uploading ||
      sending ||
      recording
    ) {
      return;
    }
    setSending(true);
    stopTyping();
    setShowEmojis(false);
    const input: SendMessageInput = {
      conversationId,
      clientTempId: crypto.randomUUID(),
      type: outgoingAttachment?.type ?? "TEXT",
      body: body || undefined,
      mediaUrl: outgoingAttachment?.mediaUrl,
      mediaName: outgoingAttachment?.mediaName,
      mediaSize: outgoingAttachment?.mediaSize,
      mediaDuration: outgoingAttachment?.mediaDuration,
      replyToId: replyTo?.id,
    };
    try {
      const result = await sendChatMessage(input);
      if (result.status === "failed") {
        toast.error("Message could not be sent.");
        return;
      }
      setText("");
      releaseAttachment();
      onCancelReply();
      onSent?.();
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    } finally {
      setSending(false);
    }
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? text.length;
    const end = textarea?.selectionEnd ?? text.length;
    const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`;
    handleTextChange(next);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  const hasContent = Boolean(text.trim() || attachment);

  return (
    <div className="border-border bg-background relative border-t px-3 py-3 sm:px-4">
      {replyTo && (
        <div className="bg-muted mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-xs">
          <div className="border-primary min-w-0 flex-1 border-l-2 pl-2">
            <p className="font-medium">
              Replying to{" "}
              {replyTo.senderId === viewerId ? "yourself" : "message"}
            </p>
            <p className="text-muted-foreground truncate">
              {replyTo.body || "Attachment"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onCancelReply}
            aria-label="Cancel reply"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {attachment && (
        <div className="border-border mb-2 flex items-center gap-3 rounded-lg border p-2">
          {attachment.previewUrl && attachment.type === "IMAGE" ? (
            // Local object URLs are intentionally rendered without Next optimization.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={attachment.previewUrl}
              alt="Attachment preview"
              className="size-12 rounded object-cover"
            />
          ) : attachment.previewUrl && attachment.type === "VIDEO" ? (
            <video
              src={attachment.previewUrl}
              className="size-12 rounded object-cover"
              muted
            />
          ) : (
            <FileIcon className="text-muted-foreground size-6" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">
              {attachment.mediaName}
            </p>
            <p className="text-muted-foreground text-[11px]">
              {formatBytes(attachment.mediaSize)} · Ready to send
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={releaseAttachment}
            aria-label="Remove attachment"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {uploading && (
        <div className="text-muted-foreground mb-2 flex items-center gap-2 text-xs">
          <Loader2 className="size-3.5 animate-spin" /> Uploading {progress}%
          <div className="bg-muted h-1 flex-1 overflow-hidden rounded-full">
            <div
              className="bg-primary h-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {recording && (
        <div className="bg-destructive/10 text-destructive mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <span className="bg-destructive size-2 animate-pulse rounded-full" />
          <span className="min-w-20">
            {Math.floor(recordingSeconds / 60)}:
            {String(recordingSeconds % 60).padStart(2, "0")}
          </span>
          <span className="hidden flex-1 text-xs sm:block">
            {slideOffset < -20 ? "Release to cancel" : "Slide left to cancel"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={cancelRecording}
            aria-label="Cancel voice recording"
          >
            <X className="size-4" />
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="min-h-11"
            onClick={() => {
              recordingPressRef.current = false;
              recordingCancelledRef.current = false;
              stopRecording();
            }}
          >
            <Square className="size-3" /> Stop
          </Button>
        </div>
      )}

      {showEmojis && (
        <div className="border-border bg-popover absolute bottom-full left-3 z-20 mb-2 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1 rounded-xl border p-2 shadow-md sm:left-4">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => insertEmoji(emoji)}
              className="hover:bg-accent flex size-11 items-center justify-center rounded-lg text-xl"
              aria-label={`Insert ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept="image/*,video/*"
          onChange={(event) => {
            handleFiles(event.target.files);
            clearFileInputs();
          }}
          aria-label="Choose photo or video"
        />
        <input
          ref={documentInputRef}
          type="file"
          className="hidden"
          accept={FILE_ACCEPT}
          onChange={(event) => {
            handleFiles(event.target.files);
            clearFileInputs();
          }}
          aria-label="Choose file"
        />
        <input
          ref={cameraInputRef}
          type="file"
          className="hidden"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            handleFiles(event.target.files);
            clearFileInputs();
          }}
          aria-label="Take photo"
        />

        {!text.trim() && !attachment && !recording && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={uploading || sending}
                  aria-label="Attach file"
                />
              }
            >
              <Paperclip className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              <DropdownMenuItem
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon className="size-4" /> Photo or video
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => documentInputRef.current?.click()}
              >
                <FileIcon className="size-4" /> File
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera className="size-4" /> Camera
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {!recording && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowEmojis((value) => !value)}
            disabled={uploading || sending}
            aria-label="Choose emoji"
          >
            <Smile className="size-5" />
          </Button>
        )}

        {!hasContent && !recording ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              "touch-none select-none",
              slideOffset < 0 && "translate-x-1",
            )}
            style={
              slideOffset < 0
                ? { transform: `translateX(${slideOffset}px)` }
                : undefined
            }
            disabled={uploading || sending}
            aria-label="Hold to record voice note"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              beginRecordingPress(event.clientX);
            }}
            onPointerMove={(event) => {
              if (!recordingPressRef.current) return;
              const offset = Math.min(
                0,
                event.clientX - recordingStartXRef.current,
              );
              setSlideOffset(offset);
              if (offset < -80) finishRecording(false);
            }}
            onPointerUp={() => finishRecording(true)}
            onPointerCancel={() => finishRecording(false)}
            onLostPointerCapture={() => finishRecording(true)}
            onKeyDown={(event) => {
              if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                event.preventDefault();
                beginRecordingPress(0);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                finishRecording(true);
              }
            }}
            onBlur={() => finishRecording(true)}
          >
            <Mic className="size-5" />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            onClick={() => void sendMessage()}
            disabled={!hasContent || uploading || sending || recording}
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        )}

        <Textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => {
            handleTextChange(event.target.value);
            event.target.style.height = "auto";
            event.target.style.height = `${Math.min(event.target.scrollHeight, 140)}px`;
          }}
          onKeyDown={(event) => {
            const desktop =
              typeof window !== "undefined" &&
              window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            if (
              desktop &&
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void sendMessage();
            }
          }}
          onBlur={stopTyping}
          placeholder={recording ? "Recording voice note…" : "Write a message"}
          rows={1}
          maxLength={5000}
          readOnly={recording}
          className="max-h-36 min-h-9 flex-1 resize-none py-2"
          aria-label="Message"
        />
      </div>
    </div>
  );
}
