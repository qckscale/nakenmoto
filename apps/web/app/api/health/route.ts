import { NextResponse } from "next/server";

// Says that the process is up, nothing more: it must answer even when Sanity or Supabase do not.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ status: "ok", time: new Date().toISOString() });
}
