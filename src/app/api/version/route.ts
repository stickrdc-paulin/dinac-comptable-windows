import { NextResponse } from "next/server";
import { versionPayload } from "@/lib/app-version";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(versionPayload(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
