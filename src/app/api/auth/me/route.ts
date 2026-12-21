import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  lecteurLimiteAuxProjets,
  lireProjetsAffectes,
} from "@/lib/droits-projets";

/** Valide cookie ou Authorization: Bearer — utilisé par l’app après handoff. */
export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });
  }
  const projets = lecteurLimiteAuxProjets(user.role)
    ? await lireProjetsAffectes(user.id)
    : null;
  return NextResponse.json({
    utilisateur: user,
    projets_autorises: projets,
    projets_restreints: lecteurLimiteAuxProjets(user.role),
  });
}
