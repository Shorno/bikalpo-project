import { redirect } from "next/navigation";

/** The To-Let banner now sits with the other pages' banners. */
export default function ToLetBannerAdmin() {
  redirect("/dashboard/admin/banners?page=to-let");
}
