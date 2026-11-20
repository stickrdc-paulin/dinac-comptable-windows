-- 5ᵉ rôle métier DAO : trésorerie / banque (enum seul — commit avant usage)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'role_utilisateur'
      AND e.enumlabel = 'tresorerie'
  ) THEN
    ALTER TYPE role_utilisateur ADD VALUE 'tresorerie';
  END IF;
END $$;
