"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import { apiPost } from "@/src/lib/api";

type ReportTargetType = "POST" | "USER" | "MESSAGE" | "COMMENT";

interface ReportDialogProps {
  targetType: ReportTargetType;
  targetId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const REASONS = [
  "Spam",
  "Nudity or sexual content",
  "Hate speech",
  "Violence",
  "Harassment",
  "False information",
  "Something else",
] as const;

export function ReportDialog({
  targetType,
  targetId,
  open,
  onOpenChange,
}: ReportDialogProps) {
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(open);

  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (open) {
      setReason("");
      setDetails("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setSubmitting(true);
    try {
      await apiPost<{ ok: boolean }>("/api/reports", {
        targetType,
        targetId,
        reason,
        details: details.trim() || undefined,
      });
      toast.success(
        "Report submitted. Thanks for helping keep the community safe.",
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit report",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Report</DialogTitle>
            <DialogDescription>
              Why are you reporting this? Your report is anonymous.
            </DialogDescription>
          </DialogHeader>

          <div
            role="radiogroup"
            aria-label="Report reason"
            className="flex flex-col gap-0.5 py-3"
          >
            {REASONS.map((r) => (
              <Label
                key={r}
                className="hover:bg-muted cursor-pointer gap-3 rounded-md px-2 py-2 font-normal"
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-primary size-4"
                />
                <span className="text-sm">{r}</span>
              </Label>
            ))}
          </div>

          <Textarea
            placeholder="Add more details (optional)"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={500}
            rows={3}
            className="resize-none"
          />

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!reason || submitting}>
              {submitting ? "Submitting…" : "Submit report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
