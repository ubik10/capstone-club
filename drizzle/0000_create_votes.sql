CREATE TABLE "votes" (
  "voter_id" TEXT PRIMARY KEY NOT NULL,
  "project_id" INTEGER NOT NULL CHECK ("project_id" BETWEEN 10 AND 21)
);
