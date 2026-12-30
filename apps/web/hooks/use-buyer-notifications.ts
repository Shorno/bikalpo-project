"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { orpc } from "@/utils/orpc";
import { useSocket } from "./use-open-order-socket";

/**
 * The signed-in consumer's notifications. The server says when they changed;
 * the slow check covers a connection that was lost for a while.
 */
export function useBuyerNotifications() {
  const queryClient = useQueryClient();
  const { socket, isConnected } = useSocket();
  const options = orpc.buyerNotification.list.queryOptions({
    refetchInterval: 60_000,
    retry: 1,
  });
  const { queryKey } = options;
  const query = useQuery(options);

  useEffect(() => {
    if (!isConnected) return;
    const refresh = () =>
      void queryClient.invalidateQueries({
        queryKey: orpc.buyerNotification.list.key(),
      });
    refresh();
    socket.on("notifications:changed", refresh);
    return () => {
      socket.off("notifications:changed", refresh);
    };
  }, [isConnected, queryClient, socket]);

  const { mutate } = useMutation(
    orpc.buyerNotification.markRead.mutationOptions({
      onMutate: ({ upToId }) =>
        queryClient.setQueryData(queryKey, (data) =>
          data
            ? {
                unread: data.items.filter(
                  (item) => !item.isRead && item.id > upToId,
                ).length,
                items: data.items.map((item) =>
                  item.id <= upToId ? { ...item, isRead: true } : item,
                ),
              }
            : data,
        ),
    }),
  );

  return { query, markRead: (upToId: number) => mutate({ upToId }) };
}
