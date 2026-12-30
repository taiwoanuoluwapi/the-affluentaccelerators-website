import { postgres,previewDbConfig,migrate } from './db.js';
if(process.env.VERCEL)throw new Error('Migrations are never run from a deployed runtime.');
const {url,id}=previewDbConfig();await migrate(postgres(url),id);console.log('Isolated preview schema ready');process.exit(0);
