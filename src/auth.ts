import { createRemoteJWKSet,jwtVerify,type JWTVerifyGetKey } from 'jose';
export type Identity={sub:string,email:string};
export type VerifyOwner=(token:string)=>Promise<Identity|null>;
/** Official Neon Managed Better Auth tokens have issuer and audience equal to
 * the exact branch auth origin; EdDSA, verified identity, allowlisted email. */
export function neonOwnerAuth(options:{baseUrl:string,email:string,sub?:string,key?:JWTVerifyGetKey}):VerifyOwner{
 const base=new URL(options.baseUrl);if(base.protocol!=='https:'||!base.hostname.endsWith('.neon.tech')||!base.pathname.endsWith('/auth'))throw new Error('Invalid Neon Auth base.');
 const issuer=base.origin,jwks=options.key??createRemoteJWKSet(new URL(options.baseUrl.replace(/\/$/,'')+'/.well-known/jwks.json'));
 const expected=options.email.trim().toLowerCase();if(!expected.includes('@'))throw new Error('Owner email required.');
 return async token=>{try{
  const {payload}=await jwtVerify(token,jwks,{issuer,audience:issuer,algorithms:['EdDSA'],requiredClaims:['sub','exp','iat'],maxTokenAge:'16m'});
  if(!payload.sub||(options.sub&&payload.sub!==options.sub)||payload.role!=='authenticated'||String(payload.email??'').toLowerCase()!==expected||!(payload.emailVerified===true||payload.email_verified===true))return null;
  return {sub:payload.sub,email:expected};
 }catch{return null;}};
}
