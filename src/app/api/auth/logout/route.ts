import { NextResponse } from "next/server";
import { logout } from "@/lib/auth";

export async function POST(req: Request) {
  await logout(req);
  return NextResponse.json({ ok: true });
}
