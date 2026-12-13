import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { applySyncOps, type SyncOp } from "@/lib/sync";

export async function POST(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const ops = Array.isArray(body?.ops) ? (body.ops as SyncOp[]) : null;
  if (!ops) {
    return NextResponse.json(
      { erreur: "Body attendu: { ops: [...] }" },
      { status: 400 }
    );
  }
  if (ops.length > 100) {
    return NextResponse.json(
      { erreur: "Maximum 100 opérations par push." },
      { status: 400 }
    );
  }

  try {
    await ensureSycebnlSchema();
    const result = await applySyncOps(user, ops);
    const status =
      result.conflicts.length > 0
        ? 409
        : result.rejected.length > 0 && result.applied.length === 0
          ? 400
          : 200;
    return NextResponse.json(
      {
        serveur_heure: new Date().toISOString(),
        ...result,
      },
      { status }
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Erreur push";
    // Table sync_ops absente → message clair (migrate 003)
    if (msg.includes("sync_ops") || msg.includes("does not exist")) {
      return NextResponse.json(
        {
          erreur:
            "Table sync_ops absente. Exécuter sql/patches/003_sync_ops.sql (npm run db:migrate).",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ erreur: msg }, { status: 500 });
  }
}
