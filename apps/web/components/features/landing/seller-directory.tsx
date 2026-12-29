"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { orpc } from "@/utils/orpc";
import { SellerCard } from "./seller-card";

export function SellerDirectory() {
  const params = useSearchParams();
  const district = params.get("district")?.trim().slice(0, 100) || "";
  const division = params.get("division")?.trim().slice(0, 100) || "";
  const requestedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const { data, isPending, isError, refetch } = useQuery({
    ...orpc.sellerDirectory.list.queryOptions({
      input: { district, division, page, limit: 24 },
    }),
    enabled: Boolean(district && division),
    staleTime: 60_000,
  });
  const pageHref = (nextPage: number) =>
    `/sellers?${new URLSearchParams({ district, division, page: String(nextPage) })}`;
  const locationLabel = data?.sellers[0]?.district || district;
  return (
    <section className="mx-auto max-w-[1400px] px-2.5 py-12 min-[801px]:px-[18px] sm:py-16">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
      >
        Back to home
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">
        {district ? `Sellers in ${locationLabel}` : "Bikalpo sellers"}
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
        Retailers, warehouses, manufacturers, importers, wholesalers, and
        distributors, listed by their registered business location.
      </p>
      {!district || !division ? (
        <p className="mt-8">
          <Link
            href="/stores"
            className="text-primary underline-offset-4 hover:underline"
          >
            Search all stores
          </Link>
        </p>
      ) : isPending ? (
        <p role="status" className="mt-8">
          Loading sellers…
        </p>
      ) : isError ? (
        <div className="mt-8">
          <p>We couldn&apos;t load sellers for this location.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-2 min-h-11 text-primary underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <p className="mt-8 text-sm text-muted-foreground">
            {data?.totalCount.toLocaleString("en-BD")} sellers ·{" "}
            {data?.sellers[0]?.division || division}
          </p>
          {data?.sellers.length ? (
            <ul className="mt-4 grid grid-cols-2 gap-[9px] min-[801px]:grid-cols-5 min-[801px]:gap-3">
              {data.sellers.map((seller) => (
                <li key={seller.id} className="min-w-0">
                  <SellerCard seller={seller} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5">
              No sellers are currently registered in this location.
            </p>
          )}
          {data && data.totalPages > 1 ? (
            <nav
              aria-label="Seller pages"
              className="mt-6 flex items-center gap-6"
            >
              {data.page > 1 ? (
                <Link
                  href={pageHref(data.page - 1)}
                  className="inline-flex min-h-11 items-center text-primary hover:underline"
                >
                  Previous
                </Link>
              ) : null}
              <span className="text-sm">
                Page {data.page} of {data.totalPages}
              </span>
              {data.page < data.totalPages ? (
                <Link
                  href={pageHref(data.page + 1)}
                  className="inline-flex min-h-11 items-center text-primary hover:underline"
                >
                  Next
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}
