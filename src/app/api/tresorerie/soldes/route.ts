import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  ensureComptesTresorerieCles,
  listerSoldesTresorerie,
} from "@/lib/tresorerie-ops";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureComptesTresorerieCles(user.id);
  const soldes = await listerSoldesTresorerie();
  return NextResponse.json({ soldes });
}
