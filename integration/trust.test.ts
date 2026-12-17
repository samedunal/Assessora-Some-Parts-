import 'dotenv/config';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
import {createServer} from 'node:net';
import {randomBytes, randomUUID} from 'node:crypto';
import pg from 'pg';
import { buildPdf } from '../server/simple-pdf.ts';
import { DEFAULT_SQL_REFERENCE } from '../server/sql-task.ts';

// Toplu CV (#69), SQL görevi (#2/#37), kör değerlendirme (#42), adaya geri bildirim (#72) ve KVKK (#43) uçtan uca.
const root=process.cwd(),source=process.env.DATABASE_URL;
if(!source)throw new Error('DATABASE_URL gerekli.');
const sourceUrl=new URL(source);
if(!['127.0.0.1','localhost'].includes(sourceUrl.hostname)||process.env.NODE_ENV!=='development')throw new Error('Test yalnız yerel geliştirme PostgreSQL üzerinde çalışır.');
const dbName=`assessora_trust_${process.pid}_${Date.now()}`,testUrl=new URL(source);testUrl.pathname=`/${dbName}`;
const admin=new pg.Client({connectionString:source});
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const s=createServer();await new Promise<void>(r=>s.listen(0,'127.0.0.1',r));const port=(s.address() as {port:number}).port;await new Promise<void>(r=>s.close(()=>r()));return port;}
function run(args:string[],env:NodeJS.ProcessEnv){return new Promise<string>((resolve,reject)=>{const child=spawn(process.execPath,['--import','tsx',...args],{cwd:root,env,windowsHide:true});let out='';child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>out+=x);child.once('exit',code=>code===0?resolve(out):reject(new Error(out)));});}
function cookie(response:Response){return response.headers.get('set-cookie')?.split(';')[0]||'';}
async function start(env:NodeJS.ProcessEnv){const child=spawn(process.execPath,['--import','tsx','server/index.ts'],{cwd:root,env,windowsHide:true});let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);const base=`http://127.0.0.1:${env.API_PORT}`;for(let i=0;i<150;i++){try{const r=await fetch(base+'/api/session');if(r.ok)return {child,base,log:()=>output};}catch{}await wait(100);}child.kill();throw new Error('API başlamadı: '+output);}
async function stop(child:ChildProcessWithoutNullStreams){if(child.exitCode!==null)return;child.kill();await new Promise<void>(r=>child.once('exit',()=>r()));}
async function anonymous(base:string){const r=await fetch(base+'/api/session');return {cookie:cookie(r),csrf:(await r.json()).csrf as string};}
async function login(base:string,email:string,password:string){const anon=await anonymous(base);const r=await json(base,'/api/company/login',anon,{email,password});assert.equal(r.status,200);const logged={cookie:cookie(r),csrf:''};logged.csrf=(await (await fetch(base+'/api/session',{headers:{cookie:logged.cookie}})).json()).csrf;return logged;}
function json(base:string,path:string,auth:{cookie:string;csrf:string},body:unknown,method='POST'){return fetch(base+path,{method,headers:{cookie:auth.cookie,'content-type':'application/json','x-csrf-token':auth.csrf},body:JSON.stringify(body)});}
const get=(base:string,path:string,auth:{cookie:string})=>fetch(base+path,{headers:{cookie:auth.cookie}});

const cvPdf=(name:string,email:string|null,skills:string):Uint8Array<ArrayBuffer>=>new Uint8Array(buildPdf(name,[email?`E-posta: ${email} | Istanbul`:'Tel: 0555 000 00 00 | Istanbul','## Özet','Veri analitiği alanında 3 yıllık deneyim.','## İş Deneyimi','Veri Analisti - Ornek A.S. (2022 - Günümüz)',`- ${skills} ile raporlama ve analiz çalışmaları yürüttüm.`,'## Eğitim','Bilgisayar Mühendisligi, Lisans (2018 - 2022)','## Yetenekler',skills]));

test('toplu CV, SQL görevi, kör değerlendirme, geri bildirim ve KVKK akışları',async()=>{
  let server:Awaited<ReturnType<typeof start>>|undefined;
  const env={...process.env,DATABASE_URL:testUrl.toString(),NODE_ENV:'development',MAIL_MODE:'test',CODE_RATE_LIMIT_RELAXED:'',APP_PUBLIC_URL:'http://127.0.0.1:5173',API_PORT:String(await freePort()),SETUP_PASSWORD:randomBytes(20).toString('base64url')};
  await admin.connect();
  try{
    await admin.query(`CREATE DATABASE ${dbName}`);
    await run(['server/migrate.ts'],env);
    await run(['server/setup.ts','company','Güven Şirketi','guven@ornek.test'],env);
    server=await start(env);const {base}=server;
    const a=await login(base,'guven@ornek.test',env.SETUP_PASSWORD);
    const db=new pg.Client({connectionString:testUrl.toString()});await db.connect();
    try{
      const created=await json(base,'/api/company/positions',a,{title:'Veri Analisti',description:'SQL ve vaka analizi.',requirements:[{label:'SQL ve Veritabanı Optimizasyonu',weight:60,required:true},{label:'Problem Çözme ve Vaka Analizi',weight:40,required:true}]});
      assert.equal(created.status,201);const positionId=(await created.json()).id as string;
      await json(base,`/api/company/positions/${positionId}`,a,{title:'Veri Analisti',description:'SQL ve vaka analizi.',status:'active',requirements:[{label:'SQL ve Veritabanı Optimizasyonu',weight:60,required:true},{label:'Problem Çözme ve Vaka Analizi',weight:40,required:true}]},'PUT');

      // ---- #69 Toplu CV
      const bulk=async(files:[string,Uint8Array<ArrayBuffer>][])=>{const form=new FormData();for(const [n,b] of files) form.append('files',new Blob([b],{type:'application/pdf'}),n);return fetch(base+`/api/company/positions/${positionId}/bulk-cv`,{method:'POST',headers:{cookie:a.cookie,'x-csrf-token':a.csrf},body:form});};
      const files:[string,Uint8Array<ArrayBuffer>][]=[
        ['Selin_Kaya_CV.pdf',cvPdf('Selin Kaya','selin.kaya@ornek.test','SQL, PostgreSQL, Veritabanı Optimizasyonu, Problem Çözme, Vaka Analizi')],
        ['Mert_Oz_CV.pdf',cvPdf('Mert Öz','mert.oz@ornek.test','Excel, Raporlama')],
        ['Epostasiz_CV.pdf',cvPdf('Ozan Kılıç',null,'SQL')]
      ];
      const first=await bulk(files);assert.equal(first.status,201);const r1=await first.json();
      assert.equal(r1.ranked.length,2);
      assert.equal(r1.ranked[0].candidate_name,'Selin Kaya','en uyumlu CV ilk sırada');
      assert.ok(r1.ranked[0].fit.score>r1.ranked[1].fit.score);
      assert.equal(r1.others.length,1);assert.match(r1.others[0].reason,/e-posta/);
      const again=await (await bulk(files.slice(0,1))).json();assert.equal(again.ranked.length,0);assert.match(again.others[0].reason,/zaten başvurusu var/);
      const selinApp=r1.ranked[0].application_id as string;
      assert.equal((await db.query('SELECT count(*)::int n FROM cv_analyses WHERE application_id=$1',[selinApp])).rows[0].n,1);

      // ---- #2/#37 SQL görevi şirket uç noktası
      const sqlRun=await (await json(base,'/api/company/sql-task/run',a,{sql:DEFAULT_SQL_REFERENCE,referenceSql:DEFAULT_SQL_REFERENCE})).json();
      assert.equal(sqlRun.ok,true);assert.equal(sqlRun.check.passed,true);
      const sqlBad=await (await json(base,'/api/company/sql-task/run',a,{sql:'SELECT id, name FROM customers',referenceSql:DEFAULT_SQL_REFERENCE})).json();
      assert.equal(sqlBad.check.passed,false);
      assert.equal((await db.query('SELECT to_regclass($1) AS t',['public.customers'])).rows[0].t,null,'aday SQL’i uygulama veritabanına dokunmaz');

      // ---- #42 Kör değerlendirme (sunucu tarafı)
      const settings=(await (await get(base,'/api/company/settings',a)).json()).settings;
      const putSettings=(blind:string)=>json(base,'/api/company/settings',a,{recordingRetentionDays:settings.recording_retention_days,appealWindowDays:settings.appeal_window_days,inviteMode:'manual',candidateFeedbackMode:'bands',blindReview:blind},'PUT');
      assert.equal((await putSettings('all')).status,200);
      assert.equal((await (await get(base,'/api/session',a)).json()).blindReview,true);
      const masked=await (await get(base,'/api/company/applications',a)).text();
      assert.doesNotMatch(masked,/Selin Kaya|selin\.kaya/);assert.match(masked,/Aday [0-9A-F]{4}/);
      const maskedReport=await (await get(base,`/api/company/applications/${selinApp}`,a)).text();assert.doesNotMatch(maskedReport,/Selin|selin\.kaya/);
      assert.equal((await get(base,`/api/company/applications/${selinApp}/cv`,a)).status,403);
      assert.equal((await putSettings('reviewers')).status,200);
      assert.match(await (await get(base,'/api/company/applications',a)).text(),/Selin Kaya/,'yönetici "reviewers" politikasında gerçek adı görür');
      assert.equal((await putSettings('off')).status,200);

      // ---- #72 Geri bildirim: değerlendirme kaydı oluştur
      const app=(await db.query('SELECT organization_id,candidate_id,position_version FROM applications WHERE id=$1',[selinApp])).rows[0];
      const reqs=(await db.query('SELECT id,weight FROM position_requirements WHERE position_id=$1 AND version_no=$2 ORDER BY sort_order',[positionId,app.position_version])).rows;
      const sessionId=randomUUID();
      await db.query(`INSERT INTO interview_sessions (id,organization_id,application_id,candidate_id,status,current_step) VALUES ($1,$2,$3,$4,'completed','completed')`,[sessionId,app.organization_id,selinApp,app.candidate_id]);
      for(const [i,r] of reqs.entries()) await db.query(`INSERT INTO assessments (id,organization_id,application_id,session_id,requirement_id,score,weight,rationale,strengths,improvements) VALUES ($1,$2,$3,$4,$5,$6,$7,'test',$8,$9)`,
        [randomUUID(),app.organization_id,selinApp,sessionId,r.id,i===0?86:null,r.weight,JSON.stringify(['İndeks tasarımı']),JSON.stringify(['Partitioning'])]);
      await db.query("UPDATE applications SET status='completed' WHERE id=$1",[selinApp]);

      // Aday girişi ve KVKK rızası (#43)
      const anon=await anonymous(base);
      const code=(await (await json(base,'/api/candidate/code/request',anon,{email:'selin.kaya@ornek.test'})).json()).developmentCode as string;assert.ok(code);
      const verified=await json(base,'/api/candidate/code/verify',anon,{email:'selin.kaya@ornek.test',code});assert.equal(verified.status,200);
      const cand={cookie:cookie(verified),csrf:''};cand.csrf=(await (await get(base,'/api/session',cand)).json()).csrf;
      assert.equal((await (await get(base,'/api/candidate/consent',cand)).json()).consented,false);
      assert.equal((await json(base,'/api/candidate/consent',cand,{accept:false})).status,400);
      assert.equal((await json(base,'/api/candidate/consent',cand,{accept:true})).status,200);
      assert.equal((await (await get(base,'/api/candidate/consent',cand)).json()).consented,true);

      assert.equal((await (await get(base,`/api/candidate/applications/${selinApp}/feedback`,cand)).json()).published,false,'onaydan önce aday görmez');
      const preview=await (await get(base,`/api/company/applications/${selinApp}/feedback`,a)).json();
      assert.equal(preview.has_assessments,true);assert.equal(preview.can_publish,true);
      assert.equal((await json(base,`/api/company/applications/${selinApp}/feedback/publish`,a,{note:'Teşekkürler'})).status,200);
      const fb=await (await get(base,`/api/candidate/applications/${selinApp}/feedback`,cand)).json();
      assert.equal(fb.published,true);assert.equal(fb.feedback.competencies.length,2);
      assert.equal(fb.feedback.competencies[0].band,'strong');assert.equal(fb.feedback.competencies[0].score,null,'bands modunda puan yok');
      assert.equal(fb.feedback.competencies[1].band,'insufficient');assert.equal(fb.feedback.note,'Teşekkürler');
      assert.equal((await get(base,`/api/candidate/applications/${r1.ranked[1].application_id}/feedback`,cand)).status,404,'başka adayın başvurusu');

      // #42 gönüllü beyan ve 4/5 analizi
      assert.equal((await json(base,'/api/candidate/demographics',cand,{gender:'female',ageBand:'25-34'},'PUT')).status,200);
      const fair=await (await get(base,'/api/company/fairness',a)).json();
      assert.equal(fair.total,2);assert.equal(fair.declared,1);
      assert.equal(fair.stages[0].gender.groups.find((g:any)=>g.group==='female').status,'insufficient','küçük grup karşılaştırılmaz');

      // #43 veri dışa aktarma ve silme talebi
      const exp=await get(base,'/api/candidate/data-export',cand);
      assert.match(exp.headers.get('content-disposition')||'',/attachment/);
      const data=await exp.json();assert.equal(data.applications.length,1);assert.equal(data.voluntary_demographics.gender,'female');
      const orgs=(await (await get(base,'/api/candidate/data-requests',cand)).json()).organizations;
      assert.equal((await json(base,'/api/candidate/data-requests',cand,{organizationId:orgs[0].id,type:'erasure',note:'Lütfen silin'})).status,201);
      assert.equal((await json(base,'/api/candidate/data-requests',cand,{organizationId:orgs[0].id,type:'erasure'})).status,409);
      const list=(await (await get(base,'/api/company/data-requests',a)).json()).requests;assert.equal(list.length,1);
      assert.equal((await json(base,`/api/company/data-requests/${list[0].id}/resolve`,a,{action:'reject',note:'kısa'})).status,400,'ret gerekçesi zorunlu');
      const done=await json(base,`/api/company/data-requests/${list[0].id}/resolve`,a,{action:'complete'});assert.equal(done.status,200);
      assert.equal((await done.json()).affected.cv_documents,1);
      const after=(await db.query('SELECT c.email,c.full_name,a.candidate_name FROM candidates c JOIN applications a ON a.candidate_id=c.id WHERE a.id=$1',[selinApp])).rows[0];
      assert.match(after.email,/@silindi\.invalid$/);assert.equal(after.full_name,'Silinmiş Aday');assert.equal(after.candidate_name,'Silinmiş Aday');
      assert.equal((await db.query('SELECT count(*)::int n FROM cv_documents WHERE application_id=$1',[selinApp])).rows[0].n,0);
      assert.equal((await db.query('SELECT count(*)::int n FROM candidate_demographics WHERE candidate_id=$1',[app.candidate_id])).rows[0].n,0);
      assert.equal((await db.query("SELECT count(*)::int n FROM audit_logs WHERE action='data_request_completed'")).rows[0].n,1);
      assert.equal((await get(base,'/api/candidate/consent',cand)).status,401,'silinen adayın oturumu kapanır');
      assert.equal((await json(base,`/api/company/data-requests/${list[0].id}/resolve`,a,{action:'complete'})).status,409);
    }finally{await db.end();}
  }finally{
    if(server) await stop(server.child);
    await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin.end();
  }
});
