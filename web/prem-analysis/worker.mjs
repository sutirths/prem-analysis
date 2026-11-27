import {forecast} from './model.mjs';
self.onmessage=({data})=>{try{self.postMessage({id:data.id,result:forecast(data.model,{scenario:data.scenario})});}catch{self.postMessage({id:data.id,error:'Could not simulate this result. Please reset and try again.'});}};
