import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Presentation, PresentationFile } from '@oai/artifact-tool';

const workspaceDir = 'D:/School_Management';
const skillDir = 'C:/Users/Administrator/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.12148/skills/presentations';
const runtimeModules = 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const buildDir = path.join(workspaceDir, '.codex-build');
const outputDir = path.join(workspaceDir, 'client-demo-output');
await fs.mkdir(buildDir, { recursive: true });
await fs.mkdir(outputDir, { recursive: true });
try { await fs.symlink(runtimeModules, path.join(buildDir, 'node_modules'), 'junction'); } catch {}

const { resolvePresentationFont } = await import(pathToFileURL(path.join(skillDir, 'container_tools/artifact_tool_utils.mjs')).href);
const font = resolvePresentationFont({ preferred: ['Aptos', 'Arial'] });
const logoBytes = await fs.readFile(path.join(buildDir, 'jazari-logo.png'));
const deck = Presentation.create({ slideSize: { width: 1280, height: 720 } });

const C = { navy:'#212C65', ink:'#212C65', teal:'#3D76BB', aqua:'#EEF4FB', blue:'#DCE8F6', sand:'#F5F7FA', green:'#95C93D', white:'#FFFFFF', grey:'#5F6F89', line:'#D8DFEA', dark:'#172047' };
const W=1280,H=720;
function rect(slide,x,y,w,h,fill,stroke='none',radius=0){ const s=slide.shapes.add({geometry: radius ? 'roundRect':'rect', position:{left:x,top:y,width:w,height:h}, fill, line:{fill:stroke,width:stroke==='none'?0:1}}); return s; }
function text(slide, value, x,y,w,h, size=22, color=C.ink, bold=false, align='left', opts={}){
  const s=slide.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});
  s.text=value; s.text.style={typeface:font,fontSize:size,bold,color,align,verticalAlign:opts.valign||'top',autoFit:'shrink'}; return s;
}
function line(slide,x1,y1,x2,y2,color=C.line,width=2){ return slide.shapes.add({geometry:'line',position:{left:x1,top:y1,width:x2-x1,height:y2-y1},line:{fill:color,width}}); }
function base(title, kicker='Jazari Tech Official | EWE School Management System'){
  const s=deck.slides.add(); s.background.fill=C.white;
  rect(s,0,0,10,H,C.teal); text(s,kicker.toUpperCase(),58,34,820,24,13,C.teal,true); text(s,title,58,70,1120,58,32,C.navy,true); line(s,58,144,1222,144,C.line,1); text(s,'Jazari Tech Official',58,681,300,18,12,C.grey); return s;
}
function note(s, value){ s.speakerNotes.textFrame.setText(value); }

// 1 Cover
{ const s=deck.slides.add(); s.background.fill=C.white; rect(s,0,0,18,H,C.navy); rect(s,930,0,350,H,C.navy); rect(s,1000,0,280,H,C.teal); rect(s,1100,0,180,H,C.green);
  s.images.add({blob:logoBytes,contentType:'image/png',alt:'Jazari Tech Official logo',fit:'contain',position:{left:72,top:42,width:210,height:62}});
  text(s,'EWE School\nManagement System',72,145,720,150,48,C.navy,true); text(s,'A centralized operating platform for multi-campus school administration',76,335,650,64,24,C.grey,false);
  line(s,76,485,720,485,C.line,2); text(s,'CLIENT DEMO PRESENTATION',76,525,400,24,15,C.teal,true); text(s,'Prepared for discussion',76,560,400,24,16,C.navy);
  text(s,'01',1115,620,80,40,28,C.white,true,'right'); note(s,'Opening: explain that the product brings daily school operations into one role-aware system. Theme reference: Jazari Tech Official Brand Theme & Digital Design System PDF.'); }

// 2 Context
{ const s=base('The operating challenge','Why the platform matters');
  text(s,'School teams need one dependable view of people, classes, attendance and money.',58,180,1120,48,27,C.navy,true);
  const items=[['Scattered information','Student, teacher and campus records live in different places.'],['Manual follow-up','Attendance, fees and payroll require repeated coordination.'],['Access complexity','Different roles need different levels of visibility and control.'],['Limited oversight','Leadership needs timely summaries without chasing updates.']];
  items.forEach((it,i)=>{ const y=270+i*78; rect(s,58,y,8,48,i===0?C.green:C.teal); text(s,it[0],88,y,300,24,20,C.ink,true); text(s,it[1],430,y,690,42,18,C.grey); }); note(s,'Position the system as an operational control layer, not just a data-entry application.'); }

// 3 Overview
{ const s=base('One platform across core school operations','Product overview');
  text(s,'The system connects the records and workflows that school teams use every day.',58,178,1120,42,25,C.navy,true);
  const cols=[['People','Students, teachers and user accounts'],['Academic setup','Campuses, departments, grades, sections and subjects'],['Daily operations','Attendance, timetable, holidays and messaging'],['Finance and insight','Fees, salaries, expenses, dashboards and reports']];
  cols.forEach((it,i)=>{ const x=58+i*290; rect(s,x,280,250,190,i===1?C.blue:C.aqua,'none',10); text(s,String(i+1).padStart(2,'0'),x+22,302,44,30,18,i===3?C.green:C.teal,true); text(s,it[0],x+22,350,205,28,22,C.navy,true); text(s,it[1],x+22,392,205,55,16,C.grey); });
  text(s,'Built for multi-campus administration with role-aware access.',58,555,800,30,20,C.teal,true); note(s,'Give the client the product map before showing screens.'); }

// 4 Roles
{ const s=base('Role-based workflows','Designed around accountability');
  text(s,'Each user sees the work that belongs to their role and campus scope.',58,178,1100,40,25,C.navy,true);
  const roles=[['Super admin','System-wide configuration, roles, campuses and reporting'],['Campus admin','Campus operations, people records, attendance and fees'],['Teacher','Assigned classes, timetable and attendance workflows'],['Parent or student','Personal records, attendance visibility and fee information']];
  roles.forEach((r,i)=>{ const y=255+i*78; text(s,r[0],80,y,250,28,20,i===3?C.green:C.teal,true); line(s,350,y+15,410,y+15,i===3?C.green:C.teal,2); text(s,r[1],445,y,650,30,19,C.ink); });
  rect(s,940,250,245,300,C.sand,'none',10); text(s,'Control model',970,285,180,24,16,C.navy,true); text(s,'Permissions\nCampus scope\nAudit-friendly changes',970,335,170,120,23,C.ink,true); note(s,'Demo point: permissions are enforced in the backend as well as represented in the interface.'); }

// 5 Demo path
{ const s=base('A focused live demo path','Recommended meeting flow');
  text(s,'Keep the live walkthrough to one realistic school-day story.',58,178,1100,40,25,C.navy,true);
  const steps=[['1','Start with the dashboard','Show campus-level visibility and current operational summary.'],['2','Open a student or teacher record','Show profile data, linked class context and quick actions.'],['3','Mark attendance','Show class selection, date handling and correction workflow.'],['4','Review fees or salary status','Show financial records and role-limited access.'],['5','Close with reports and permissions','Show how leadership gets oversight and control.']];
  steps.forEach((st,i)=>{ const y=245+i*70; rect(s,58,y,42,42,i===0?C.teal:C.blue,'none',21); text(s,st[0],58,y+8,42,24,18,i===0?C.white:C.navy,true,'center'); text(s,st[1],130,y+1,310,24,20,C.navy,true); text(s,st[2],470,y+1,650,30,17,C.grey); }); note(s,'Suggested timing: 2 minutes context, 8 minutes live flow, 3 minutes questions and next steps.'); }

// 6 Value
{ const s=base('What the platform improves','Client value');
  const vals=[['Clear ownership','Roles and campus scope make responsibility visible.'],['Faster decisions','Dashboards and reports reduce manual consolidation.'],['Fewer handoffs','Core workflows sit in one connected system.'],['Safer access','Authentication, permissions and session controls protect sensitive records.']];
  vals.forEach((v,i)=>{ const x=58+(i%2)*575, y=205+Math.floor(i/2)*175; rect(s,x,y,520,125,i%2===0?C.aqua:C.sand,'none',10); text(s,v[0],x+28,y+25,420,28,23,C.navy,true); text(s,v[1],x+28,y+68,430,42,17,C.grey); });
  text(s,'The strongest story is operational clarity: the right person sees the right work at the right level.',58,590,1080,35,20,C.teal,true); note(s,'Avoid claiming quantified ROI unless you have client-specific baseline data.'); }

// 7 Suggestions
{ const s=base('How to run the client meeting','Presenter suggestions');
  const left=['Open with the client’s current pain, not the feature list.','Use one end-to-end scenario instead of jumping between unrelated pages.','Pause after each workflow and ask how the client handles it today.'];
  const right=['Show role boundaries when discussing sensitive data.','Keep technical architecture for the Q&A unless requested.','Capture required integrations, reports and approval rules as follow-up items.'];
  text(s,'During the demo',58,188,480,30,22,C.teal,true); left.forEach((v,i)=>{ text(s,'0'+(i+1),58,250+i*90,45,24,17,C.teal,true); text(s,v,125,245+i*90,440,55,19,C.ink); });
  text(s,'Listen for',680,188,480,30,22,C.teal,true); right.forEach((v,i)=>{ text(s,'0'+(i+1),680,250+i*90,45,24,17,C.teal,true); text(s,v,747,245+i*90,440,55,19,C.ink); }); note(s,'This slide is for the presenter, not for reading word-for-word to the client.'); }

// 8 Close
{ const s=deck.slides.add(); s.background.fill=C.navy; rect(s,0,0,18,H,C.teal); rect(s,1040,0,240,H,C.green); s.images.add({blob:logoBytes,contentType:'image/png',alt:'Jazari Tech Official logo',fit:'contain',position:{left:74,top:55,width:235,height:68}}); text(s,'Next discussion',70,155,450,34,18,'#AFC9E5',true); text(s,'Let us map the platform\nto your school’s workflow.',70,215,780,110,44,C.white,true); text(s,'Recommended next step',74,390,300,25,17,'#AFC9E5',true); text(s,'Confirm the pilot campus, user roles, required reports and integration points.',74,435,720,54,24,C.white); line(s,74,560,930,560,'#536A9B',1); text(s,'Jazari Tech Official | EWE School Management System',74,600,720,28,19,C.white,true); text(s,'Client demo',74,638,300,24,16,'#C4D0E5'); text(s,'08',1115,600,80,40,28,C.white,true,'right'); note(s,'Close by asking for the client’s highest-priority workflow and the stakeholders who should validate it.'); }

const candidate=path.join(buildDir,'school-management-client-demo-candidate.pptx');
await (await PresentationFile.exportPptx(deck)).save(candidate);
for (let i=0;i<deck.slides.items.length;i++) { const p=await deck.slides.items[i].export({format:'png',scale:1}); await fs.writeFile(path.join(buildDir,`school-demo-slide-${i+1}.png`),new Uint8Array(await p.arrayBuffer())); }
console.log(candidate);
