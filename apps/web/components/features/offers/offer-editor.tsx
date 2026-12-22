"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Eye, Loader2, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import {
  type CreationOptions,
  initialOfferForm,
  OFFER_PORTALS,
  type OfferDetail,
  type OfferForm,
  OfferFormSteps,
  type OfferPortal,
  offerApi,
  offerBlockedFromActivating,
  offerFormFromDetail,
  offerPayload,
  useOfferCustomers,
} from "./offer-shared";
import { BackLink } from "@/components/navigation/back-link";

/**
 * Creating an offer, or editing one (`offerId`), on its own page (user,
 * 2026-12-16): the steps the create modal had, with Save back to the list.
 */
export function OfferEditor({
  portal,
  offerId,
}: {
  portal: OfferPortal;
  offerId?: number;
}) {
  const api = offerApi(portal);
  const { basePath } = OFFER_PORTALS[portal];
  const router = useRouter();
  const queryClient = useQueryClient();
  const editing = offerId !== undefined;
  const [form, setForm] = useState<OfferForm>(initialOfferForm);
  const [loadedId, setLoadedId] = useState<number | null>(null);

  const optionsQuery = useQuery(
    api.getCreationOptions.queryOptions({ input: {} }),
  );
  const detailQuery = useQuery({
    ...api.getDetail.queryOptions({ input: { id: offerId ?? 1 } }),
    enabled: editing,
  });
  const detail = detailQuery.data as OfferDetail | undefined;
  useEffect(() => {
    if (detail && detail.id !== loadedId) {
      setForm(offerFormFromDetail(detail));
      setLoadedId(detail.id);
    }
  }, [detail, loadedId]);

  const options = optionsQuery.data as CreationOptions | undefined;
  const customers = useOfferCustomers(
    portal,
    form.targetType === "specific_customers",
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.templateId) throw new Error("Select an offer template");
      const data = offerPayload(form);
      if (editing) {
        const result = await api.update.call({ id: offerId, data });
        if (form.activation === "activate") {
          await api.setAction.call({ id: offerId, action: "activate" });
        }
        return result;
      }
      return api.create.call({
        ...data,
        templateId: form.templateId,
        activation: form.activation,
      });
    },
    onSuccess: async () => {
      toast.success(editing ? "Offer updated" : "Offer saved");
      await queryClient.invalidateQueries({ queryKey: api.getDashboard.key() });
      await queryClient.invalidateQueries({ queryKey: api.getDetail.key() });
      router.push(basePath);
    },
    onError: (error) => toast.error(error.message),
  });

  const loading = optionsQuery.isLoading || (editing && !loadedId);
  const saving = saveMutation.isPending;
  const notFound = editing && detailQuery.isError;

  return (
    <div className="space-y-5 pb-24">
      <header className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
              <Tag className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                {editing ? "Edit offer" : "Create offer from template"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {options?.shop.name ?? "Store"} · Template Based Offer Creation
                {editing && detail ? (
                  <span className="font-mono"> · {detail.code}</span>
                ) : null}
              </p>
            </div>
          </div>
          <Button asChild variant="outline" className="shrink-0 gap-2">
            <BackLink href={basePath}>
              <ArrowLeft className="size-4" /> Back to offers
            </BackLink>
          </Button>
        </div>
      </header>

      <section className="rounded-xl border bg-card px-5 sm:px-7">
        {notFound ? (
          <div className="flex min-h-[320px] items-center justify-center text-sm text-muted-foreground">
            Offer not found.
          </div>
        ) : loading ? (
          <div className="flex min-h-[420px] items-center justify-center">
            <Loader2 className="size-7 animate-spin text-primary" />
          </div>
        ) : (
          <div className="mx-auto max-w-3xl">
            <OfferFormSteps
              form={form}
              setForm={setForm}
              options={options}
              customers={customers}
              editing={editing}
            />
          </div>
        )}
      </section>

      <div className="sticky bottom-(--phone-bar,0px) z-10 -mx-1 rounded-xl border bg-background/95 px-5 py-3 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(basePath)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loading || saving || notFound}
            onClick={() =>
              document
                .getElementById("offer-step-06")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <Eye className="mr-2 h-4 w-4" /> Preview
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={
              loading ||
              saving ||
              notFound ||
              offerBlockedFromActivating(form, options)
            }
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-2 h-4 w-4" />
            )}
            Save Offer
          </Button>
        </div>
      </div>
    </div>
  );
}
