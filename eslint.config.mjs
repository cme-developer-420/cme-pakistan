import next from "eslint-config-next";

const config = [...next, { ignores: [".next/**", "node_modules/**", "docs/prototype-reference/**"] }];
export default config;
