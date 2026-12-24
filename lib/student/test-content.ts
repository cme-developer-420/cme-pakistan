/**
 * The rows of the automated live checks stay out of sight of real students. They are known by their ID, never by a name:
 * whatever the team publishes is shown, also when its title says "TEST". Notes, MCQs and flashcards follow their topic.
 * Only the accounts of the live scripts (cme.seed.* / cme.live.* / cme.test.*) see these rows.
 */
/** Topics One to Four and the mock of scripts/live-seed.mjs, as they stand in the live database. */
export const SEED_TOPICS = ["3721fea7-8872-47d3-bd36-19c608049613", "94ebb011-874f-4b80-aea6-b76b6e7312c8", "3317ecf8-9df5-4ada-9ea6-9768eb3750ed", "e85c15d8-9691-400d-9c6c-c2927c2b2cda"];
export const SEED_MOCK = "e599281d-34cc-4663-9188-9fb5547f0f7e";
/** Topics made by a live script get an ID that starts like this (testId in scripts/live-lib.mjs). */
export const TEST_ID = "7e570000";

const TEST_ACCOUNT = /^cme\.(seed|live|test)\./i, SEED = new Set([...SEED_TOPICS, SEED_MOCK]);
const seesTest = (email: string) => TEST_ACCOUNT.test(email);
/** May this student see the topic or mock exam with this ID? Everything of the team: yes. */
export const showsTo = (email: string, id: string) => (!SEED.has(id) && !id.startsWith(TEST_ID)) || seesTest(email);
