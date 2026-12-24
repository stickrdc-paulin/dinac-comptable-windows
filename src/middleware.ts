import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  MESSAGE_HORS_CANAL,
  isPortePostHorsCanal,
} from "@/lib/canal-journal";

/**
 * CORS pour clients natifs Capacitor (origin https://localhost)
 * et deep-link handoff. Le web same-origin n’est pas impacté.
 */
const ALLOWED_ORIGINS = new Set([
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "ionic://localhost",
  "https://dinac.stickrdc.cd",
]);

function corsOrigin(req: NextRequest): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  // Schémas Capacitor / WebView locaux
  if (
    /^(https?|capacitor|ionic):\/\/localhost(?::\d+)?$/i.test(origin) ||
    origin === "null"
  ) {
    return origin === "null" ? "*" : origin;
  }
  return null;
}

function applyCors(res: NextResponse, origin: string | null) {
  if (!origin) return res;
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Accept, X-Requested-With, X-Dinac-Livres"
  );
  res.headers.set("Access-Control-Max-Age", "86400");
  res.headers.append("Vary", "Origin");
  return res;
}

export function middleware(req: NextRequest) {
  const origin = corsOrigin(req);

  if (req.method === "OPTIONS") {
    return applyCors(new NextResponse(null, { status: 204 }), origin);
  }

  if (req.method === "POST" && isPortePostHorsCanal(req.nextUrl.pathname)) {
    return applyCors(
      NextResponse.json(
        {
          erreur: MESSAGE_HORS_CANAL,
          canal: "journal",
          saisie: "/saisie-assistee",
        },
        { status: 410 }
      ),
      origin
    );
  }

  return applyCors(NextResponse.next(), origin);
}

export const config = {
  matcher: "/api/:path*",
};
