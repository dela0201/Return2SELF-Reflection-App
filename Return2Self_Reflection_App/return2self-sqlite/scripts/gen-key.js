// Prints a new random encryption key for ENTRY_ENCRYPTION_KEY in .env.
console.log(require("node:crypto").randomBytes(32).toString("base64"));
