/**
 * TEST seed data (scripts/live-seed.mjs) stays in the database for the live checks, but no real student may see it.
 * Every seed title starts with "TEST "; only the TEST accounts of the live scripts (cme.seed.* / cme.live.* / cme.test.*)
 * still see it. Once the seed is removed these two checks simply match nothing.
 */
const TEST_ACCOUNT = /^cme\.(seed|live|test)\./i;
export const seesTest = (email: string) => TEST_ACCOUNT.test(email);
export const isTestTitle = (title: string | null | undefined) => /^TEST\b/.test(title ?? "");
