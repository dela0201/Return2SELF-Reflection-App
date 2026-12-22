// Offline diagnostic: never contacts Paystack and never prints credential values.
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
const noPlaceholder=v=>typeof v==="string" && !!v && !/(your_|placeholder|xxxxx)/i.test(v);
const mode=env.PAYSTACK_MODE || "test";
const publicOk=!env.PAYSTACK_PUBLIC_KEY || (noPlaceholder(env.PAYSTACK_PUBLIC_KEY) && env.PAYSTACK_PUBLIC_KEY.startsWith("pk_"+mode+"_"));
check(exists || env.NODE_ENV==="production",".env or production environment","Run npm run setup");
check(!duplicates.size,"No duplicate configuration variables","Remove duplicate definitions");
check(keyValid(env.ENTRY_ENCRYPTION_KEY),"Journal encryption key","Run npm run setup if fresh; restore original key if database exists");
check(env.CHECKOUT_PROVIDER==="paystack","Paystack selected","Set CHECKOUT_PROVIDER=paystack");
check(["test","live"].includes(mode),"Valid Paystack mode","Set PAYSTACK_MODE=test for testing");
check(noPlaceholder(env.PAYSTACK_SECRET_KEY) && env.PAYSTACK_SECRET_KEY.startsWith("sk_"+mode+"_"),"Secret key matches selected mode","Use the matching key, not a placeholder");
check(publicOk,"Public key matches selected mode (optional for hosted checkout)","Use matching pk_test_ or pk_live_ key");
check(noPlaceholder(env.PAYSTACK_PLAN_CODE) && /^PLN_[A-Za-z0-9]+$/.test(env.PAYSTACK_PLAN_CODE || ""),"Subscription plan code set","Enter the generated plan code exactly, including PLN_");
check((env.PAYSTACK_CURRENCY||"ZAR")==="ZAR","Currency ZAR","Set PAYSTACK_CURRENCY=ZAR");
if (mode==="live") check(env.PAYSTACK_ALLOW_LIVE==="true" && env.NODE_ENV==="production" && /^https:\/\//.test(env.SITE_URL||""),"Live checkout safeguards","Keep live disabled until sandbox verified; production HTTPS and explicit approval required");
else check(env.PAYSTACK_ALLOW_LIVE!=="true","Live payments disabled for testing","Set PAYSTACK_ALLOW_LIVE=false");
console.log(errors ? "\nConfiguration needs attention. The journal can still run if the encryption key is valid. No credentials were printed." : "\nLocal configuration checks passed. Actual Paystack plan/credentials and webhooks must still be tested.");
process.exitCode=errors?1:0;
