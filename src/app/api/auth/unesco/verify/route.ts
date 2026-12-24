import { NextResponse } from "next/server";
import {
  loginOrRegisterWithUNESCO,
  parseClientCategorie,
} from "@/lib/auth";
import { consumeUNESCOCode } from "@/lib/unesco-otp";

/**
 * POST /api/auth/unesco/verify
 * Body: { email, code, client? }
 * Valide le code → session si compte actif, sinon demande en_attente.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    code?: string;
    client?: string;
    livres?: boolean | string;
  };
  const consumed = await consumeUNESCOCode({
    email: body.email || "",
    code: body.code || "",
  });
  if (!consumed.ok) {
    return NextResponse.json(
      { ok: false, erreur: consumed.erreur, code: consumed.code || null },
      { status: 400 }
    );
  }

  const clientCategorie =
    consumed.clientCategorie || parseClientCategorie(body.client);

  let outcome;
  try {
    outcome = await loginOrRegisterWithUNESCO(
      { email: consumed.email, name: consumed.nomComplet },
      {
        setCookie: true,
        clientCategorie,
        livresDeclares: body.livres === true || body.livres === "true",
      }
    );
  } catch (e) {
    console.error("[unesco/verify]", e);
    return NextResponse.json(
      {
        ok: false,
        erreur:
          e instanceof Error
            ? e.message
            : "Échec après validation du code UNESCO.",
      },
      { status: 500 }
    );
  }

  switch (outcome.status) {
    case "ok":
      return NextResponse.json({
        ok: true,
        statut: "connecte",
        utilisateur: outcome.result.user,
        expire_le: outcome.result.expireLe,
      });
    case "pending":
      return NextResponse.json({
        ok: true,
        statut: outcome.created ? "inscrit" : "attente",
        email: outcome.email,
        message: outcome.created
          ? `Demande enregistrée pour ${outcome.email}. Un Ordonnateur doit valider votre compte et attribuer un rôle avant toute connexion.`
          : `Compte encore en attente de validation (${outcome.email}). L’Ordonnateur doit valider et attribuer un rôle.`,
      });
    case "refuse":
      return NextResponse.json(
        {
          ok: false,
          statut: "refuse",
          email: outcome.email,
          erreur: `Inscription refusée (${outcome.email}). Contactez l’Ordonnateur.`,
        },
        { status: 403 }
      );
    case "session_limit":
      return NextResponse.json(
        {
          ok: false,
          statut: "sessions",
          erreur: outcome.message,
          categories: outcome.categories,
        },
        { status: 409 }
      );
    default: {
      const _exhaustive: never = outcome;
      void _exhaustive;
      return NextResponse.json(
        { ok: false, erreur: "Résultat UNESCO inattendu." },
        { status: 500 }
      );
    }
  }
}
