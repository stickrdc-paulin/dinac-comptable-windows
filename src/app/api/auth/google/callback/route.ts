import { NextResponse } from "next/server";
import { loginOrRegisterWithGoogle } from "@/lib/auth";
import {
  exchangeGoogleCode,
  googleOAuthConfigured,
  nativeDeepLink,
  parseOAuthState,
} from "@/lib/google-oauth";
import { publicOrigin } from "@/lib/public-url";

function loginRedirect(
  req: Request,
  params: Record<string, string>
): NextResponse {
  const dest = new URL("/login", publicOrigin(req));
  for (const [k, v] of Object.entries(params)) {
    dest.searchParams.set(k, v);
  }
  return NextResponse.redirect(dest);
}

function htmlBridge(deepLink: string, message: string): NextResponse {
  const safeMsg = message.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeLink = deepLink.replace(/"/g, "&quot;");
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><title>DINAC</title>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:1rem;line-height:1.45}
a.btn{display:inline-block;margin-top:1rem;padding:.6rem 1rem;background:#1a4a7a;color:#fff;text-decoration:none;border-radius:6px}</style>
</head><body>
<h1>DINAC Comptable</h1>
<p>${safeMsg}</p>
<p><a class="btn" href="${safeLink}">Ouvrir l’application</a></p>
<script>location.replace(${JSON.stringify(deepLink)});</script>
</body></html>`;
  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

/**
 * GET /api/auth/google/callback?code=&state=
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const err = url.searchParams.get("error");
  if (err) {
    return loginRedirect(req, {
      gmail: "erreur",
      msg: url.searchParams.get("error_description") || err,
    });
  }

  if (!googleOAuthConfigured()) {
    return loginRedirect(req, { gmail: "config" });
  }

  const code = url.searchParams.get("code");
  const stateRaw = url.searchParams.get("state");
  const state = parseOAuthState(stateRaw);
  if (!state.ok) {
    return loginRedirect(req, { gmail: "erreur", msg: state.erreur });
  }
  if (!code) {
    return loginRedirect(req, {
      gmail: "erreur",
      msg: "Code Google manquant.",
    });
  }

  let profile;
  try {
    profile = await exchangeGoogleCode(req, code);
  } catch (e) {
    return loginRedirect(req, {
      gmail: "erreur",
      msg: e instanceof Error ? e.message : "Échec Google",
    });
  }

  const native = state.client === "desktop" || state.client === "android";
  const clientCategorie =
    state.client === "desktop"
      ? "windows"
      : state.client === "android"
        ? "android"
        : "web";

  let outcome;
  try {
    outcome = await loginOrRegisterWithGoogle(profile, {
      setCookie: !native,
      clientCategorie,
      livresDeclares: native ? state.livres === true : true,
    });
  } catch (e) {
    console.error("[google/callback]", e);
    return loginRedirect(req, {
      gmail: "erreur",
      msg:
        e instanceof Error
          ? e.message
          : "Échec inscription / connexion Google.",
    });
  }

  switch (outcome.status) {
    case "pending": {
      if (native) {
        return htmlBridge(
          nativeDeepLink({
            status: "pending",
            email: outcome.email,
          }),
          outcome.created
            ? `Demande enregistrée pour ${outcome.email}. Un Ordonnateur doit valider votre compte et attribuer un rôle avant toute connexion.`
            : `Votre compte ${outcome.email} est encore en attente de validation par un Ordonnateur.`
        );
      }
      return loginRedirect(req, {
        gmail: outcome.created ? "inscrit" : "attente",
        email: outcome.email,
      });
    }
    case "domain_refuse": {
      if (native) {
        return htmlBridge(
          nativeDeepLink({
            status: "domain_refuse",
            email: outcome.email,
            message: outcome.message,
          }),
          outcome.message
        );
      }
      return loginRedirect(req, {
        gmail: "domaine",
        email: outcome.email,
        msg: outcome.message,
      });
    }
    case "refuse": {
      if (native) {
        return htmlBridge(
          nativeDeepLink({ status: "refuse", email: outcome.email }),
          `Inscription refusée pour ${outcome.email}. Contactez l’Ordonnateur.`
        );
      }
      return loginRedirect(req, { gmail: "refuse", email: outcome.email });
    }
    case "session_limit": {
      if (native) {
        return htmlBridge(
          nativeDeepLink({
            status: "error",
            message: outcome.message,
          }),
          outcome.message
        );
      }
      return loginRedirect(req, {
        gmail: "sessions",
        msg: outcome.message,
      });
    }
    case "ok": {
      if (native) {
        return htmlBridge(
          nativeDeepLink({
            status: "ok",
            token: outcome.result.token,
            expireLe: outcome.result.expireLe,
          }),
          `Connexion réussie (${outcome.result.user.nomComplet}). Ouverture de l’application…`
        );
      }
      return NextResponse.redirect(new URL("/", publicOrigin(req)));
    }
    default: {
      const _exhaustive: never = outcome;
      void _exhaustive;
      return loginRedirect(req, {
        gmail: "erreur",
        msg: "Résultat Google inattendu.",
      });
    }
  }
}
