const DB_NAME='studybuddy-course-files';
const STORE_NAME='uploads';

function openDatabase():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE_NAME,{keyPath:'courseCode'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error??new Error('Could not open local file storage.'));
  });
}

export async function loadCourseFiles(courseCode:string):Promise<File[]>{
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const request=db.transaction(STORE_NAME,'readonly').objectStore(STORE_NAME).get(courseCode);
    request.onsuccess=()=>{db.close();resolve((request.result?.files as File[]|undefined)??[])};
    request.onerror=()=>{db.close();reject(request.error??new Error('Could not load course files.'))};
  });
}

export async function saveCourseFiles(courseCode:string,files:File[]):Promise<void>{
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction(STORE_NAME,'readwrite');
    transaction.objectStore(STORE_NAME).put({courseCode,files});
    transaction.oncomplete=()=>{db.close();resolve()};
    transaction.onerror=()=>{db.close();reject(transaction.error??new Error('Could not save course files.'))};
    transaction.onabort=()=>{db.close();reject(transaction.error??new Error('Saving course files was cancelled.'))};
  });
}
