"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AccountType,
  ChartAccount,
  FinanceCategory,
  ListedAccount,
} from "@/components/dashboard/finance/chart-of-accounts-data";
import { ACCOUNT_TYPES } from "@/components/dashboard/finance/chart-of-accounts-data";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type AddAccountDialogProps = {
  account?: ListedAccount | null;
  accounts: ListedAccount[];
  categories: FinanceCategory[];
  /** Why it could not be saved; the window stays open. */
  error?: string;
  open: boolean;
  saving?: boolean;
  onCreate: (account: Omit<ChartAccount, "id">) => void;
  onOpenChange: (open: boolean) => void;
  onUpdate?: (account: ChartAccount) => void;
};

export function AddAccountDialog({
  account,
  accounts,
  categories,
  error,
  open,
  saving,
  onCreate,
  onOpenChange,
  onUpdate,
}: AddAccountDialogProps) {
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("ASSET");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [isSubaccount, setIsSubaccount] = useState(false);
  const [parentAccountId, setParentAccountId] = useState("");
  const availableCategories = useMemo(
    () => categories.filter((category) => category.accountType === accountType),
    [accountType, categories],
  );
  const [categoryId, setCategoryId] = useState("");
  const isEditing = Boolean(account);

  useEffect(() => {
    if (!open) {
      return;
    }

    if (
      categoryId &&
      availableCategories.some((category) => category.id === categoryId)
    ) {
      return;
    }

    setCategoryId(availableCategories[0]?.id ?? "");
  }, [availableCategories, categoryId, open]);

  const canEdit = account?.edit ?? { details: true, name: true, type: true };
  const categoryName = availableCategories
    .find((category) => category.id === categoryId)
    ?.name.trim()
    .toLowerCase();
  // A bank or mobile account is always under Bank Account or Mobile Banking.
  const isBankCategory =
    accountType === "ASSET" &&
    categoryName === "cash and bank" &&
    !account?.isMoneyParent;
  const parentChoices = accounts.filter(
    (row) =>
      row.id !== account?.id &&
      row.accountType === accountType &&
      !row.isSubaccount &&
      row.isMoneyParent === isBankCategory,
  );
  const parentId = parentChoices.some((row) => row.id === parentAccountId)
    ? parentAccountId
    : isBankCategory
      ? (parentChoices[0]?.id ?? "")
      : "";
  const hasParent = isBankCategory || isSubaccount;

  useEffect(() => {
    if (!open) {
      setName("");
      setAccountType("ASSET");
      setAmount("");
      setDescription("");
      setIsSubaccount(false);
      setParentAccountId("");
      setCategoryId("");
      return;
    }

    if (account) {
      setName(account.name);
      setAccountType(account.accountType);
      setAmount(String(account.amount));
      setDescription(account.description);
      setIsSubaccount(account.isSubaccount);
      setParentAccountId(account.parentAccountId);
      setCategoryId(account.categoryId);
      return;
    }

    setName("");
    setAccountType("ASSET");
    setAmount("");
    setDescription("");
    setIsSubaccount(false);
    setParentAccountId("");
    setCategoryId("");
  }, [account, open]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!name.trim() || !categoryId) {
      return;
    }

    const parsedAmount = Number(amount.replace(/,/g, ""));

    const nextAccount = {
      name: name.trim(),
      accountType,
      categoryId,
      amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
      description: description.trim(),
      isSubaccount: canEdit.details
        ? hasParent
        : Boolean(account?.isSubaccount),
      parentAccountId: canEdit.details
        ? hasParent
          ? parentId
          : ""
        : (account?.parentAccountId ?? ""),
    };

    if (account && onUpdate) {
      onUpdate({ ...nextAccount, id: account.id });
    } else {
      onCreate(nextAccount);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Account" : "New Account"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? canEdit.details
                ? "Its balance is 0, so everything here can change."
                : "Only the name can change."
              : "Add an account and choose its type and category."}
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-5" onSubmit={handleSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="account-name">Account Name *</Label>
            <Input
              id="account-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Account name"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Account Type *</Label>
              <Select
                disabled={!canEdit.type}
                value={accountType}
                onValueChange={(value) => setAccountType(value as AccountType)}
              >
                <SelectTrigger aria-label="Account Type" className="w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>Category *</Label>
              <Select
                disabled={!canEdit.details}
                value={categoryId}
                onValueChange={setCategoryId}
              >
                <SelectTrigger aria-label="Category" className="w-full">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  {availableCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {categoryName === "cash" ? null : (
            <div className="grid gap-3">
              {isBankCategory ? null : (
                <Label className="font-normal">
                  <Checkbox
                    checked={isSubaccount}
                    disabled={!canEdit.details || parentChoices.length === 0}
                    onCheckedChange={(checked) =>
                      setIsSubaccount(checked === true)
                    }
                  />
                  Make this a Subaccount
                </Label>
              )}

              {hasParent ? (
                <div className="grid gap-2">
                  <Label htmlFor="account-parent">Parent Account *</Label>
                  <Select
                    disabled={!canEdit.details}
                    value={parentId}
                    onValueChange={setParentAccountId}
                  >
                    <SelectTrigger className="w-full" id="account-parent">
                      <SelectValue placeholder="Select the parent account" />
                    </SelectTrigger>
                    <SelectContent>
                      {parentChoices.map((row) => (
                        <SelectItem key={row.id} value={row.id}>
                          {row.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="account-description">Description</Label>
            <Textarea
              id="account-description"
              readOnly={!canEdit.details}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Short note for this account"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="account-amount">
              {isEditing ? "Available Balance" : "Amount"}
            </Label>
            <Input
              id="account-amount"
              className={isEditing ? "bg-muted tabular-nums" : undefined}
              inputMode="decimal"
              readOnly={isEditing}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Enter Amount"
            />
            {isEditing ? (
              <p className="text-muted-foreground text-xs">
                The balance changes only through sales, purchases, payments,
                Money In and Money Out.
              </p>
            ) : null}
          </div>

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                saving ||
                !name.trim() ||
                !categoryId ||
                (canEdit.details &&
                  hasParent &&
                  !parentId &&
                  categoryName !== "cash")
              }
            >
              {isEditing ? "Save changes" : "Submit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
