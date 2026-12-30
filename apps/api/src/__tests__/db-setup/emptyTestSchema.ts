import prisma from "../../prisma";
import { assertTestDatabase } from "./testDb";

/** Empty testdata and the run tables of testrecord. Test database only. */
export const emptyTestSchema = async () => {
  assertTestDatabase();
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE testdata.test_fixture, testrecord.test_version, testrecord.web_single_run, testrecord.app_single_run RESTART IDENTITY CASCADE"
  );
};
