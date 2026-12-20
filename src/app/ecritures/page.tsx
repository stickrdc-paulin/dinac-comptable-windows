import { redirect } from "next/navigation";

export default async function EcrituresPage({
  searchParams,
}: {
  searchParams: Promise<{ journal?: string }>;
}) {
  const sp = await searchParams;
  const journal = sp.journal ? `?journal=${encodeURIComponent(sp.journal)}` : "";
  redirect(`/saisie-assistee${journal}`);
}
