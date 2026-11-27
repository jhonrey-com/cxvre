import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://cxvre.com";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/store/*", "/privacy", "/terms", "/legal/*"],
        disallow: [
          "/merchant/dashboard",
          "/api/*",
          "/_next/*",
          "/*?*hash=*",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

