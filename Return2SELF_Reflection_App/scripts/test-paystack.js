// Mock Paystack's documented responses. Never contacts Paystack, never reads real credentials,
// and never writes to the project's production database.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const path = require("node:path");
const temp = mkdtempSync(path.join(tmpdir(),"r2s-paystack-"));
Object.assign(process.env,{
  DATABASE_FILE:path.join(temp,"test.db"), ENTRY_ENCRYPTION_KEY:crypto.randomBytes(32).toString("base64"),
  CHECKOUT_PROVIDER:"paystack", PAYSTACK_MODE:"test",PAYSTACK_SECRET_KEY:"sk_test_mock_only",
  PAYSTACK_PUBLIC_KEY:"pk_test_mock_only",PAYSTACK_PLAN_CODE:"PLN_testmock",
  PAYSTACK_CURRENCY:"ZAR",PAYSTACK_ALLOW_LIVE:"false",NODE_ENV:"development",SITE_URL:"http://localhost:3000",
});
const {db,now}=require("../src/db");
const ps=require("../src/paystack");
const config=require("../src/config");
const {hashPassword}=require("../src/security");
const refDate = new Date().toISOString();
const plan={plan_code:"PLN_testmock",domain:"test",amount:9900,currency:"ZAR",interval:"monthly",invoice_limit:0};
let currentPlan={...plan}, remotePayment={}, initCalls=0, cancelCalls=0, checks=0;
const check=(value,expected,label)=>{assert.deepEqual(value,expected,label);checks++;};
const reject=async (fn,pattern)=>{await assert.rejects(fn,pattern);checks++;};
const user=(id)=>db.prepare("SELECT * FROM users WHERE id=?").get(id);
const signup=(id,email)=>{
  db.prepare("INSERT INTO users(id,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?)").run(id,email,hashPassword("PasswordTest123"),"Tester",now());
  db.prepare("INSERT INTO cart_items(user_id,product_id,added_at) VALUES(?,'premium-monthly',?)").run(id,now());
};
global.fetch=async (url,options)=>{
  assert.ok(url.startsWith("https://api.paystack.co/"));
  assert.equal(options.headers.Authorization,"Bearer sk_test_mock_only");
  const endpoint=url.replace("https://api.paystack.co","");
  let data;
  if(endpoint.startsWith("/plan/")) data=currentPlan;
  else if(endpoint==="/transaction/initialize") {
    initCalls++;
    const b=JSON.parse(options.body);
    assert.equal(b.amount,"9900");assert.equal(b.currency,"ZAR");assert.equal(b.plan,"PLN_testmock");
    assert.deepEqual(b.channels,["card"]);
    remotePayment[b.reference]={domain:"test",status:"pending",reference:b.reference,amount:9900,currency:"ZAR",customer:{email:b.email,customer_code:"CUS_mock"},paid_at:refDate,plan:plan};
    data={reference:b.reference,authorization_url:"https://checkout.paystack.com/mocktoken"};
  } else if(endpoint.startsWith("/transaction/verify/")) data=remotePayment[decodeURIComponent(endpoint.split("/").pop())];
  else if(endpoint==="/subscription/disable"){
    cancelCalls++;
    assert.deepEqual(JSON.parse(options.body),{code:"SUB_mock",token:"mock-token"});
    data={};
  } else throw new Error("Unexpected network endpoint");
  return {ok:!!data,json:async()=>({status:!!data,data})};
};
(async()=>{
  signup("a","test-a@example.test");signup("b","test-b@example.test");
  check(ps.configured(),true,"matching test keys");
  config.paystack.mode="live";
  check(ps.configured(),false,"live disabled");
  config.paystack.mode="test";
  currentPlan={...plan,amount:100};
  await reject(()=>ps.initialize(user("a")),/must be R99/);
  check(initCalls,0,"invalid plan cannot charge");
  currentPlan=plan;
  const checkout=await ps.initialize(user("a"));
  check(checkout.authorization_url,"https://checkout.paystack.com/mocktoken","hosted checkout");
  const reference=ps.pendingFor("a").reference;
  check(await ps.initialize(user("a")),checkout,"reuse pending checkout");
  check(initCalls,1,"no duplicate initialization");
  await reject(()=>ps.verifyInitial(reference,"b"),/Payment not found/);
  check((await ps.verifyInitial(reference,"a")).status,"pending","pending is not premium");
  check(user("a").premium_until,null,"no entitlement before verification");
  remotePayment[reference].status="success";remotePayment[reference].amount=100;
  await reject(()=>ps.verifyInitial(reference,"a"),/do not match/);
  check(user("a").premium_until,null,"wrong amount rejected");
  remotePayment[reference].amount=9900;
  const subEvent={event:"subscription.create",data:{domain:"test",plan,amount:9900,customer:{email:"test-a@example.test",customer_code:"CUS_mock"},subscription_code:"SUB_mock",email_token:"mock-token"}};
  const raw=Buffer.from(JSON.stringify(subEvent));
  const sig=crypto.createHmac("sha512","sk_test_mock_only").update(raw).digest("hex");
  check(ps.signatureValid(raw,sig),true,"valid signature");
  check(ps.signatureValid(Buffer.concat([raw,Buffer.from(" ")]),sig),false,"altered message rejected");
  check(ps.signatureValid(raw,"bad"),false,"bad signature rejected");
  await ps.handleEvent(subEvent);await ps.handleEvent(subEvent);
  check(ps.activeSubscription("a").code,"SUB_mock","subscription bound idempotently");
  check(user("a").premium_until,null,"subscription.create alone cannot unlock");
  check((await ps.verifyInitial(reference,"a")).status,"paid","verified payment");
  check(user("a").subscription_status,"active","verified membership active");
  check(db.prepare("SELECT count(*) n FROM cart_items WHERE user_id='a'").get().n,0,"cart cleared");
  const paidUntil=user("a").premium_until;
  await ps.handleEvent({event:"charge.success",data:{reference}});
  check(user("a").premium_until,paidUntil,"callback and webhook do not double extend");
  const renewRef="mock-renewal";
  remotePayment[renewRef]={...remotePayment[reference],reference:renewRef,paid_at:new Date(Date.parse(refDate)+31*86400000).toISOString()};
  const invoice={event:"invoice.update",data:{domain:"test",status:"success",paid:true,customer:{email:"test-a@example.test"},subscription:{subscription_code:"SUB_mock"},transaction:{reference:renewRef}}};
  await ps.handleEvent(invoice);
  check(user("a").premium_until>paidUntil,true,"verified renewal extends access");
  const renewedUntil=user("a").premium_until;
  await ps.handleEvent(invoice);
  check(user("a").premium_until,renewedUntil,"duplicate renewal does not extend");
  await ps.cancel("a");
  check(cancelCalls,1,"cancel calls provider");
  check(user("a").subscription_status,"cancelled","cancelled status");
  check(user("a").premium_until,renewedUntil,"paid access retained");
  await ps.handleEvent(subEvent);
  check(user("a").subscription_status,"cancelled","late create cannot reactivate");
  check(user("b").premium_until,null,"other account isolated");
  console.log(`${checks} Paystack mock checks passed. No live or external payments.`);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{db.close();rmSync(temp,{recursive:true,force:true});});
