import { runtimeApp } from '../src/runtime.js';
import {normalizeVercelRequest} from '../src/routing.js';
/** Official standalone Vercel Node web handler. No runtime migration. */
export default {
 async fetch(request:Request){
  const normalized=normalizeVercelRequest(request);
  if(!normalized)return Response.json({error:'Not found'},{status:404,headers:{'Cache-Control':'no-store'}});
  try{return await runtimeApp().fetch(normalized);}
  catch{return Response.json({error:'Isolated preview API is not configured.',code:'preview_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
 }
};
