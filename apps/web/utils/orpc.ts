import type { AppRouterClient } from "@bikalpo-project/api/routers/index";

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiBaseUrl } from "@/lib/api-base-url";
import { shouldLogRpcResponseAsError } from "@/lib/orpc-error-logging";

const queryCache = new QueryCache({
  onError: (error, query) => {
    // Some pages show the error themselves.
    if (typeof window !== "undefined" && !query.meta?.ownError) {
      toast.error(`Error: ${error.message}`, {
        id: `query-error-${query.queryHash}`,
        action: {
          label: "retry",
          onClick: () => {
            void queryClient.invalidateQueries({
              queryKey: query.queryKey,
              exact: true,
            });
          },
        },
      });
    }
  },
});

export const queryClient = new QueryClient({
  queryCache,
});

export const link = new RPCLink({
  url: `${getApiBaseUrl()}/rpc`,
  async fetch(request, init, _options, path) {
    const requestInfo = {
      method: request.method,
      url: request.url,
      path: path.join("."),
    };

    try {
      const response = await fetch(request, {
        ...init,
        credentials: "include",
      });
      if (!response.ok && shouldLogRpcResponseAsError(response.status)) {
        const errText = await response.clone().text();
        const isContextCreationFailure = errText.includes(
          "Context creation failed",
        );
        if (!isContextCreationFailure) {
          console.error("orpc response error", {
            ...requestInfo,
            status: response.status,
            body: errText.substring(0, 500),
          });
        }
      }
      return response;
    } catch (error: any) {
      // Ignore abort errors — caused by React Strict Mode double-mount or navigation cancellation
      if (error?.name === "AbortError" || error instanceof DOMException) {
        throw error;
      }
      console.error("orpc fetch failed", { ...requestInfo, error });
      if (error?.cause?.code === "ECONNREFUSED") {
        // During build / prerender when backend is not available, return a graceful 503.
        return new Response(null, {
          status: 503,
          statusText: "Backend unavailable",
        });
      }
      throw error;
    }
  },
  headers: async () => {
    // Forward cookies on the server so server-component orpc calls are authenticated
    if (typeof window === "undefined") {
      try {
        const { headers: nextHeaders } = await import("next/headers");
        const headerStore = await nextHeaders();
        const cookie = headerStore.get("cookie");
        if (cookie) return { cookie };
      } catch {
        /* client-side or build-time */
      }
    }
    return {};
  },
});

export const client: AppRouterClient = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
