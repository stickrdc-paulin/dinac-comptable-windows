/**
 * Comptes d’exposition / démo (version Stick).
 * Affichés sur login web, Android et Windows — un clic préremplit.
 */
export type DemoAccount = {
  login: string;
  password: string;
  role: string;
  label: string;
};

/** Valeurs live dinac.stickrdc.cd (admin = ProdTmp ; autres = seed). */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    login: "admin",
    password: "DinacProdTmp2026!",
    role: "administrateur",
    label: "Ordonnateur",
  },
  {
    login: "validateur",
    password: "DinacValid2026!",
    role: "validateur",
    label: "Validateur",
  },
  {
    login: "saisie1",
    password: "DinacSaisie2026!",
    role: "saisie",
    label: "Préparateur",
  },
  {
    login: "tresorerie",
    password: "DinacTreso2026!",
    role: "tresorerie",
    label: "Vérificateur",
  },
  {
    login: "lecture",
    password: "DinacLecture2026!",
    role: "consultation",
    label: "Lecteur",
  },
];
