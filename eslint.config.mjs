import next from "eslint-config-next";

const config = [...next, { ignores: [".next/**", "node_modules/**", "prototype-reference/**"] }];
export default config;
