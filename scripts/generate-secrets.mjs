import { randomBytes } from "node:crypto";

const randomKey = () => randomBytes(32).toString("base64url");
const signingKeys = { activeKeyId: "v1", keys: { v1: randomKey() } };

console.log(`LOCAL_AUTH_PEPPER=${randomKey()}`);
console.log(`LOCAL_AUTH_SETUP_TOKEN=${randomKey()}`);
console.log(`MCP_DOWNLOAD_SIGNING_KEYS=${JSON.stringify(signingKeys)}`);
