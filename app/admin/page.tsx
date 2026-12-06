import { getInquiries, getOrders, getProducts, getSettings } from "@/lib/store";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import AdminPanel from "./panel";
import { getEvents } from "@/lib/operations";
import type { DeploymentReadiness } from "./operations";

export const dynamic = "force-dynamic";

export default async function Admin() {
  if (!(await isAdmin())) redirect("/admin/login");
  const readiness: DeploymentReadiness = {
    siteUrl: Boolean(process.env.SITE_URL && !process.env.SITE_URL.includes("example.com")),
    emailNotifications: Boolean((process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) && process.env.NOTIFY_EMAIL),
    secureAdminPassword: Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD !== "admin123"),
    secureSession: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET !== "change-this-session-secret"),
  };
  return <AdminPanel events={await getEvents()} initialProducts={await getProducts()} inquiries={await getInquiries()} initialOrders={await getOrders()} initialSettings={await getSettings()} readiness={readiness} />;
}
