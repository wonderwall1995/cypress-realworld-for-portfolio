import prisma from "../../prisma";
import { assertTestDatabase } from "./testDb";

/** Empty testdata and the run tables of testrecord. Test database only. */
export const emptyTestSchema = async () => {
  assertTestDatabase();
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE testdata.test_fixture, testrecord.test_version RESTART IDENTITY CASCADE"
  );
};
