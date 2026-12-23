import { redirect } from "next/navigation";

/** Accounts is the chart of accounts now (client 2026-12-23). */
export default function PaymentAccountsPage() {
  redirect("/dashboard/finance/categories");
}
