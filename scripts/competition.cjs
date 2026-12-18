const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname,'..');
const backend = path.join(root,'backend');
const runtime = path.resolve(process.env.FINTWIN_DEMO_DIR || path.join(root,'.competition-data'));
const apiPort = Number(process.env.FINTWIN_API_PORT || 4850);
const uiPort = Number(process.env.FINTWIN_UI_PORT || 4350);
const ui = 'http://127.0.0.1:' + uiPort;
const api = 'http://127.0.0.1:' + apiPort;
const python = path.join(backend,'venv',process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const vite = path.join(path.dirname(require.resolve('vite/package.json',{paths:[path.join(root,'frontend')]})),'bin','vite.js');
const children = [];
function start(command,args,cwd,env){
  const child=spawn(command,args,{cwd,env:{...process.env,...env},stdio:'inherit',windowsHide:true});
  children.push(child);
  child.on('error',e=>{console.error(e.message);stop(1);});
  child.on('exit',code=>{if(children.includes(child))stop(code ?? 0);});
  return child;
}
let stopping=false;
function stop(code){
  if(stopping)return;
  stopping=true;
  for(const child of children) child.kill();
  process.exitCode=code;
}
fs.mkdirSync(runtime,{recursive:true});
const key=path.join(runtime,'session.key');
if(!fs.existsSync(key)) fs.writeFileSync(key,crypto.randomBytes(48).toString('hex'),{mode:0o600,flag:'wx'});
const startApi=()=>start(fs.existsSync(python)?python:'python',['-m','uvicorn','app:app','--host','127.0.0.1','--port',String(apiPort)],backend,{
  DB_CONNECTION_STRING:'sqlite+aiosqlite:///'+path.join(runtime,'expo.db').replaceAll('\\','/'),
  ALLOWED_ORIGINS:ui,JWT_SECRET:fs.readFileSync(key,'utf8'),FINTWIN_ENV:'production',
  FINTWIN_HOSTED_AI_OPT_IN:'0',GROQ_API_KEY:'',ENABLE_BASE_MODEL_DOWNLOAD:'0',HF_HUB_OFFLINE:'1',
  PERSONALIZED_MODEL_DIR:path.join(runtime,'offline-model'),AGENT_ARTIFACTS_DIR:path.join(runtime,'offline-agents'),
});
let apiProcess=startApi();
start(process.execPath,[vite,'--host','127.0.0.1','--port',String(uiPort),'--strictPort'],path.join(root,'frontend'),{VITE_API_BASE_URL:api});
console.log('FinTwin competition workspace: '+ui+'/decision');
process.on('SIGINT',()=>stop(0));
process.on('SIGTERM',()=>stop(0));


async function restartApi() {
  children.splice(children.indexOf(apiProcess),1);
  await new Promise(resolve=>{apiProcess.once('exit',resolve);apiProcess.kill();});
  apiProcess=startApi();
}
module.exports = {stop,restartApi};
