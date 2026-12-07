'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Check, FileText, LoaderCircle, MessageSquareText, Plus, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
import { Card, Progress } from '@/components/ui';
import { StudyTutor, type StudyTutorSource } from '@/components/study-tutor';
import { CourseFileRecord, CourseFileStorageBackend, deleteCloudCourseFile, getCloudCourseStorageStatus, getCloudFileUrl, listCloudCourseFiles, uploadCloudCourseFile } from '@/lib/course-files';
import { deleteLocalCourseFile, getLocalCourseFile, listLocalCourseFiles, saveLocalCourseFile } from '@/lib/local-course-files';

const courses = [
  { code:'MA101',name:'Engineering Mathematics',credits:'4 credits',load:'Heavy load',progress:72,notes:['Eigenvalues & Diagonalization Cheat Sheet.txt','Cayley–Hamilton Solved Problem Set.txt'],topics:['Limits & continuity','Differentiation','Integration','Matrices & determinants','Eigenvalues','Differential equations'] },
  { code:'PH102',name:'Applied Physics',credits:'4 credits',load:'Numericals',progress:64,notes:['Newton’s Rings Lab Notes.txt','Wave Optics Formula Deck.txt'],topics:['Wave optics','Newton’s rings','Interference','Electromagnetism','Quantum basics'] },
  { code:'EC103',name:'BEEE',credits:'4 credits',load:'Lab + theory',progress:78,notes:['Thevenin & Norton Quick Guide.txt','Op-Amp Circuit Notes.txt'],topics:['Network theorems','DC circuits','AC circuits','Diodes & rectifiers','Operational amplifiers'] },
  { code:'CS104',name:'CTPS',credits:'4 credits',load:'Coding labs',progress:68,notes:['Recursion & Trees Lecture Notes.txt','Min-Heap & Huffman Trace.txt'],topics:['Recursion','Trees','Heaps','Sorting','Time complexity'] },
  { code:'HS105',name:'EVS',credits:'2 credits',load:'Readings',progress:90,notes:['Biodiversity Chapter Summary.txt'],topics:['Biodiversity','Ecosystems','Climate change','Sustainability'] },
];
const maxBytes = 4 * 1024 * 1024;
type Course = (typeof courses)[number];
type ResourceItem = { name: string; demo?: boolean; file?: CourseFileRecord };
const textTypes = new Set(['text/plain','text/markdown','text/csv','application/json']);
const isTextMaterial = (file: Pick<CourseFileRecord,'file_name'|'mime_type'>) => textTypes.has(file.mime_type) || /\.(txt|md|csv|json)$/i.test(file.file_name);
const isTutorMaterial = (file: Pick<CourseFileRecord,'file_name'|'mime_type'>) => isTextMaterial(file) || file.mime_type === 'application/pdf' || /\.pdf$/i.test(file.file_name);

export function CourseResources() {
  const [course,setCourse]=useState<Course|null>(null);
  const [selectedTopic,setSelectedTopic]=useState('');
  const [sidebarView,setSidebarView]=useState<'chapters'|'chats'>('chapters');
  const [selectedSource,setSelectedSource]=useState<StudyTutorSource|null>(null);
  const [uploads,setUploads]=useState<Record<string,CourseFileRecord[]>>({});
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

  useEffect(()=>{if(!course)return;const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!busy){setCourse(null);setSelectedSource(null)}};window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown)},[course,busy]);

  function showLoadingWindow(name:string) {
    const popup=window.open('about:blank','_blank');
    if(!popup){setError('Your browser blocked the new window. Allow pop-ups for StudyBuddy, then open the file again.');return null;}
    popup.document.title=`Opening ${name}`;
    const message=popup.document.createElement('p');
    message.textContent=`Loading ${name}…`;
    message.style.cssText='font:16px system-ui,sans-serif;margin:32px;color:#35314f';
    popup.document.body.append(message);
    return popup;
  }

  function showBlobInWindow(popup:Window,blob:Blob) {
    const url=URL.createObjectURL(blob);
    popup.location.replace(url);
    const cleanup=window.setInterval(()=>{if(popup.closed){window.clearInterval(cleanup);URL.revokeObjectURL(url)}},1000);
  }

  async function openFileInNewWindow(file:CourseFileRecord,name:string) {
    setError('');
    const popup=showLoadingWindow(name);
    if(!popup)return;
    try {
      let blob:Blob;
      if(file.storage_backend==='local'){const stored=await getLocalCourseFile(file.id);if(!stored)throw new Error('This local file is no longer available in this browser.');blob=stored.blob}
      else{const url=await getCloudFileUrl(file.id);const response=await fetch(url);if(!response.ok)throw new Error('Could not download a private preview.');blob=await response.blob()}
      showBlobInWindow(popup,blob);
    } catch(reason) { popup.close();setError(reason instanceof Error?reason.message:'Could not open this file.'); }
  }

  async function selectFileForTutor(file:CourseFileRecord,name:string) {
    setError('');
    let text:string|undefined;
    if(file.storage_backend==='local'&&isTextMaterial(file)){
      try{const stored=await getLocalCourseFile(file.id);if(!stored)throw new Error('This local file is no longer available in this browser.');text=await stored.blob.text()}
      catch(reason){setError(reason instanceof Error?reason.message:'Could not read this local file.');return}
    }
    setSelectedSource({name,courseCode:course?.code,mimeType:file.mime_type,storageBackend:file.storage_backend,...(file.storage_backend==='local'?{}:{fileId:file.id}),...(text?{text}:{})});
  }

  function selectSampleForTutor(name:string) {
    if(!course)return;
    const text=`${course.name} · ${course.code}\n\nStudyBuddy sample resource: ${name}\n\nThis example file is a preview placeholder. Upload your own course material to ask questions based on its contents.`;
    setSelectedSource({name,courseCode:course.code,mimeType:'text/plain',text});
  }

  function openSampleInNewWindow(name:string) {
    if(!course)return;
    const popup=showLoadingWindow(name);
    if(!popup)return;
    const text=`${course.name} · ${course.code}\n\nStudyBuddy sample resource\n\n${name}\n\nThis example file is a preview placeholder. Upload your own notes to read the original material.`;
    showBlobInWindow(popup,new Blob([text],{type:'text/plain;charset=utf-8'}));
  }

  async function handleUpload(selected:FileList|null) {
    if(!course||!selected?.length)return;
    setError('');setBusy(true);
    try {
      const alreadyUploaded=(uploads[course.code]||[]).map(file=>file.file_name.toLocaleLowerCase());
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
    try { if(file.storage_backend==='local')await deleteLocalCourseFile(file.id);else await deleteCloudCourseFile(file.id);await refreshCourseFiles(course.code);if(selectedSource?.fileId===file.id)setSelectedSource(null); }
    catch(reason) {setError(reason instanceof Error?reason.message:'Could not remove this file.');}
    finally {setBusy(false);}
  }


  function closeRoom() { setCourse(null); setSelectedSource(null); }

  const resourceItems:ResourceItem[]=course?[...course.notes.map(name=>({name,demo:true})),...(uploads[course.code]||[]).map(file=>({name:file.file_name,file}))]:[];
  const topicScope=course?`course:${course.code}:topic:${selectedTopic||'overview'}${selectedSource?`:material:${selectedSource.fileId??selectedSource.name.slice(0,80)}`:''}`:undefined;

  return <>
    {error&&!course&&<div role="alert" className="card" style={{padding:12,marginBottom:14,background:'var(--peach)'}}>{error}</div>}
    <div className="grid-auto">{courses.map(item=><Card key={item.code} style={{background:item.code==='MA101'?'var(--lav)':item.code==='PH102'?'var(--sky)':item.code==='EC103'?'var(--mint)':item.code==='CS104'?'var(--butter)':'var(--peach)'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span className="pill">📘 {item.code}</span><span className="pill">{item.load}</span></div><h3 style={{margin:'17px 0 4px'}}>{item.name}</h3><div className="muted">{item.credits} · {item.notes.length+(uploads[item.code]?.length||0)} resources</div><Progress value={item.progress} label="Semester progress"/><button className="btn btn-secondary" style={{width:'100%',marginTop:16}} onClick={()=>{setCourse(item);setSelectedTopic(item.topics[0]);setSelectedSource(null);setSidebarView('chapters');setError('')}}><MessageSquareText size={15}/> Open study room</button></Card>)}</div>

    {course&&<div className="course-study-backdrop" role="dialog" aria-modal="true" aria-label={`${course.name} study room`} onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)closeRoom()}}>
      <StudyTutor subject={`${course.name} · ${selectedTopic}`} source={selectedSource??undefined} conversationScope={topicScope} onClose={closeRoom} closeDisabled={busy} showHistory={sidebarView==='chats'} sidebarContent={(chatDisabled)=><>
        <div className="course-study-side-heading"><button type="button" className="course-study-back-button" disabled={busy} onClick={closeRoom}><X size={15}/> All courses</button><span className="pill">{course.code}</span><strong>{course.name}</strong><small className="muted">{course.credits} · {course.load}</small><p>Choose a topic and optional material to guide your study chat.</p></div>
        <nav className="course-study-sidebar-tabs" aria-label="Study room sidebar">
          <button type="button" aria-pressed={sidebarView==='chapters'} className={sidebarView==='chapters'?'is-active':''} onClick={()=>setSidebarView('chapters')}><BookOpen size={14}/> Chapters</button>
          <button type="button" aria-pressed={sidebarView==='chats'} className={sidebarView==='chats'?'is-active':''} onClick={()=>setSidebarView('chats')}><MessageSquareText size={14}/> Recent chats</button>
        </nav>
        {sidebarView==='chapters'&&<div className="course-study-sidebar-panel">
        <section className="study-tutor-sidebar-section course-study-topics"><div className="study-tutor-section-title"><Sparkles size={14}/> Chapters <span className="course-study-count">{course.topics.length}</span></div><div className="course-study-topic-list">{course.topics.map(topic=><button key={topic} type="button" aria-pressed={topic===selectedTopic} disabled={busy||chatDisabled} className={`course-study-topic${topic===selectedTopic?' is-active':''}`} onClick={()=>setSelectedTopic(topic)}><span>{topic}</span>{topic===selectedTopic&&<Check size={14}/>}</button>)}</div></section>
        <section className="course-study-materials"><div className="course-study-files-heading"><FileText size={14}/><strong>Files</strong><span className="course-study-count">{resourceItems.length}</span></div>
          {error&&<div role="alert" className="study-tutor-error course-study-error">{error}</div>}
          {resourceItems.length===0?<p className="course-study-empty">No files yet. Add one below to get started.</p>:<div className="course-study-file-list">{resourceItems.map((item,index)=>{
            const file=item.file;
            const isSupported=file?isTutorMaterial(file):true;
            const active=file?selectedSource?.fileId===file.id:selectedSource?.name===item.name;
            const useMaterial=()=>{if(active){setSelectedSource(null);return}if(file){if(isSupported)void selectFileForTutor(file,item.name)}else selectSampleForTutor(item.name)};
            return <div className={`course-study-file${active?' is-active':''}`} key={`${item.name}-${index}`}>
              <button type="button" className="course-study-file-select" onClick={useMaterial} disabled={busy||chatDisabled||Boolean(file&&!isSupported)} aria-pressed={active} aria-label={active?`Remove ${item.name} from tutor context`:`Use ${item.name} in tutor context`} title={isSupported?active?'Remove this material from chat':'Use this material in the tutor':'This file type can be opened, but not used as AI context'}>
                <span className="course-study-file-icon">{file?.mime_type==='application/pdf'||/\.pdf$/i.test(item.name)?'📕':'📄'}</span><span className="course-study-file-text"><strong>{item.name}</strong><small>{active?'Selected for chat':item.demo?'Sample note':file?`${(file.file_size/1024).toFixed(0)} KB · ${isSupported?'Use in chat':'Preview only'}`:'Sample preview'}</small></span>
              </button>
              {file&&<div className="course-study-file-actions"><button type="button" className="course-study-file-open" onClick={()=>void openFileInNewWindow(file,item.name)} title="Open in a new window">Open ↗</button><button type="button" className="course-study-file-delete" disabled={busy} onClick={()=>void removeFile(file)} aria-label={`Delete ${item.name}`}><Trash2 size={13}/></button></div>}
              {item.demo&&<button type="button" className="course-study-file-open" onClick={()=>openSampleInNewWindow(item.name)}>Open ↗</button>}
            </div>;
          })}</div>}
          <label className="course-study-upload"><input type="file" multiple disabled={busy||!storageChecked} accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx" onChange={event=>{void handleUpload(event.currentTarget.files);event.currentTarget.value=''}}/><span className="course-study-upload-icon">{busy?<LoaderCircle size={17} className="study-tutor-spinner"/>:<Plus size={17}/>}</span><span><strong>{busy?'Uploading…':!storageChecked?'Checking storage…':'Add files'}</strong><small>PDF, notes, images · max 4 MB</small></span><UploadCloud size={17}/>{uploadProgress!==null&&<span className="course-study-upload-progress" style={{width:`${uploadProgress}%`}}/>}</label>
        </section></div>}
      </>}/>
    </div>}
  </>;
}
