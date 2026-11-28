-- Alerte d'inactivité : nombre de jours sans exercice fait à la maison (10 par défaut).
ALTER TABLE "cabinet" ADD COLUMN "joursAlerteInactivite" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "cabinet" ADD CONSTRAINT "cabinet_jours_alerte_check" CHECK ("joursAlerteInactivite" BETWEEN 1 AND 90);
