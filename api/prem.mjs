import {getLivePayload} from '../live/service.mjs';
export default async function handler(req,res) {
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return res.status(405).json({error:'Method not allowed'});}
  try {
    const data=await getLivePayload();
    const ttl=Math.max(0,120-Math.floor((Date.now()-Date.parse(data.fetchedAt))/1000));
    res.setHeader('Cache-Control',`public, max-age=0, s-maxage=${ttl}`);
    return res.status(200).json(data);
  }catch(error){
    console.error('Premier League feed unavailable:',error.message);
    res.setHeader('Cache-Control','no-store');
    return res.status(503).json({error:'The live data provider is unavailable. Please try again shortly.',unavailable:true});
  }
}
