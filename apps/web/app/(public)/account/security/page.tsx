import { redirect } from "next/navigation";

/** Moved into the profile page (client 2026-12-27); old links still work. */
export default function SecurityPage() {
  redirect("/account/profile#password");
}
