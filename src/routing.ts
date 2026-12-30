/** Vercel's standalone function rewrite may retain the original pathname or
 * expose the rewritten destination. Accept only the exact bounded API route. */
export function normalizeVercelRequest(request:Request):Request|null{
 const url=new URL(request.url);
 if(url.pathname.startsWith('/api/v1/')){if(url.searchParams.has('__affluent_route')){url.searchParams.delete('__affluent_route');return new Request(url,request);}return request;}
 if(!['/api','/api/index','/api/index.ts'].includes(url.pathname))return null;
 const paths=url.searchParams.getAll('__affluent_route');if(paths.length!==1||!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(paths[0])||paths[0].length>300)return null;
 url.pathname='/api/v1/'+paths[0];url.searchParams.delete('__affluent_route');return new Request(url,request);
}
