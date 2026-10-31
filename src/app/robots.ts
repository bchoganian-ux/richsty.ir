import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/stylist", "/dashboard", "/login", "/register", "/book", "/bookings", "/cart", "/checkout", "/payments", "/notifications", "/support"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
