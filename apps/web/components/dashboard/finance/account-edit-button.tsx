"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AddAccountDialog } from "@/components/dashboard/finance/add-account-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/**
 * Edit on an account's history (client's Finance.pdf part 4). With a balance
 * only the name of an asset, liability or equity account can change; at 0
 * everything can. The balance itself never.
 */
export function AccountEditButton({
  accountId,
  className,
  onSaved,
}: {
  accountId: string;
  className?: string;
  /** Changing a shared account gives the owner a copy with its own id. */
  onSaved: (accountId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const { data } = useQuery(
    orpc.finance.getChartOfAccounts.queryOptions({ input: {} }),
  );
  const account = data?.accounts.find((row) => row.id === accountId);
  const update = useMutation(
    orpc.finance.updateAccount.mutationOptions({
      onError: (failed) =>
        setError(failed.message || "The account could not be saved."),
      onSuccess: (result) => {
        toast.success(result.message);
        setOpen(false);
        onSaved(result.account.id);
        void queryClient.invalidateQueries({ queryKey: orpc.finance.key() });
        void queryClient.invalidateQueries({
          queryKey: orpc.balanceSheet.key(),
        });
        void queryClient.invalidateQueries({ queryKey: orpc.profitLoss.key() });
      },
    }),
  );

  if (!data || !account) return null;

  return (
    <>
      <Button
        aria-disabled={!account.edit.name}
        className={cn(!account.edit.name && "opacity-50", className)}
        onClick={() => {
          if (!account.edit.name) {
            toast.info(`${account.name} can be edited when its balance is 0.`);
            return;
          }
          setError("");
          setOpen(true);
        }}
        type="button"
        variant="outline"
      >
        <PencilIcon />
        Edit
      </Button>
      <AddAccountDialog
        account={account}
        accounts={data.accounts}
        categories={data.categories}
        error={error}
        onCreate={() => undefined}
        onOpenChange={setOpen}
        onUpdate={(next) => {
          setError("");
          update.mutate({
            accountType: next.accountType,
            categoryId: next.categoryId,
            description: next.description,
            id: next.id,
            isSubaccount: next.isSubaccount,
            name: next.name,
            parentAccountId: next.parentAccountId || null,
          });
        }}
        open={open}
        saving={update.isPending}
      />
    </>
  );
}
