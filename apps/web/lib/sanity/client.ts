import { createClient } from "@sanity/client";

// This module is also bundled for the browser. The dataset is public, so the
// client has no token, and it must stay that way.
export const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: process.env.NEXT_PUBLIC_SANITY_API_VERSION || "2024-01-01",
  perspective: "published",
  useCdn: true,
});
