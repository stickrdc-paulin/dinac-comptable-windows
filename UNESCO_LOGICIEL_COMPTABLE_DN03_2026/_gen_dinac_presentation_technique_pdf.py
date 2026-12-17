# -*- coding: utf-8 -*-
"""Génère dinac-presentation-technique.pdf (A4 paysage, slides techniques)."""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

PAGE = landscape(A4)

MEDIA = Path(
    r"C:\Users\Admin\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-0d945b9d-87dd-400c-81f8-02b07606b0b1\files\media"
)
OUT_DOWNLOADS = Path(os.environ["USERPROFILE"]) / "Downloads" / "dinac-presentation-technique.pdf"
OUT_DOCS = Path(
    r"C:\Users\Admin\AppData\Local\Cursor\AgentStores\cursor_agent_stores"
    r"\bc-0d945b9d-87dd-400c-81f8-02b07606b0b1\files\docs\dinac-presentation-technique.pdf"
)
OUT_PUBLIC = Path(
    r"E:\STICKHOSTING\UNESCO_LOGICIEL_COMPTABLE_DN03_2026\dinac-comptable"
    r"\public\downloads\dinac-presentation-technique.pdf"
)

NAVY = HexColor("#0B2A4A")
ACCENT = HexColor("#1E6BB8")
MUTED = HexColor("#5A6A7A")
LIGHT = HexColor("#F4F7FB")
LINE = HexColor("#D5DEE8")
SOFT = HexColor("#E8EEF5")
OK = HexColor("#1B7A4E")

# Captures optionnelles (chemins relatifs à MEDIA)
SHOTS = {
    "login": "dinac-login-gmail-clean.png",
    "accueil": "dinac-admin-home.png",
    "ecritures": "dinac-ecritures-taux-readonly.png",
    "budget": "dinac-parametres-budget.png",
    "utilisateurs": "dinac-utilisateurs-ordonnateur.png",
    "etats": "dinac-etat-bilan.png",
    "taux": "dinac-parametres-deux-taux.png",
    "windows": "dinac-windows-accueil.png",
}


def wrap(c: canvas.Canvas, text: str, max_chars: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    line = ""
    for w in words:
        trial = (line + " " + w).strip()
        if len(trial) > max_chars:
            if line:
                lines.append(line)
            line = w
        else:
            line = trial
    if line:
        lines.append(line)
    return lines


def header(c: canvas.Canvas, w: float, h: float, page: int, total: int, section: str) -> None:
    c.setFillColor(LIGHT)
    c.rect(0, 0, w, h, fill=1, stroke=0)
    c.setFillColor(NAVY)
    c.rect(0, h - 14 * mm, w, 14 * mm, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(12 * mm, h - 9 * mm, "DINAC Comptable — présentation technique")
    c.setFont("Helvetica", 9)
    c.drawRightString(w - 12 * mm, h - 9 * mm, f"{page} / {total}")
    c.setFillColor(ACCENT)
    c.rect(0, h - 16 * mm, w, 2 * mm, fill=1, stroke=0)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(12 * mm, 6 * mm, "dinac.stickrdc.cd  ·  Stick RDC  ·  OHADA SYCEBNL  ·  usage formation / pilote")
    c.setFillColor(NAVY)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(12 * mm, h - 26 * mm, section)


def footer_note(c: canvas.Canvas, w: float, y: float, note: str) -> None:
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Oblique", 8)
    c.drawString(12 * mm, y, note)


def bullets(
    c: canvas.Canvas,
    x: float,
    y: float,
    items: list[str],
    *,
    max_chars: int = 95,
    leading: float = 5.2 * mm,
    font_size: int = 10,
) -> float:
    c.setFont("Helvetica", font_size)
    for item in items:
        c.setFillColor(ACCENT)
        c.circle(x + 1.2 * mm, y + 1.2 * mm, 1.1 * mm, fill=1, stroke=0)
        c.setFillColor(NAVY)
        for i, line in enumerate(wrap(c, item, max_chars)):
            c.drawString(x + 5 * mm, y, line)
            y -= leading if i == 0 else leading * 0.92
        y -= 0.6 * mm
    return y


def two_col_box(
    c: canvas.Canvas,
    x: float,
    y: float,
    box_w: float,
    box_h: float,
    title: str,
    lines: list[str],
) -> None:
    c.setFillColor(SOFT)
    c.roundRect(x, y - box_h, box_w, box_h, 3 * mm, fill=1, stroke=0)
    c.setFillColor(NAVY)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x + 4 * mm, y - 7 * mm, title)
    c.setFont("Helvetica", 9)
    ty = y - 13 * mm
    for line in lines:
        for wrapped in wrap(c, line, 48):
            c.drawString(x + 4 * mm, ty, wrapped)
            ty -= 4.4 * mm


def fit_image(path: Path, max_w: float, max_h: float) -> tuple[float, float]:
    with Image.open(path) as im:
        iw, ih = im.size
    ratio = min(max_w / iw, max_h / ih)
    return iw * ratio, ih * ratio


def draw_shot(
    c: canvas.Canvas,
    key: str,
    x: float,
    y: float,
    max_w: float,
    max_h: float,
) -> None:
    fname = SHOTS.get(key)
    if not fname:
        return
    path = MEDIA / fname
    if not path.exists() or path.stat().st_size < 1000:
        return
    iw, ih = fit_image(path, max_w, max_h)
    c.setStrokeColor(LINE)
    c.setLineWidth(0.5)
    c.rect(x - 0.5, y - 0.5, iw + 1, ih + 1, fill=0, stroke=1)
    c.drawImage(str(path), x, y, width=iw, height=ih, preserveAspectRatio=True, mask="auto")


def cover(c: canvas.Canvas, w: float, h: float) -> None:
    c.setFillColor(NAVY)
    c.rect(0, 0, w, h, fill=1, stroke=0)
    c.setFillColor(ACCENT)
    c.rect(0, h - 26 * mm, w, 26 * mm, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 26)
    c.drawString(18 * mm, h - 16 * mm, "DINAC Comptable")
    c.setFont("Helvetica", 12)
    c.drawString(18 * mm, h - 22 * mm, "Présentation technique — OHADA SYCEBNL")

    c.setFont("Helvetica-Bold", 18)
    c.drawString(18 * mm, h * 0.62, "Architecture, modules, règles, rôles")
    c.setFont("Helvetica", 11)
    body = [
        "Document destiné à une lecture courte (5–10 min) : périmètre web / Windows /",
        "Android, règles comptables critiques, validation des comptes, sessions,",
        "états SYCEBNL, stack et points d’intégration.",
        "",
        "Éditeur : Stick RDC",
        "Live : https://dinac.stickrdc.cd",
        "Norme : OHADA SYCEBNL (projet / ONG)",
        "",
        "Aucun secret OAuth ni mot de passe dans ce document.",
    ]
    y = h * 0.52
    for line in body:
        c.drawString(18 * mm, y, line)
        y -= 6.2 * mm

    c.setFont("Helvetica", 9)
    c.drawString(18 * mm, 16 * mm, "Confidentiel — formation / pilote / remise technique")
    c.showPage()


def slide_perimetre(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "1. Objet & périmètre")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Suite comptable projet pour organisations OHADA SYCEBNL (ONG / bailleurs).",
            "Trois surfaces : Web (https://dinac.stickrdc.cd), Windows (Electron offline + sync), Android (APK).",
            "Cœur métier : plan SYCEBNL, écritures équilibrées, journaux, grand livre, balance, 5 états, banque, auxiliaire, RH, budget, aide, traçabilité.",
            "Hors périmètre : pas d’assistant IA intégré en premier ; pas de clone Sage 100 — vocabulaire / parcours familiers uniquement.",
        ],
        max_chars=110,
    )
    # three platform boxes
    box_y = 28 * mm
    box_h = 42 * mm
    gap = 6 * mm
    box_w = (w - 24 * mm - 2 * gap) / 3
    two_col_box(
        c,
        12 * mm,
        box_y + box_h,
        box_w,
        box_h,
        "Web",
        ["Next.js 15 + API routes", "Cookie session", "Source de vérité + sync"],
    )
    two_col_box(
        c,
        12 * mm + box_w + gap,
        box_y + box_h,
        box_w,
        box_h,
        "Windows",
        ["Electron + store local", "Offline après login", "Sync auto (pas de bouton)"],
    )
    two_col_box(
        c,
        12 * mm + 2 * (box_w + gap),
        box_y + box_h,
        box_w,
        box_h,
        "Android",
        ["APK release signé", "Même login / rôles", "CTA MAJ + version affichée"],
    )
    c.showPage()


def slide_archi(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "2. Architecture haute niveau")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "App Next.js (standalone) derrière LiteSpeed / Passenger sur Verpex — docroot /home/stickrdc/dinac.",
            "API métier sous /api/* (auth, écritures, balance, budget, sync, export, utilisateurs…).",
            "PostgreSQL (cPanel) : comptes, écritures + lignes, exercices, sessions, sync_ops, audit.",
            "Desktop Electron : outbox locale → POST /api/sync/push ; pull GET /api/sync/pull?entity=all.",
            "Auth : cookie web ou Bearer desktop/Android ; OAuth Google sans stockage de mot de passe Gmail.",
        ],
        max_chars=112,
        leading=5.5 * mm,
    )
    # simple flow boxes
    labels = [
        ("Client\nWeb / Win / And", 18 * mm),
        ("API Next.js\n/api/*", 78 * mm),
        ("PostgreSQL\nSYCEBNL", 138 * mm),
        ("Sync / outbox\ndesktop", 198 * mm),
    ]
    by = 38 * mm
    for text, x in labels:
        c.setFillColor(SOFT)
        c.roundRect(x, by, 48 * mm, 28 * mm, 3 * mm, fill=1, stroke=0)
        c.setFillColor(NAVY)
        c.setFont("Helvetica-Bold", 9)
        for i, line in enumerate(text.split("\n")):
            c.drawCentredString(x + 24 * mm, by + 16 * mm - i * 5 * mm, line)
    c.setStrokeColor(ACCENT)
    c.setLineWidth(1.5)
    for x in (66 * mm, 126 * mm, 186 * mm):
        c.line(x, by + 14 * mm, x + 12 * mm, by + 14 * mm)
    footer_note(c, w, 18 * mm, "Build local → tarball → SCP Verpex · pas de next build sur le serveur.")
    c.showPage()


def slide_modules(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "3. Modules fonctionnels (présents dans le code)")
    left = [
        ("Saisie", "/ecritures — pièces équilibrées, multi-devises, axes projet/fonds/bailleur"),
        ("Journaux", "/journaux — consultation flux par type (achat, banque, OD…)"),
        ("Grand livre", "/grand-livre — mouvements par compte"),
        ("Balance", "/balance — soldes débit / crédit"),
        ("5 états", "/etats — emplois–ressources, exécution budgétaire, reco trésorerie, bilan, CDR"),
        ("Banque", "/banque — comptes, import CSV, pointage"),
    ]
    right = [
        ("Auxiliaire", "/auxiliaire — tiers + lettrage"),
        ("Plan", "/plan-comptable — comptes SYCEBNL"),
        ("RH", "/rh + /parametres-rh — agents, paiements masse, SMIG"),
        ("Change", "/parametres-change — taux achat / vente USD (admin)"),
        ("Budget", "/parametres-budget — lignes prévisionnelles (pilotage)"),
        ("Aide / droits", "/aide · /utilisateurs · /export · /tracabilite"),
    ]
    y = h - 34 * mm
    c.setFont("Helvetica-Bold", 10)
    c.setFillColor(ACCENT)
    c.drawString(12 * mm, y, "Cœur comptable")
    c.drawString(w / 2 + 2 * mm, y, "Pilotage & annexes")
    y -= 7 * mm
    for i in range(max(len(left), len(right))):
        if i < len(left):
            title, desc = left[i]
            c.setFillColor(NAVY)
            c.setFont("Helvetica-Bold", 9)
            c.drawString(12 * mm, y, title)
            c.setFont("Helvetica", 8)
            c.setFillColor(MUTED)
            c.drawString(12 * mm, y - 4 * mm, wrap(c, desc, 55)[0])
        if i < len(right):
            title, desc = right[i]
            c.setFillColor(NAVY)
            c.setFont("Helvetica-Bold", 9)
            c.drawString(w / 2 + 2 * mm, y, title)
            c.setFont("Helvetica", 8)
            c.setFillColor(MUTED)
            c.drawString(w / 2 + 2 * mm, y - 4 * mm, wrap(c, desc, 55)[0])
        y -= 11 * mm
    footer_note(c, w, 14 * mm, "Liste alignée sur src/app/* — pas de modules inventés.")
    c.showPage()


def slide_regles(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "4. Règles comptables critiques")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Équilibre écriture : |débit − crédit| < 0,005 FC et débit > 0 (SQL verifier_equilibre_ecriture + API).",
            "Fonds préalables classe 5 : une sortie de trésorerie (crédit banque/caisse/mobile) exige un solde disponible suffisant — refus HTTP 400 « Fonds insuffisants… ».",
            "Hors contrôle fonds : classes 1–4, 6–7 (capitaux, tiers, charges, produits…) — un débit n’exige pas de caisse.",
            "Deux taux admin distincts (FC pour 1 USD) : achat (USD→CDF) et vente (paire CDF→USD) — jamais miroir 1÷x.",
            "Seul l’Ordonnateur valide les taux (/parametres-change). Sur /ecritures : champs lecture seule.",
            "Contrevaleur CDF des lignes USD = toujours le taux d’achat admin du jour.",
        ],
        max_chars=108,
        leading=5.4 * mm,
    )
    draw_shot(c, "taux", w - 95 * mm, 16 * mm, 82 * mm, 48 * mm)
    draw_shot(c, "ecritures", 12 * mm, 16 * mm, 82 * mm, 48 * mm)
    c.showPage()


def slide_budget(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "5. Budget vs plan comptable")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Le plan comptable SYCEBNL reste la base de saisie ; le budget est un outil de pilotage.",
            "Paramétrage budget (/parametres-budget, API /api/budget) : Ordonnateur ou Validateur seulement.",
            "Préparateur / Vérificateur / Lecteur : lecture du budget — la saisie d’écritures n’est jamais bloquée par un dépassement budgétaire.",
            "État « exécution budgétaire » : prévisionnel (budget_lignes) vs réalisé (mouvements par préfixe), écarts et %.",
            "Seed de lignes type à l’ouverture d’exercice (ACH, SRV, RH, AUT, SUB, RES).",
            "Droits écriture plan : Ordonnateur / Validateur (canWriteComptes) — distinct du droit de saisie écritures.",
        ],
        max_chars=110,
        leading=5.2 * mm,
    )
    draw_shot(c, "budget", w - 100 * mm, 14 * mm, 88 * mm, 52 * mm)
    c.showPage()


def slide_roles(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "6. Cinq niveaux + validation comptes Gmail")
    roles = [
        ("Ordonnateur", "administrateur", "Pilotage, users, taux, budget, RH, validation inscriptions"),
        ("Validateur", "validateur", "Plan, saisie, budget, banque, états — pas la gestion des comptes nominatifs"),
        ("Préparateur", "saisie", "Écritures + tiers + RH agents — pas plan / budget / banque"),
        ("Vérificateur", "tresorerie", "Banque / pointage — pas de saisie d’écritures ni RH écriture"),
        ("Lecteur", "consultation", "Consultation + exports CSV — aucune écriture"),
    ]
    y = h - 32 * mm
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(12 * mm, y, "Libellé métier")
    c.drawString(48 * mm, y, "Clé technique")
    c.drawString(88 * mm, y, "Périmètre")
    y -= 2 * mm
    c.setStrokeColor(LINE)
    c.line(12 * mm, y, w - 12 * mm, y)
    y -= 6 * mm
    for label, key, desc in roles:
        c.setFillColor(NAVY)
        c.setFont("Helvetica-Bold", 9)
        c.drawString(12 * mm, y, label)
        c.setFont("Helvetica", 8)
        c.setFillColor(ACCENT)
        c.drawString(48 * mm, y, key)
        c.setFillColor(MUTED)
        c.drawString(88 * mm, y, desc)
        y -= 6.5 * mm

    y -= 2 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Tout nouveau compte (Gmail ou inscription) : inscription_statut = en_attente, actif = false — aucun accès opérationnel.",
            "L’Ordonnateur voit les demandes sur /utilisateurs, choisit un des 5 niveaux, puis Valider (ou Refuser).",
            "OAuth Google : auth_provider = google, mot_de_passe NULL — pas de mot de passe Gmail stocké.",
            "Rôle technique provisoire en base pour une demande : consultation (non utilisable tant que non validé).",
        ],
        max_chars=110,
        leading=5 * mm,
        font_size=9,
    )
    draw_shot(c, "utilisateurs", w - 92 * mm, 12 * mm, 80 * mm, 42 * mm)
    c.showPage()


def slide_sessions(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "7. Sessions (max 2, catégories distinctes)")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Maximum 2 sessions actives par utilisateur.",
            "Catégories : web | windows | android — une seule session par catégorie.",
            "Tentative d’une 2ᵉ session même catégorie → refus (déconnecter l’autre d’abord).",
            "3ᵉ session toutes catégories confondues → refus max atteint.",
            "Web : cookie HttpOnly ; Windows / Android : token Bearer + deep link dinac:// après OAuth navigateur.",
            "Login online obligatoire pour démarrer ; reprise offline Windows ensuite (règle produit).",
        ],
        max_chars=108,
        leading=5.5 * mm,
    )
    two_col_box(
        c,
        12 * mm,
        58 * mm,
        85 * mm,
        36 * mm,
        "Exemple OK",
        ["Session web + session Windows", "ou web + Android", "(catégories différentes)"],
    )
    two_col_box(
        c,
        105 * mm,
        58 * mm,
        95 * mm,
        36 * mm,
        "Exemple KO",
        ["Deux sessions web", "ou 3 devices (web+win+and)", "→ message clair côté API"],
    )
    c.showPage()


def slide_etats(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "8. Cinq états financiers SYCEBNL")
    etats = [
        ("1", "Emplois–ressources", "classes 7 (ressources) vs 6 + immo. cl. 2", "?type=emplois-ressources"),
        ("2", "Exécution budgétaire", "prévisionnel vs réalisé, écarts %", "?type=execution-budgetaire"),
        ("3", "Réconciliation trésorerie", "ouverture / mvt / clôture classe 5", "?type=reco-tresorerie"),
        ("4", "Bilan", "actif / passif / patrimoine projet", "?type=bilan"),
        ("5", "Compte d’exploitation", "charges hors 68x–69x + ressources ; solde ≈ 0", "?type=compte-exploitation"),
    ]
    y = h - 34 * mm
    for num, title, desc, q in etats:
        c.setFillColor(ACCENT)
        c.circle(18 * mm, y + 1.5 * mm, 4 * mm, fill=1, stroke=0)
        c.setFillColor(white)
        c.setFont("Helvetica-Bold", 10)
        c.drawCentredString(18 * mm, y, num)
        c.setFillColor(NAVY)
        c.setFont("Helvetica-Bold", 11)
        c.drawString(28 * mm, y + 1 * mm, title)
        c.setFont("Helvetica", 9)
        c.setFillColor(MUTED)
        c.drawString(28 * mm, y - 4.5 * mm, desc)
        c.setFillColor(ACCENT)
        c.setFont("Helvetica", 8)
        c.drawString(w - 95 * mm, y - 1 * mm, f"/etats{q}")
        y -= 14 * mm
    footer_note(
        c,
        w,
        16 * mm,
        "Exports CSV : /api/export/{type} · vue groupée : /etats?type=tout · impression PDF depuis la page.",
    )
    draw_shot(c, "etats", w - 100 * mm, 22 * mm, 88 * mm, 40 * mm)
    c.showPage()


def slide_securite(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "9. Sécurité & déploiement")
    y = h - 34 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Hébergement : Verpex (stickrdc) · dinac.stickrdc.cd · SSL Let’s Encrypt · Node 20 Passenger.",
            "Build Next.js standalone en local, upload tarball — éviter npm install / next build sur le serveur (quota).",
            "Secrets uniquement dans .env serveur (jamais dans le PDF ni le dépôt public) :",
        ],
        max_chars=110,
        leading=5.2 * mm,
    )
    c.setFillColor(SOFT)
    c.roundRect(18 * mm, y - 38 * mm, w - 36 * mm, 36 * mm, 3 * mm, fill=1, stroke=0)
    c.setFillColor(NAVY)
    c.setFont("Courier", 9)
    env_lines = [
        "GOOGLE_CLIENT_ID=…",
        "GOOGLE_CLIENT_SECRET=…",
        "GOOGLE_REDIRECT_URI=https://dinac.stickrdc.cd/api/auth/google/callback",
        "DINAC_PUBLIC_URL=https://dinac.stickrdc.cd",
        "AUTH_SECRET=…   DATABASE_URL=…",
    ]
    ey = y - 8 * mm
    for line in env_lines:
        c.drawString(24 * mm, ey, line)
        ey -= 5 * mm
    y = ey - 4 * mm
    bullets(
        c,
        12 * mm,
        y,
        [
            "OAuth : redirect URI à déclarer dans Google Cloud Console (même client Web pour Win/Android via navigateur).",
            "Comptes démo affichés sur login (préférence produit) — à rotationner avant remise client finale.",
            "Audit : /tracabilite pour connexions et actions sensibles.",
        ],
        max_chars=110,
        leading=5 * mm,
        font_size=9,
    )
    c.showPage()


def slide_stack(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "10. Stack & points d’intégration")
    y = h - 34 * mm
    col1 = [
        "Next.js 15 · React 19 · TypeScript",
        "PostgreSQL + pg · bcryptjs · zod",
        "Electron (dinac-desktop) · APK Android",
        "Version app web exposée : 0.1.1",
    ]
    col2 = [
        "/login — démo + Gmail",
        "/utilisateurs — demandes en_attente",
        "/parametres-budget — lignes budget",
        "/etats — 5 états SYCEBNL",
        "/ecritures · /journaux · /grand-livre · /balance",
        "/parametres-change · /rh · /aide",
        "/api/auth/google/* · /api/sync/* · /api/budget",
    ]
    two_col_box(c, 12 * mm, h - 32 * mm, 100 * mm, 55 * mm, "Stack", col1)
    two_col_box(c, 118 * mm, h - 32 * mm, 155 * mm, 55 * mm, "Chemins utiles", col2)
    y = h - 100 * mm
    y = bullets(
        c,
        12 * mm,
        y,
        [
            "Téléchargements : /downloads/DINAC-Comptable-Setup.exe · APK via releases Android · ce PDF dans /downloads/.",
            "Smoke typique : login → saisie équilibrée → balance → états → validation user Gmail (Ordonnateur).",
            "Statut OAuth : GET /api/auth/google/status → {\"enabled\": true} si .env complet.",
        ],
        max_chars=112,
        leading=5.2 * mm,
    )
    draw_shot(c, "login", 12 * mm, 12 * mm, 70 * mm, 38 * mm)
    draw_shot(c, "windows", 90 * mm, 12 * mm, 70 * mm, 38 * mm)
    draw_shot(c, "accueil", 168 * mm, 12 * mm, 70 * mm, 38 * mm)
    c.showPage()


def slide_synthese(c: canvas.Canvas, w: float, h: float, page: int, total: int) -> None:
    header(c, w, h, page, total, "11. Synthèse — prêt formation / pilote")
    checks = [
        "Web live HTTPS + modules métier (saisie → états) opérationnels",
        "Règles critiques codées : équilibre 0,005 FC, fonds classe 5, taux achat/vente admin",
        "Budget = pilotage (non-blocage saisie) ; droits Ordonnateur/Validateur clairs",
        "5 rôles + file d’attente Gmail en_attente validée par Ordonnateur",
        "Sessions max 2 / catégories web·windows·android",
        "Clients Windows & Android avec sync / MAJ ; Aide FAQ in-app",
        "Déploiement Verpex documenté ; secrets hors dépôt",
    ]
    y = h - 34 * mm
    for item in checks:
        c.setFillColor(OK)
        c.setFont("Helvetica-Bold", 12)
        c.drawString(14 * mm, y, "✓")
        c.setFillColor(NAVY)
        c.setFont("Helvetica", 10)
        for line in wrap(c, item, 105):
            c.drawString(22 * mm, y, line)
            y -= 5 * mm
        y -= 2.5 * mm

    c.setFillColor(SOFT)
    c.roundRect(12 * mm, 16 * mm, w - 24 * mm, 28 * mm, 3 * mm, fill=1, stroke=0)
    c.setFillColor(NAVY)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(18 * mm, 34 * mm, "Prochaines étapes typiques pilote")
    c.setFont("Helvetica", 9)
    c.drawString(
        18 * mm,
        26 * mm,
        "Formation Ordonnateur (taux, users, budget) → atelier saisie Préparateur → contrôle Vérificateur banque → restitution 5 états.",
    )
    c.drawString(
        18 * mm,
        20 * mm,
        "Confirmer URI OAuth en Console Google si besoin · rotationner mots de passe démo avant remise client.",
    )
    c.showPage()


def main() -> None:
    OUT_DOWNLOADS.parent.mkdir(parents=True, exist_ok=True)
    OUT_DOCS.parent.mkdir(parents=True, exist_ok=True)
    OUT_PUBLIC.parent.mkdir(parents=True, exist_ok=True)

    slides = [
        slide_perimetre,
        slide_archi,
        slide_modules,
        slide_regles,
        slide_budget,
        slide_roles,
        slide_sessions,
        slide_etats,
        slide_securite,
        slide_stack,
        slide_synthese,
    ]
    total = 1 + len(slides)  # cover + content

    c = canvas.Canvas(str(OUT_DOWNLOADS), pagesize=PAGE)
    w, h = PAGE
    cover(c, w, h)
    for i, fn in enumerate(slides, start=2):
        fn(c, w, h, i, total)
    c.save()

    data = OUT_DOWNLOADS.read_bytes()
    OUT_DOCS.write_bytes(data)
    OUT_PUBLIC.write_bytes(data)

    print(f"PDF={OUT_DOWNLOADS}")
    print(f"SIZE={OUT_DOWNLOADS.stat().st_size}")
    print(f"PAGES={total}")
    print(f"DOCS={OUT_DOCS}")
    print(f"PUBLIC={OUT_PUBLIC}")


if __name__ == "__main__":
    main()
