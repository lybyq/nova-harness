CREATE TABLE "work_designs" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "document" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "publishedVersion" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "work_designs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_design_releases" (
  "designId" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "document" JSONB NOT NULL,
  "plan" JSONB NOT NULL,
  "checksum" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "work_design_releases_pkey" PRIMARY KEY ("designId","version")
);
CREATE INDEX "work_design_releases_designId_publishedAt_idx"
  ON "work_design_releases"("designId", "publishedAt");
ALTER TABLE "work_design_releases" ADD CONSTRAINT "work_design_releases_designId_fkey"
  FOREIGN KEY ("designId") REFERENCES "work_designs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
