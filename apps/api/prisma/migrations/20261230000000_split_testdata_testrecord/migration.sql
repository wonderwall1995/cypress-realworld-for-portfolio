-- testschema held both what tests put in and what came out. The rows stay: only names and places change.
ALTER SCHEMA "testschema" RENAME TO "testrecord";
CREATE SCHEMA "testdata";
ALTER TYPE "testrecord"."TestPerson" SET SCHEMA "testdata";
ALTER TABLE "testrecord"."test_fixture" SET SCHEMA "testdata";
ALTER TABLE "testrecord"."test_fixture_person" SET SCHEMA "testdata";
-- a value added here cannot be used in the same migration
ALTER TYPE "testrecord"."CodeResultStatus" ADD VALUE 'running' BEFORE 'passed';
