window.BabuAPI={
 async request(path,method='GET',body){const r=await fetch('/api/'+path,{method,credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json()}catch{throw new Error('Unexpected server response. Please try again.')}if(!r.ok)throw new Error(data.error||'Request failed.');return data},
 error(el,e){el.textContent=e instanceof Error?e.message:'Something went wrong. Please try again.';}
};
