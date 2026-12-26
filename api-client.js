(function attachPatientApi(global){
  async function apiRequest(path,options={}){
    const response=await fetch(path,{...options,credentials:'same-origin',headers:{...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})}});
    let data={};try{data=await response.json()}catch{}
    if(!response.ok){const error=new Error(data.error||`Request failed (${response.status})`);error.status=response.status;throw error}
    return data;
  }
  global.PulsePointAPI={apiRequest};
})(window);
