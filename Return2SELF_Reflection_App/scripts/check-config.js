// Offline diagnostic for this deployment: never prints credentials or contacts a gateway.
const fs=require("node:fs");
const path=require("node:path");
const {readEnv,keyValid}=require("./setup-env");
const file=path.join(__dirname,"..",".env");
const exists=fs.existsSync(file);
const {values,duplicates}=exists ? readEnv(fs.readFileSync(file,"utf8")) : {values:{},duplicates:new Set()};
const env={...values,...process.env};
let errors=0;
function check(ok,label,fix) {
  console.log((ok?"PASS":"FIX ")+"  "+label+(ok?"":" — "+fix));
  if(!ok) errors++;
}
const [major,minor]=process.versions.node.split(".").map(Number);
check(major>22 || (major===22 && minor>=13),"Compatible Node.js version","Install Node.js 22.13+; 24.24.0 is recommended");
check(exists || env.NODE_ENV==="production",".env or production environment","Run npm run setup");
check(!duplicates.size,"No duplicate configuration variables","Remove duplicate definitions");
check(keyValid(env.ENTRY_ENCRYPTION_KEY),"Journal encryption key","Run npm run setup if fresh; restore original key if database exists");
if(env.NODE_ENV==="production") {
  let urlOk=false;try{urlOk=new URL(env.SITE_URL).protocol==="https:"}catch{}
  check(urlOk,"Public HTTPS site URL","Set SITE_URL to your deployed https:// address");
  check(typeof env.DATABASE_FILE==="string" && path.isAbsolute(env.DATABASE_FILE),"Absolute database path","On Render use /var/data/return2self.db and attach a disk at /var/data.");
}
console.log("PASS  New payments disabled — no gateway keys or plan code required.");
console.log(errors ? "\nConfiguration needs attention. No credentials were printed." : "\nConfiguration checks passed. You can run npm start.");
process.exitCode=errors?1:0;
