import {test} from "node:test";
import assert from "node:assert/strict";
import {readHealth} from "../scripts/read-health.mjs";
const sleep=async()=>{};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json"}});
test("retry temporary rate-limited read-only health request with bounded delay",async()=>{
 const waits=[], requests=[];
 const result=await readHealth("https://example.test/health",{sleep:async ms=>waits.push(ms),fetcher:async(_,options)=>{
  requests.push(options.method);
  return requests.length===1?new Response("busy",{status:429,headers:{"retry-after":"2"}}):json({webReady:true});
 }});
 assert.deepEqual(requests,["GET","GET"]);assert.deepEqual(waits,[2000]);assert.equal(result.health.webReady,true);
});
test("do not repeat real worker-unhealthy data or long retry-after",async()=>{
 let count=0;
 const bad=await readHealth("https://example.test/health/worker",{sleep,fetcher:async()=>{count++;return json({ok:false,reason:"queue_overdue"},503)}});
 assert.equal(count,1);assert.equal(bad.health.reason,"queue_overdue");
 const limited=await readHealth("https://example.test/health",{sleep,fetcher:async()=>{count++;return new Response("",{status:429,headers:{"retry-after":"600"}})}});
 assert.equal(count,2);assert.equal(limited.status,429);
});
test("a cold-start HTML response can recover once, persistent failures remain failures",async()=>{
 let count=0;
 const r=await readHealth("https://example.test/health",{sleep,fetcher:async()=>{count++;return count===1?new Response("starting",{status:503}):json({webReady:true})}});
 assert.equal(count,2);assert.equal(r.ok,true);
 const denied=await readHealth("https://example.test/health",{sleep,fetcher:async()=>new Response("denied",{status:403})});
 assert.equal(denied.ok,false);assert.equal(denied.status,403);
});
