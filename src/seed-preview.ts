import { postgres,previewDbConfig,one } from './db.js';
import { seedPreview } from './seed.js';
import { seedOriginalIntake } from './originalForms.js';
if(process.env.VERCEL)throw new Error('Seed only through an explicitly approved local preview command.');
const cfg=previewDbConfig(),db=postgres(cfg.url);
const marker=await one<any>(db,'select project_id,mode from preview_environment where singleton');if(marker?.project_id!==cfg.id||marker.mode!=='preview')throw new Error('Preview marker mismatch');
console.log(await seedPreview(db));console.log(await seedOriginalIntake(db,cfg.id));process.exit(0);
