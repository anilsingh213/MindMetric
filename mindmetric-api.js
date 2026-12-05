(function(){
  'use strict';
  function root(){
    let value=String(window.MINDMETRIC_API_ROOT || window.MINDMETRIC_API_URL || 'https://mindmetric-egrl.onrender.com');
    while(value.endsWith('/'))value=value.slice(0,-1);
    return value;
  }
  let csrfToken='';
  let csrfPromise=null;
  async function getCsrfToken(){
    if(csrfToken)return csrfToken;
    if(!csrfPromise)csrfPromise=fetch(root()+'/api/auth/csrf',{method:'GET',credentials:'include',headers:{Accept:'application/json'}}).then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok||!data.csrfToken)throw new Error('Could not establish a secure session. Refresh and try again.');csrfToken=data.csrfToken;return csrfToken;}).finally(()=>{csrfPromise=null;});
    return csrfPromise;
  }
  async function request(path, options={}){
    const {authRequired=true,headers={},...fetchOptions}=options;
    const absolute=path.startsWith('https://')||path.startsWith('http://');
    const url=absolute?path:root()+(path.startsWith('/')?path:'/'+path);
    const requestHeaders={Accept:'application/json',...headers};
    const method=String(fetchOptions.method||'GET').toUpperCase();
    if(!['GET','HEAD','OPTIONS'].includes(method))requestHeaders['X-CSRF-Token']=await getCsrfToken();
    if(fetchOptions.body!=null && typeof FormData!=='undefined' && !(fetchOptions.body instanceof FormData) && !Object.keys(requestHeaders).some(k=>k.toLowerCase()==='content-type')){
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
    let data=response.status===204?{}:await response.json().catch(()=>({}));
    if(response.status===403 && String(data.error?.code||'').startsWith('CSRF_TOKEN_') && !fetchOptions._csrfRetried){
      csrfToken='';
      requestHeaders['X-CSRF-Token']=await getCsrfToken();
      response=await fetch(url,{credentials:'include',...fetchOptions,headers:requestHeaders});
      data=response.status===204?{}:await response.json().catch(()=>({}));
    }
    if(response.status===401 && authRequired)window.dispatchEvent(new Event('mindmetric:auth-expired'));
    if(response.ok && String(path).includes('/api/auth/logout'))csrfToken='';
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
    refreshCsrf:()=>{csrfToken='';return getCsrfToken();},
    get:(path,options={})=>request(path,{...options,method:'GET'}),
    post:(path,body,options={})=>request(path,{...options,method:'POST',body:body==null?undefined:typeof body==='string'?body:JSON.stringify(body)}),
    put:(path,body,options={})=>request(path,{...options,method:'PUT',body:body==null?undefined:typeof body==='string'?body:JSON.stringify(body)}),
    delete:(path,options={})=>request(path,{...options,method:'DELETE'})
  });
})();