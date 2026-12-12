"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCheck, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { client, orpc } from "@/utils/orpc";

/**
 * Follower count and Follow button for a wholesaler's store (client review
 * 2026-12-12): retailers and other wholesalers may follow; consumers,
 * signed-out visitors and the wholesaler itself see only the count.
 */
export function WarehouseFollowButton({
  warehouseId,
  className,
}: {
  warehouseId: string;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const statusOptions = orpc.warehouseFollow.status.queryOptions({
    input: { warehouseId },
  });
  const { data: status } = useQuery(statusOptions);

  const toggle = useMutation({
    mutationFn: (follow: boolean) =>
      follow
        ? client.warehouseFollow.follow({ warehouseId })
        : client.warehouseFollow.unfollow({ warehouseId }),
    onSuccess: (result) => {
      queryClient.setQueryData(statusOptions.queryKey, (current) =>
        current
          ? {
              ...current,
              following: result.following,
              followerCount: result.followerCount,
            }
          : current,
      );
      queryClient.invalidateQueries({
        queryKey: orpc.warehouseFollow.following.key(),
      });
      toast.success(result.following ? "Following" : "Unfollowed");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Try again"),
  });

  if (!status) return null;
  const followers = status.followerCount;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="flex items-center gap-1.5 text-sm text-zinc-500">
        <Users className="size-4 text-zinc-400" />
        <span className="font-medium text-zinc-800 tabular-nums">
          {followers.toLocaleString("en-IN")}
        </span>
        {followers === 1 ? "follower" : "followers"}
      </span>
      {status.canFollow ? (
        <Button
          size="sm"
          variant={status.following ? "default" : "outline"}
          disabled={toggle.isPending}
          onClick={() => toggle.mutate(!status.following)}
          aria-pressed={status.following}
        >
          {toggle.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : status.following ? (
            <UserCheck className="size-4" />
          ) : (
            <UserPlus className="size-4" />
          )}
          {status.following ? "Following" : "Follow"}
        </Button>
      ) : null}
    </div>
  );
}
