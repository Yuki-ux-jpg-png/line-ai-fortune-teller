const base=process.env.APP_BASE_URL;
if(!base)throw new Error('APP_BASE_URL is required');
try {
 const r=await fetch(new URL('/health/worker',base),{signal:AbortSignal.timeout(60000),redirect:"error"});
 const health=await r.json();
 if(!r.ok||health.ok!==true) {
   const reason = ["worker_stale","queue_overdue","worker_health_unavailable"].includes(health.reason)
     ? health.reason : "unexpected_response";
   console.error("JP worker unhealthy", {status:r.status, reason});
   process.exitCode=1;
 } else
 console.log('JP worker health: healthy');
} catch (error) {console.error('JP worker health request failed', {timeout:error?.name === 'TimeoutError'});process.exitCode=1;}
