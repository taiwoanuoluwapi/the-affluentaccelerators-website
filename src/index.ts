import { serve } from '@hono/node-server';
import { runtimeApp } from './runtime.js';
const app=runtimeApp();serve({fetch:app.fetch,port:Number(process.env.PORT??8787),hostname:'127.0.0.1'});
