import { buildApp } from './app.js';
import { neonOwnerAuth } from './auth.js';
import { postgres,previewDbConfig } from './db.js';
let app:ReturnType<typeof buildApp>|null=null;
export function runtimeApp(){
 if(app)return app;
 if(process.env.VERCEL&&process.env.VERCEL_ENV!=='preview')throw new Error('Preview deployment only.');
 const db=previewDbConfig(),base=process.env.NEON_AUTH_BASE_URL,email=process.env.OWNER_EMAIL,salt=process.env.PREVIEW_RATE_SALT;
 if(!base||!email||!salt||salt.length<24)throw new Error('Preview auth and rate-limit configuration required.');
 const origins=(process.env.ALLOWED_ORIGINS??'').split(',').map(x=>x.trim()).filter(Boolean);
 for(const origin of origins){const parsed=new URL(origin);if(parsed.origin!==origin||(!['https:'].includes(parsed.protocol)&&!/^http:\/\/localhost:\d+$/.test(origin)))throw new Error('Invalid allowed origin');}
 // Reads the environment at first request; never migrates on Vercel runtime.
 app=buildApp({db:postgres(db.url),projectId:db.id,verifyOwner:neonOwnerAuth({baseUrl:base,email,sub:process.env.OWNER_SUB}),origins,rateSalt:salt,paymentTestSecret:process.env.PAYSTACK_SIMULATOR_SECRET});
 return app;
}
