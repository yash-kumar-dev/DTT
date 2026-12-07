'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { BookOpen, FileText, UploadCloud, X, Trash2, Maximize2, Minimize2 } from 'lucide-react';
import { Card, Progress } from '@/components/ui';
import { StudyTutor } from '@/components/study-tutor';
import { CourseFileRecord, CourseFileStorageBackend, deleteCloudCourseFile, getCloudCourseStorageStatus, getCloudFileUrl, listCloudCourseFiles, uploadCloudCourseFile } from '@/lib/course-files';
import { deleteLocalCourseFile, getLocalCourseFile, listLocalCourseFiles, saveLocalCourseFile } from '@/lib/local-course-files';

const courses = [
  { code:'MA101',name:'Engineering Mathematics',credits:'4 credits',load:'Heavy load',progress:72,notes:['Eigenvalues & Diagonalization Cheat Sheet.txt','Cayley–Hamilton Solved Problem Set.txt'] },
  { code:'PH102',name:'Applied Physics',credits:'4 credits',load:'Numericals',progress:64,notes:['Newton’s Rings Lab Notes.txt','Wave Optics Formula Deck.txt'] },
  { code:'EC103',name:'BEEE',credits:'4 credits',load:'Lab + theory',progress:78,notes:['Thevenin & Norton Quick Guide.txt','Op-Amp Circuit Notes.txt'] },
  { code:'CS104',name:'CTPS',credits:'4 credits',load:'Coding labs',progress:68,notes:['Recursion & Trees Lecture Notes.txt','Min-Heap & Huffman Trace.txt'] },
  { code:'HS105',name:'EVS',credits:'2 credits',load:'Readings',progress:90,notes:['Biodiversity Chapter Summary.txt'] },
];
const maxBytes = 4 * 1024 * 1024;
type Viewer = { name:string; url?:string; text?:string; type:'pdf'|'image'|'text'|'download'; file?:CourseFileRecord; courseCode?:string };

export function CourseResources() {
  const [course,setCourse]=useState<(typeof courses)[number]|null>(null);
  const [uploads,setUploads]=useState<Record<string,CourseFileRecord[]>>({});
  const [viewer,setViewer]=useState<Viewer|null>(null);
  const [viewerExpanded,setViewerExpanded]=useState(false);
  const [error,setError]=useState('');
  const [uploadProgress,setUploadProgress]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const [storageBackend,setStorageBackend]=useState<CourseFileStorageBackend>('vercel-blob');
  const localOnly=storageBackend==='local';
  const [storageChecked,setStorageChecked]=useState(false);

  async function refreshCourseFiles(courseCode:string) {
    const localFiles=await listLocalCourseFiles(courseCode);
    const files=localOnly?localFiles:[...await listCloudCourseFiles(courseCode),...localFiles];
    setUploads(previous=>({...previous,[courseCode]:files}));
  }
  useEffect(()=>{let active=true;(async()=>{try{const backend=await getCloudCourseStorageStatus();if(!active)return;setStorageBackend(backend);setStorageChecked(true);const rows=await Promise.all(courses.map(async item=>[item.code,backend==='local'?await listLocalCourseFiles(item.code):[...await listCloudCourseFiles(item.code),...await listLocalCourseFiles(item.code)]] as const));if(active)setUploads(Object.fromEntries(rows))}catch(reason){if(active){setStorageBackend('local');setStorageChecked(true);setError(reason instanceof Error?reason.message:'Cloud sync is unavailable. Course files will stay on this device.')}}})();return()=>{active=false}},[]);

  async function openFile(file:CourseFileRecord,name:string) {
    setError('');
    try {
      let blob:Blob;
      if(file.storage_backend==='local'){const stored=await getLocalCourseFile(file.id);if(!stored)throw new Error('This local file is no longer available in this browser.');blob=stored.blob}
      else{const url=await getCloudFileUrl(file.id);const response=await fetch(url);if(!response.ok)throw new Error('Could not download a private preview.');blob=await response.blob()}
      if(blob.type==='text/plain'||blob.type==='text/markdown'||blob.type==='text/csv'||blob.type==='application/json'||/\.(txt|md|csv|json)$/i.test(name)) { setViewer({name,text:await blob.text(),type:'text',file,courseCode:course?.code});return; }
      const objectUrl=URL.createObjectURL(blob);
      if(blob.type==='application/pdf'||/\.pdf$/i.test(name))setViewer({name,url:objectUrl,type:'pdf',file,courseCode:course?.code});
      else if(blob.type.startsWith('image/'))setViewer({name,url:objectUrl,type:'image',file,courseCode:course?.code});
      else setViewer({name,url:objectUrl,type:'download',file,courseCode:course?.code});
    } catch(reason) { setError(reason instanceof Error?reason.message:'Could not open this file.'); }
  }
  function closeViewer(){if(viewer?.url)URL.revokeObjectURL(viewer.url);setViewer(null);setViewerExpanded(false);}
  async function handleUpload(selected:FileList|null) {
    if(!course||!selected?.length)return;
    setError('');setBusy(true);
    try {
      const alreadyUploaded=(uploads[course.code]||[]).map(file=>fileName(file).toLocaleLowerCase());
      for(const file of Array.from(selected)) {
        const extension=file.name.split('.').pop()?.toLowerCase();
        if(!extension||!['pdf','png','jpg','jpeg','webp','txt','md','csv','json','doc','docx','ppt','pptx'].includes(extension))throw new Error(`${file.name}: unsupported file type.`);
        if(file.size>maxBytes)throw new Error(`${file.name}: files must be 4 MB or smaller.`);
        if(alreadyUploaded.includes(file.name.toLocaleLowerCase()))throw new Error(`${file.name}: a file with that name is already in this course.`);
        setUploadProgress(0);
        if(localOnly){await saveLocalCourseFile(course.code,file);setUploadProgress(100)}
        else await uploadCloudCourseFile(course.code,file,setUploadProgress);
        alreadyUploaded.push(file.name.toLocaleLowerCase());
        await refreshCourseFiles(course.code);
      }
    } catch(reason) { setError(reason instanceof Error?reason.message:'Upload failed. Check your connection and retry.'); }
    finally {setBusy(false);setUploadProgress(null);}
  }
  async function removeFile(file:CourseFileRecord) {
    if(!course)return;
    setBusy(true);setError('');
    try { if(file.storage_backend==='local')await deleteLocalCourseFile(file.id);else await deleteCloudCourseFile(file.id);await refreshCourseFiles(course.code); }
    catch(reason) {setError(reason instanceof Error?reason.message:'Could not remove this file.');}
    finally {setBusy(false);}
  }

  const fileName=(file:CourseFileRecord)=>file.file_name;
  return <>{error&&!course&&<div role="alert" className="card" style={{padding:12,marginBottom:14,background:"var(--peach)"}}>{error}</div>}<div className="grid-auto">{courses.map(item=><Card key={item.code} style={{background:item.code==='MA101'?'var(--lav)':item.code==='PH102'?'var(--sky)':item.code==='EC103'?'var(--mint)':item.code==='CS104'?'var(--butter)':'var(--peach)'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span className="pill">📘 {item.code}</span><span className="pill">{item.load}</span></div><h3 style={{margin:'17px 0 4px'}}>{item.name}</h3><div className="muted">{item.credits} · {item.notes.length+(uploads[item.code]?.length||0)} resources</div><Progress value={item.progress} label="Semester progress"/><button className="btn btn-secondary" style={{width:'100%',marginTop:16}} onClick={()=>{setCourse(item);setError('')}}><BookOpen size={15}/> View resources</button></Card>)}</div>
  {course&&<div role="dialog" aria-modal="true" aria-label={`${course.name} resources`} onClick={()=>!busy&&setCourse(null)} style={{position:'fixed',inset:0,zIndex:30,background:'rgba(16,14,31,.55)',display:'grid',placeItems:'center',padding:18}}><div className="card" onClick={event=>event.stopPropagation()} style={{width:'min(100%,640px)',maxHeight:'85vh',overflow:'auto',background:'var(--card)',padding:22}}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><div><span className="pill">📚 {course.code}</span><h2 style={{margin:'10px 0 0'}}>{course.name} · Notes & cheat sheets</h2></div><button className="pill" onClick={()=>setCourse(null)} aria-label="Close resources"><X size={18}/></button></div><p className="muted">Choose a source file to preview it, or add your own course materials. <strong>{localOnly?'Uploaded files stay on this device and will not sync.':storageBackend==='firestore'?'Uploaded files are private and synced through your Firebase account.':storageBackend==='vercel-blob'?'Uploaded files are private and synced through Vercel Blob.':'Files are private and synced to your account.'}</strong></p>
    {storageBackend==='vercel-blob'&&<div role="status" className="card" style={{padding:12,marginBottom:12,background:'var(--mint)'}}>Private cloud sync is active through Vercel Blob. Files up to 4 MB sync across your devices.</div>}
    {storageBackend==='firestore'&&<div role="status" className="card" style={{padding:12,marginBottom:12,background:'var(--mint)'}}>Private cloud sync is active through Firebase Firestore. Files up to 4 MB sync across your devices.</div>}
    {localOnly&&<div role="status" className="card" style={{padding:12,marginBottom:12,background:'var(--butter)'}}>Cloud sync is unavailable right now. You can still upload and preview files in this browser; these files will not sync to other devices.</div>}
    {error&&<div role="alert" className="card" style={{padding:12,marginBottom:12,background:'var(--peach)'}}>{error}</div>}
    <div style={{display:'grid',gap:9}}>{[...course.notes.map(name=>({name,demo:true as const})),...(uploads[course.code]||[]).map(file=>({name:fileName(file),file}))].map((item,index)=><div key={`${item.name}-${index}`} className="card" style={{padding:12,display:'flex',alignItems:'center',gap:10,boxShadow:'var(--shadow-sm)'}}><FileText size={18} color="var(--purple)"/><span style={{flex:1,fontWeight:700,overflowWrap:'anywhere'}}>{item.name}{'demo'in item&&<small className="muted"> · example file</small>}</span><button className="btn btn-secondary" onClick={()=>'file'in item&&item.file?void openFile(item.file,item.name):setViewer({name:item.name,text:`${course.name} · ${course.code}\n\nStudyBuddy example preview\n\nThis is a sample course resource. Upload your own notes or source file to preview the original content here.`,type:'text',courseCode:course.code})}>View file</button>{'file'in item&&item.file&&<button className="pill" disabled={busy} onClick={()=>void removeFile(item.file!)} aria-label={`Delete ${item.name}`}><Trash2 size={15}/></button>}</div>)}</div>
    <label className="card" style={{display:'grid',placeItems:'center',gap:8,padding:20,marginTop:14,borderStyle:'dashed',background:'var(--butter)',cursor:busy||!storageChecked?'wait':'pointer',opacity:busy||!storageChecked ? .75 : 1}}><UploadCloud size={22}/><strong>{busy?'Uploading…':!storageChecked?'Checking storage…':'Choose course files'}</strong><span className="muted">PDF, images, text, Word, or PowerPoint · maximum 4 MB each</span>{uploadProgress!==null&&<div style={{width:'100%',height:8,background:'var(--soft)',borderRadius:99,overflow:'hidden'}}><div style={{height:'100%',width:`${uploadProgress}%`,background:'var(--purple)',transition:'width .15s'}}/></div>}<input type="file" multiple disabled={busy||!storageChecked} accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx" style={{display:'none'}} onChange={event=>{void handleUpload(event.currentTarget.files);event.currentTarget.value=''}}/></label>
  </div></div>}
  {viewer&&<div role="dialog" aria-modal="true" aria-label={`Preview ${viewer.name}`} onClick={closeViewer} style={{position:'fixed',inset:0,zIndex:40,background:'rgba(16,14,31,.65)',display:'grid',placeItems:'center',padding:viewerExpanded?10:18}}><div className="card resource-preview-shell" onClick={event=>event.stopPropagation()} style={{width:viewerExpanded?'calc(100vw - 20px)':'min(100%,1160px)',height:viewerExpanded?'calc(100dvh - 20px)':'min(88vh,820px)',maxWidth:viewerExpanded?'none':undefined,display:'flex',flexDirection:'column',padding:14}}><header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,paddingBottom:12}}><strong style={{overflowWrap:'anywhere'}}>📄 {viewer.name}</strong><div style={{display:'flex',gap:8}}><button className="pill" onClick={()=>setViewerExpanded(value=>!value)} aria-label={viewerExpanded?'Exit full screen':'Open full screen'} title={viewerExpanded?'Restore window size':'Full screen'}>{viewerExpanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}<span className="resource-preview-toggle-label">{viewerExpanded?'Restore':'Full screen'}</span></button><button className="pill" onClick={closeViewer} aria-label="Close preview"><X size={18}/></button></div></header><div className="resource-preview-layout"><div className="resource-preview-document">{viewer.type==='pdf'&&viewer.url?<iframe title={viewer.name} src={viewer.url} style={{flex:1,width:'100%',minHeight:0,border:'2px solid var(--line)',borderRadius:10}}/>:viewer.type==='image'&&viewer.url?<div style={{flex:1,minHeight:0,display:'grid',placeItems:'center',overflow:'auto',border:'2px solid var(--line)',borderRadius:10,background:'var(--soft)'}}><Image unoptimized width={1200} height={900} src={viewer.url} alt={viewer.name} style={{maxWidth:'100%',maxHeight:'100%',width:'auto',height:'auto',objectFit:'contain'}}/></div>:viewer.type==='text'?<pre style={{flex:1,minHeight:0,overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:20,border:'2px solid var(--line)',borderRadius:10,background:'var(--soft)',fontFamily:'JetBrains Mono,monospace'}}>{viewer.text}</pre>:<div style={{flex:1,minHeight:0,display:'grid',placeItems:'center'}}><a className="btn" href={viewer.url} download={viewer.name}>Download {viewer.name}</a></div>}</div><StudyTutor subject={`${viewer.courseCode||'Course'} study materials`} source={viewer.file?{name:viewer.name,courseCode:viewer.file.course_code,mimeType:viewer.file.mime_type,storageBackend:viewer.file.storage_backend,fileId:viewer.file.storage_backend==='local'?undefined:viewer.file.id,text:viewer.file.storage_backend==='local'?viewer.text:undefined}:viewer.text?{name:viewer.name,courseCode:viewer.courseCode,text:viewer.text}:undefined}/></div></div></div>}</>;
}
