import { format } from "date-fns";
import { ArrowLeft, Package } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ProcessReturnDialog } from "@/components/features/returns/process-return-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ADMIN_BASE } from "@/lib/routes";
import { client } from "@/utils/orpc";
import { BackLink } from "@/components/navigation/back-link";

function getStatusBadge(status: string) {
  const variant =
    status === "processed"
      ? "default"
      : status === "rejected"
        ? "destructive"
        : "secondary";

  return (
    <Badge variant={variant} className="text-[10px] sm:text-xs uppercase">
      {status}
    </Badge>
  );
}

interface ReturnItem {
  orderItemId: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: string;
  reason?: string;
  attachment?: string;
}

export default async function AdminReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const returnId = parseInt(id, 10);

  if (Number.isNaN(returnId)) {
    return (
      <div className="flex flex-col items-center justify-center h-40 sm:h-64 gap-3">
        <p className="text-sm text-muted-foreground">Invalid return ID</p>
        <Button asChild variant="outline" size="sm">
          <Link href={`${ADMIN_BASE}/returns`}>Back to Returns</Link>
        </Button>
      </div>
    );
  }

  type ReturnByIdResult = Awaited<ReturnType<typeof client.returns.getById>>;
  let returnData: ReturnByIdResult["return"] | null = null;
  try {
    const result = await client.returns.getById({ id: returnId });
    returnData = result?.return;
  } catch (error) {
    console.error("Failed to load return details:", error);
  }

  if (!returnData) {
    return (
      <div className="flex flex-col items-center justify-center h-40 sm:h-64 gap-3">
        <Package className="h-10 w-10 text-muted-foreground mb-2" />
        <p className="text-sm text-muted-foreground">Return not found</p>
        <Button asChild variant="outline" size="sm">
          <Link href={`${ADMIN_BASE}/returns`}>Back to Returns</Link>
        </Button>
      </div>
    );
  }
  const items = (returnData.items || []) as ReturnItem[];
  const attachments = (returnData.attachments || []) as string[];

  return (
    <div className="flex flex-col gap-3 sm:gap-6 p-6">
      {/* Header */}
      <div className="flex items-start gap-2 sm:gap-4">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 mt-0.5"
          asChild
        >
          <BackLink href={`${ADMIN_BASE}/returns`}>
            <ArrowLeft className="h-4 w-4" />
          </BackLink>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight">
              Return #{returnData.id}
            </h1>
            {getStatusBadge(returnData.status)}
          </div>
          <p className="text-[10px] sm:text-sm text-muted-foreground">
            <Link
              href={`${ADMIN_BASE}/orders/${returnData.orderId}`}
              className="hover:underline"
            >
              Order: {returnData.order?.orderNumber}
            </Link>
            {" • "}
            {format(new Date(returnData.createdAt), "MMM d, yyyy")}
          </p>
        </div>
      </div>

      {/* Process Return - Approve / Decline (only when pending) */}
      {returnData.status === "pending" && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-medium">Process this return</p>
              <p className="text-sm text-muted-foreground">
                Approve to refund and optionally restock; decline to reject the
                return.
              </p>
            </div>
            <ProcessReturnDialog
              returnRequest={returnData}
              trigger={<Button>Approve / Decline</Button>}
            />
          </CardContent>
        </Card>
      )}

      {/* Summary Cards */}
      <Card className="p-0">
        <CardContent className="p-3 sm:p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="text-center p-2 rounded-lg bg-muted/50">
              <p className="text-lg sm:text-xl font-bold">{items.length}</p>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                Items
              </p>
            </div>
            <div className="text-center p-2 rounded-lg bg-primary/10">
              <p className="text-lg sm:text-xl font-bold text-primary">
                ৳{Number(returnData.totalAmount).toLocaleString()}
              </p>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                Total Amount
              </p>
            </div>
            <div className="text-center p-2 rounded-lg bg-muted/50">
              <p className="text-sm sm:text-base font-semibold capitalize">
                {returnData.returnType}
              </p>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                Return Type
              </p>
            </div>
            <div className="text-center p-2 rounded-lg bg-muted/50">
              {returnData.refundType ? (
                <>
                  <p className="text-sm sm:text-base font-semibold capitalize">
                    {returnData.refundType}
                  </p>
                  <p className="text-[10px] sm:text-xs text-muted-foreground">
                    Refund Method
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm sm:text-base font-semibold text-muted-foreground">
                    —
                  </p>
                  <p className="text-[10px] sm:text-xs text-muted-foreground">
                    Refund Method
                  </p>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Customer & Order Info */}
      <Card className="p-0">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xs font-semibold text-muted-foreground mb-2 sm:mb-3 uppercase tracking-wide">
            Customer & Order Info
          </p>
          <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Customer</span>
                <span className="font-medium">
                  {returnData.user?.name || "N/A"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Phone</span>
                <span className="font-medium">
                  {returnData.user?.phoneNumber || "N/A"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email</span>
                <span className="font-medium truncate max-w-[60%]">
                  {returnData.user?.email || "N/A"}
                </span>
              </div>
            </div>
            <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm border-t sm:border-t-0 sm:border-l pt-3 sm:pt-0 sm:pl-4">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Order ID</span>
                <span className="font-medium">
                  {returnData.order?.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created</span>
                <span className="font-medium">
                  {format(new Date(returnData.createdAt), "MMM d, yyyy h:mm a")}
                </span>
              </div>
              {returnData.processedAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Processed</span>
                  <span className="font-medium">
                    {format(
                      new Date(returnData.processedAt),
                      "MMM d, yyyy h:mm a",
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Return Items (reason & photo from deliveryman) */}
      <Card className="p-0">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xs font-semibold text-muted-foreground mb-2 sm:mb-3 uppercase tracking-wide">
            Return Items ({items.length})
          </p>

          {items.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground border rounded-lg bg-muted/30">
              <Package className="mx-auto h-8 w-8 mb-2 opacity-50" />
              <p className="text-sm">No items in this return</p>
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-center">Qty</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="w-20">Photo</TableHead>
                    <TableHead className="text-right">Unit Price</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, index) => (
                    <TableRow key={item.orderItemId}>
                      <TableCell className="text-muted-foreground">
                        {index + 1}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{item.productName}</p>
                          <p className="text-xs text-muted-foreground">
                            SKU-{item.productId}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        {item.quantity}
                      </TableCell>
                      <TableCell className="capitalize">
                        {item.reason?.replace("_", " ") || "—"}
                      </TableCell>
                      <TableCell>
                        {item.attachment ? (
                          <a
                            href={item.attachment}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block w-10 h-10 rounded-md overflow-hidden bg-accent hover:opacity-80 transition-opacity"
                          >
                            <Image
                              width={400}
                              height={400}
                              src={item.attachment}
                              alt="Proof"
                              className="w-full h-full object-cover"
                            />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        ৳{Number(item.unitPrice).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        ৳
                        {(
                          item.quantity * Number(item.unitPrice)
                        ).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reason (from deliveryman) */}
      {returnData.reason && (
        <Card className="p-0">
          <CardContent className="p-3 sm:p-4">
            <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
              Reason
            </p>
            <p className="text-sm">{returnData.reason}</p>
          </CardContent>
        </Card>
      )}

      {/* Attachments (from deliveryman) */}
      {attachments.length > 0 && (
        <Card className="p-0">
          <CardContent className="p-3 sm:p-4">
            <p className="text-xs font-semibold text-muted-foreground mb-2 sm:mb-3 uppercase tracking-wide">
              Attachments ({attachments.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {attachments.map((url, index) => (
                <a
                  key={index}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative w-20 h-20 rounded-md overflow-hidden bg-accent hover:opacity-80 transition-opacity"
                >
                  <Image
                    width={300}
                    height={300}
                    src={url}
                    alt={`Attachment ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                </a>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Notes & Admin Notes */}
      {(returnData.notes || returnData.adminNotes) && (
        <Card className="p-0">
          <CardContent className="p-3 sm:p-4 space-y-3">
            {returnData.notes && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
                  Notes (from deliveryman)
                </p>
                <p className="text-sm whitespace-pre-wrap">
                  {returnData.notes}
                </p>
              </div>
            )}
            {returnData.adminNotes && (
              <div className={returnData.notes ? "pt-2 border-t" : ""}>
                <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
                  Admin Notes
                </p>
                <p className="text-sm whitespace-pre-wrap">
                  {returnData.adminNotes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Processing Info */}
      {returnData.processor && (
        <Card className="p-0 bg-muted/30">
          <CardContent className="p-3 sm:p-4">
            <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
              Processing Info
            </p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Processed by</span>
              <span className="font-medium">{returnData.processor.name}</span>
            </div>
            {returnData.restocked != null && returnData.restocked > 0 && (
              <div className="flex items-center justify-between text-sm mt-1">
                <span className="text-muted-foreground">Action Taken</span>
                <Badge variant="outline" className="text-xs">
                  Items Restocked
                </Badge>
              </div>
            )}
            {returnData.restocked != null && returnData.restocked > 0 && (
              <div className="flex items-center justify-between text-sm mt-1">
                <span className="text-muted-foreground">Item Count</span>
                <span className="font-medium">
                  {returnData.restocked} items
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
