import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canWriteComptes } from "@/lib/roles";
import { query } from "@/lib/db";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { creerJournal, messageErreurJournal } from "@/lib/journaux";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  await ensureSycebnlSchema();
  const res = await query<{
    id: string;
    code: string;
    libelle: string;
    type_journal: string;
  }>(`SELECT id, code, libelle, type_journal FROM journaux ORDER BY code`);
  return NextResponse.json({ journaux: res.rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  if (!canWriteComptes(user.role)) {
    return NextResponse.json({ erreur: "Droit insuffisant." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    code?: unknown;
    libelle?: unknown;
    type_journal?: unknown;
  } | null;
  try {
    const journal = await creerJournal(body || {}, user.id);
    return NextResponse.json({ journal }, { status: 201 });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    const status = code === "JOURNAL_DEJA_PRESENT" ? 409 : 400;
    return NextResponse.json(
      { erreur: messageErreurJournal(code) },
      { status }
    );
  }
}
