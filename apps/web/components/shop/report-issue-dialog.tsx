"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { client } from "@/utils/orpc";

/** The "Report an issue" button of an order page, with its form. */
export function ReportIssueDialog({
  orderId,
  orderNumber,
  className,
  label = "Report an issue",
}: {
  orderId: number;
  orderNumber: string;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState<"delivery" | "payment" | "product">(
    "delivery",
  );
  const [priority, setPriority] = useState<"medium" | "high" | "critical">(
    "medium",
  );
  const [description, setDescription] = useState("");
  const [comment, setComment] = useState("");

  const handleSubmit = async () => {
    if (description.length < 10) {
      toast.error("Description must be at least 10 characters");
      return;
    }
    setLoading(true);
    try {
      await client.userComplaint.create({
        orderId: orderId,
        type,
        priority,
        description,
        userComment: comment || undefined,
      });
      toast.success("Your issue was submitted. Our team will investigate it.");
      setOpen(false);
      setDescription("");
      setComment("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit the issue",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className={cn("h-11 w-full gap-2", className)}>
          <AlertTriangle className="h-4 w-4" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Report an issue</DialogTitle>
          <DialogDescription>
            Tell us what happened with order {orderNumber}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="complaint-type">Issue type</Label>
              <Select
                value={type}
                onValueChange={(value) => setType(value as typeof type)}
              >
                <SelectTrigger id="complaint-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="delivery">Delivery</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="product">Product</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="complaint-priority">Priority</Label>
              <Select
                value={priority}
                onValueChange={(value) => setPriority(value as typeof priority)}
              >
                <SelectTrigger id="complaint-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="complaint-description">What happened?</Label>
            <Textarea
              id="complaint-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              placeholder="Describe the issue in at least 10 characters"
            />
            <p className="text-xs text-slate-500">
              {description.length}/5000 characters
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="complaint-comment">
              Additional comment (optional)
            </Label>
            <Textarea
              id="complaint-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={loading || description.length < 10}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit
            issue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
