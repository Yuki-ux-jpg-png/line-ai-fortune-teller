// Only read-only health GETs may be retried. Do not use this for operations,
// notifications, generations, billing, or any other request with side effects.
const transientStatus = new Set([429, 502, 503, 504]);
export async function readHealth(url, {fetcher=fetch, sleep=(ms)=>new Promise(r=>setTimeout(r,ms)), now=Date.now}={}) {
  for (let attempt=0; attempt<2; attempt++) {
    let response;
    try {
      response=await fetcher(url,{method:"GET",signal:AbortSignal.timeout(65000),redirect:"error"});
    } catch(error) {
      // A request which already exhausted the cold-start deadline should not
      // monopolize the entire scheduled worker. Report it, don't retry it.
      if(attempt===0 && error?.name!=="TimeoutError" && error?.name!=="AbortError") {
        await sleep(3000); continue;
      }
      throw error;
    }
    let health=null;
    try { health=await response.json(); } catch {}
    if(health && typeof health==="object" && !Array.isArray(health) &&
       (response.ok || health.ok===false || health.webReady===false)) {
      return {status:response.status,ok:response.ok,health};
    }
    if(attempt===0 && (transientStatus.has(response.status)||response.ok)) {
      const raw=response.headers.get("retry-after");
      const wait=raw===null ? 3000 : /^\d+$/.test(raw) ? Number(raw)*1000 : Date.parse(raw)-now();
      // Respect rate-limit instructions. A long retry-after is a failed
      // check for this run, not a reason to hammer a sleeping service.
      if(Number.isFinite(wait)&&wait<=10000) {await sleep(Math.max(1000,wait));continue;}
    }
    return {status:response.status,ok:false,health:null};
  }
}
