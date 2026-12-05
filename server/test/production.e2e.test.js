'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const app=require('../src/server');
let server,base;
test.before(async()=>{server=app.listen(0);await new Promise(resolve=>server.once('listening',resolve));base='http://127.0.0.1:'+server.address().port;});
test.after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));});
test('liveness responds without requiring a database',async()=>{
 const response=await fetch(base+'/api/health/live'),body=await response.json();
 assert.equal(response.status,200);assert.equal(body.status,'alive');
 assert.ok(response.headers.get('x-request-id'));assert.equal(body.requestId,response.headers.get('x-request-id'));
});
test('readiness reports disconnected database',async()=>{
 const response=await fetch(base+'/api/health/ready'),body=await response.json();
 assert.equal(response.status,503);assert.equal(body.status,'not_ready');assert.equal(body.database,'unavailable');
});
test('unknown routes return structured errors and a correlation id',async()=>{
 const response=await fetch(base+'/api/does-not-exist'),body=await response.json();
 assert.equal(response.status,404);assert.equal(body.error.code,'ROUTE_NOT_FOUND');
 assert.equal(body.requestId,response.headers.get('x-request-id'));
});
test('malformed JSON returns a safe structured client error',async()=>{
 const response=await fetch(base+'/api/checkins',{method:'POST',headers:{'content-type':'application/json'},body:'{invalid'});
 const body=await response.json();assert.equal(response.status,400);assert.equal(body.error.code,'INVALID_JSON');assert.ok(body.requestId);
});
test('metrics endpoint requires a monitoring bearer token',async()=>{
 const original=process.env.METRICS_TOKEN;process.env.METRICS_TOKEN='phase-six-test-token';
 try{
  const denied=await fetch(base+'/api/metrics');assert.equal(denied.status,404);
  const allowed=await fetch(base+'/api/metrics',{headers:{authorization:'Bearer phase-six-test-token'}});
  const body=await allowed.json();assert.equal(allowed.status,200);assert.equal(body.service,'MindMetric API');
  assert.ok(body.requests.requests>=1);assert.ok(body.memoryBytes.rss>0);
 }finally{if(original===undefined)delete process.env.METRICS_TOKEN;else process.env.METRICS_TOKEN=original;}
});
