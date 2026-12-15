"use client";

import { useEffect, useState } from "react";

/** Bandeau Connecté / Hors ligne (préférence Project — parité apps natives). */
export function ConnectionStatus() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    function sync() {
      setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    }
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return (
    <div
      className={`conn-banner ${online ? "online" : "offline"}`}
      role="status"
      aria-live="polite"
      data-online={online ? "1" : "0"}
    >
      <strong>{online ? "Connecté" : "Hors ligne"}</strong>
      <span>
        {online
          ? "Réseau disponible · travail sur le serveur"
          : "Pas de réseau · réessayez dès le retour Internet"}
      </span>
    </div>
  );
}
