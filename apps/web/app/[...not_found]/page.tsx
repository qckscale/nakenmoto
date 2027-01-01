import { notFound } from "next/navigation";

// Rendering not-found.tsx through notFound() gives the response status 404.
export default function CatchAll() {
  notFound();
}
