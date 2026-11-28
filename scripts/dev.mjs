import { spawn } from 'node:child_process';
// Accept the managed preview launcher's Vite-style address flags, then pass the
// exact selected address to Next. No separate preview server or proxy is used.
const args=process.argv.slice(2);let host='0.0.0.0',port='3000';
for(let i=0;i<args.length;i++){if(['--host','--hostname','-H'].includes(args[i]))host=args[++i];else if(['--port','-p'].includes(args[i]))port=args[++i];else if(args[i]!=='--strictPort')throw new Error('Unknown development argument '+args[i]);}
if(!/^\d{2,5}$/.test(port))throw new Error('Invalid development port');
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname',host,'--port',port],{stdio:'inherit',env:process.env});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exit(code??1));
