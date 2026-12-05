(function(){
  'use strict';
  function root(){
    return String(window.MINDMETRIC_API_ROOT || window.MINDMETRIC_API_URL || 'https://mindmetric-egrl.onrender.com').replace(/\\/+$/,'');
  }
  async function request(path, options={}){
    const {authRequired=true,headers={},...fetchOptions}=options;
    const url=/^https?:\\/\\//i.test(path)?path:root()+(path.startsWith('/')?path:'/'+path);
    const requestHeaders={Accept:'application/json',...headers};
    if(fetchOptions.body!=null && !(fetchOptions.body instanceof FormData) && !Object.keys(requestHeaders).some(k=>k.toLowerCase()==='content-type')){
      requestHeaders['Content-Type']='application/json';
    }
    let response;
    try{
      response=await fetch(url,{credentials:'include',...fetchOptions,headers:requestHeaders});
    }catch(error){
      if(error.name==='AbortError')throw error;
      const networkError=new Error('MindMetric API is not reachable. Check your connection and try again.');
      networkError.cause=error;
      throw networkError;
    }
    const data=response.status===204?{}:await response.json().catch(()=>({}));
    if(response.status===401 && authRequired){
      window.dispatchEvent(new Event('mindmetric:auth-expired'));
    }
    if(!response.ok){
      const error=new Error(data.message||'The request could not be completed. Please try again.');
      error.status=response.status;
      error.code=data.code||null;
      error.payload=data;
      throw error;
    }
    return data;
  }
  window.MindMetricAPI=Object.freeze({
    request,
    get:(path,options={})=>request(path,{...options,method:'GET'}),
    post:(path,body,options={})=>request(path,{...options,method:'POST',body:body==null?undefined:typeof body==='string'?body:JSON.stringify(body)}),
    put:(path,body,options={})=>request(path,{...options,method:'PUT',body:body==null?undefined:typeof body==='string'?body:JSON.stringify(body)}),
    delete:(path,options={})=>request(path,{...options,method:'DELETE'})
  });
})();