import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getExerciceCourant } from "@/lib/exercice";
import { APP_BUILD_LABEL, APP_VERSION } from "@/lib/app-version";
import { AppShell } from "./AppShell";

export async function AppFrame({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const exercice = await getExerciceCourant();
  return (
    <AppShell
      user={user}
      exercice={exercice}
      appVersion={APP_VERSION}
      appBuild={APP_BUILD_LABEL}
    >
      {children}
    </AppShell>
  );
}
