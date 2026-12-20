import { redirect } from "next/navigation";

/**
 * Ancienne page « reçu de fonds » retirée du vocabulaire Stick.
 * Les fonds tiers passent par la saisie d’écritures (162000 / 462000 / 161000…).
 */
export default function TresorerieRedirectPage() {
  redirect("/saisie-assistee");
}
