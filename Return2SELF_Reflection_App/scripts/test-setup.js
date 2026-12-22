// Self-contained offline checks. No user credentials or journal DB are used.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawnSync}=require("node:child_process");
const {readEnv,keyValid}=require("./setup-env");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"r2s-setup-test-"));
const template=path.join(__dirname,"..",".env.example");
let checks=0;
function check(ok,label){assert.ok(ok,label);checks++}
function fixture(label){
 const dir=path.join(tmp,label);fs.mkdirSync(path.join(dir,"scripts"),{recursive:true});
 for(const f of ["setup-env.js","check-config.js"])fs.copyFileSync(path.join(__dirname,f),path.join(dir,"scripts",f));
 fs.copyFileSync(template,path.join(dir,".env.example"));return dir;
}
const run=(dir,script,extra={})=>spawnSync(process.execPath,[path.join(dir,"scripts",script)],{cwd:dir,encoding:"utf8",env:{PATH:process.env.PATH,NODE_ENV:"development",...extra}});
try{
 const dir=fixture("fresh");
 check(run(dir,"setup-env.js").status===0,"fresh setup");
 const envPath=path.join(dir,".env");
 const initial=fs.readFileSync(envPath,"utf8");
 const v=readEnv(initial).values;
 check(keyValid(v.ENTRY_ENCRYPTION_KEY),"valid new key");
 check(!v.PAYSTACK_SECRET_KEY && !v.PAYSTACK_PLAN_CODE && v.CHECKOUT_PROVIDER==="disabled","no real credentials included");
 check(run(dir,"setup-env.js").status===0 && fs.readFileSync(envPath,"utf8")===initial,"repeat preserves key");
 const unset=run(dir,"check-config.js");
 check(unset.status===0 && unset.stdout.includes("New payments disabled") && !unset.stdout.includes(v.ENTRY_ENCRYPTION_KEY),"no gateway config needed, no key output");
 fs.appendFileSync(envPath,"\nPAYSTACK_SECRET_KEY=sk_live_mock_only\nPAYSTACK_PLAN_CODE=PLN_mock\n");
 const stale=run(dir,"check-config.js");
 check(stale.status===0 && !stale.stdout.includes("sk_live_mock_only"),"stale gateway credentials ignored without leakage");
 const production=run(dir,"check-config.js",{NODE_ENV:"production",SITE_URL:"https://example.test",DATABASE_FILE:"/var/data/return2self.db"});
 check(production.status===0,"production diagnostics pass with no required payment settings");
 const old=fixture("existing-db");fs.mkdirSync(path.join(old,"data"));fs.writeFileSync(path.join(old,"data","return2self.db"),"fake db for safety test");
 check(run(old,"setup-env.js").status===1 && !fs.existsSync(path.join(old,".env")),"existing DB protected");
 const unsafe=fixture("example-with-key");
 fs.appendFileSync(path.join(unsafe,".env.example"),"\nPAYSTACK_SECRET_KEY=sk_live_mock_only\n");
 check(run(unsafe,"setup-env.js").status===1 && !fs.existsSync(path.join(unsafe,".env")),"template with secrets rejected");
 console.log(checks+" isolated environment setup checks passed.");
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
