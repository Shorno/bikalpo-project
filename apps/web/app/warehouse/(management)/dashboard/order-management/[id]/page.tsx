"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  OwnerOrderDetail,
  OwnerOrderNotFound,
  OwnerOrderSkeleton,
} from "@/components/features/orders/owner-order-detail";
import { ACTION_BUTTON } from "@/components/features/purchases/purchase-order-detail-view";
import { Button } from "@/components/ui/button";
import { orpc } from "@/utils/orpc";
import { ORDER_TYPE_LABELS } from "../_components/order-columns";

const LIST_HREF = "/warehouse/dashboard/order-management";

/**
 * A retailer's order to the wholesaler (OwnerOrderDetail). Invoice Progress
 * and Order Tracking were removed (client 2026-12-14): invoicing has its own
 * page.
 */
export default function OrderManagementDetailPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const orderId = Number(params.id);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["warehouse", "order-management-detail", orderId],
    queryFn: () => orpc.warehouse.getOrderDetail.call({ orderId }),
    enabled: Number.isFinite(orderId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management"],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management-detail", orderId],
    });
  };

  const reviewMutation = useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.warehouse.reviewOrder.call>[0],
    ) => orpc.warehouse.reviewOrder.call(input),
    onSuccess: (result) => {
      toast.success(result.message);
      refresh();
    },
    onError: (error) => toast.error(error.message || "Failed to review order"),
  });

  const prepareMutation = useMutation({
    mutationFn: () => orpc.warehouse.prepareOrderForDispatch.call({ orderId }),
    onSuccess: (result) => {
      toast.success(result.message);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Failed to prepare the order for invoicing"),
  });

  const statusUpdateMutation = useMutation({
    mutationFn: () =>
      orpc.warehouse.updateIncomingOrderStatus.call({
        orderId,
        status: "delivered",
      }),
    onSuccess: (result) => {
      toast.success(result.message);
      refresh();
    },
    onError: (error) => toast.error(error.message || "Failed to update status"),
  });

  if (isLoading) return <OwnerOrderSkeleton />;
  if (isError || !data) return <OwnerOrderNotFound listHref={LIST_HREF} />;

  const { order, purchase } = data;

  return (
    <OwnerOrderDetail
      listHref={LIST_HREF}
      order={{ ...order, chargeEntries: order.pricingSummary?.chargeEntries }}
      purchase={purchase}
      facts={[
        { label: "Order Ref", value: purchase.orderRef ?? "—" },
        {
          label: "Type",
          value: ORDER_TYPE_LABELS[order.type ?? "direct"] ?? "Direct",
        },
      ]}
      notice={
        order.requiresBuyerAcceptance ? (
          <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            The approved quantities changed, so {order.customerName} must accept
            the changes before dispatch.
          </section>
        ) : null
      }
      reviewing={reviewMutation.isPending}
      onAccept={(acceptance) =>
        reviewMutation.mutate({ orderId, decision: "accept", ...acceptance })
      }
      onReject={(approvalNote) =>
        reviewMutation.mutate({ orderId, decision: "reject", approvalNote })
      }
      actions={
        <>
          {order.canPrepareDispatch ? (
            <Button
              variant="outline"
              className={ACTION_BUTTON}
              disabled={prepareMutation.isPending}
              onClick={() => prepareMutation.mutate()}
            >
              {prepareMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileText className="size-4" />
              )}
              Prepare Invoice
            </Button>
          ) : null}
          {order.canOpenDispatch ? (
            <Button asChild variant="outline" className={ACTION_BUTTON}>
              <Link href={`/warehouse/dashboard/invoicing/${order.id}`}>
                <Truck className="size-4" />
                Invoicing
              </Link>
            </Button>
          ) : null}
        </>
      }
      moreActions={
        !["pending", "delivered", "cancelled"].includes(order.status) ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled={statusUpdateMutation.isPending}
            onClick={() => {
              if (
                confirm(
                  "Mark this order as delivered? This adds the stock to the retailer.",
                )
              ) {
                statusUpdateMutation.mutate();
              }
            }}
          >
            {statusUpdateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Mark Delivered (Temp)
          </Button>
        ) : null
      }
      noInvoices="No invoices yet. Accept the order, then prepare it for invoicing."
    />
  );
}
