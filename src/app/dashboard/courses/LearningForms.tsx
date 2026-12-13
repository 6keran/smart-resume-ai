'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import type { HubCourseProgress } from '@/lib/learning/hubCatalog';

type Fields = Record<string,unknown>;
export type Tracking = {item_id:string; saved:number; revision:number; status:string|null; completed_on:string|null; notes?:string|null};
export type Credential = {id:string;name:string;issuer:string;completed_on:string;withdrawn_at:string|null;revision:number;credential_url?:string|null;credential_id?:string|null};
export type ResumeChoice = {id:string;filename:string};
const control='block min-h-11 mt-1 w-full min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-3';
async function post(path:string, body:Fields, keepalive = false) {
  const res=await fetch('/api/user/learning/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive});
  const result=await res.json();
  if(!res.ok) throw Error(result.message || 'Request failed.');
  return result;
}
function Form({path,body,children,label,onSuccess}:{path:string;body:Fields;children?:ReactNode;label:string;onSuccess?:()=>void}){
  const router=useRouter();
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const [pending,transition]=useTransition();
  const [message,setMessage]=useState('');
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    transition(async()=>{
      try{
        await post(path,{...values,...body,attested:values.attested==='on',confirmed:values.confirmed==='on',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
        form.reset();onSuccess?.();setMessage('Saved.');router.refresh();
      }catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}
    });
  }
  return <form className="space-y-2" onSubmit={submit}>{children}<Button type="submit" variant="outline" rounded="xl" disabled={!ready||pending}>{label}</Button>
    <span className="ml-2 text-sm" role="status">{message}</span></form>;
}
const dateInput=<label className="block">Completion date<input name="completedOn" type="date" className={control} required/></label>;
function Check({name,children}:{name:string;children:ReactNode}){return <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name={name} required/>{children}</label>;}

export function WishlistAction({id, wishlisted}: {id: string; wishlisted: boolean}) {
  return <Form path="activity" label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
    body={{itemId: id, action: 'wishlist', wishlisted: !wishlisted}}/>;
}

export function QuickLearningActions({id, progress, wishlisted}: {id: string; progress?: HubCourseProgress; wishlisted: boolean}) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Form path="tracking" label={progress?.saved ? 'Unsave' : 'Save course'}
          body={{itemId: id, action: progress?.saved ? 'unsave' : 'save', revision: progress?.revision}}/>
        <WishlistAction id={id} wishlisted={wishlisted}/>
      </div>
      {progress?.status === 'completed'
        ? <p className="mt-2 text-sm text-[var(--text-secondary)]">Completed (self-reported)</p>
        : <MarkCompleted id={id} revision={progress?.revision}/>}
    </div>
  );
}

function MarkCompleted({id, revision}: {id: string; revision?: number}) {
  return <details>
    <summary className="min-h-11 cursor-pointer py-3 text-sm">Mark completed</summary>
    <Form path="tracking" label="Record completion" body={{itemId: id, revision, action: 'complete'}}>
      {dateInput}<Check name="attested">I completed this learning activity.</Check>
    </Form>
  </details>;
}

function recordVisit(id: string) {
  // A history failure should never prevent access to the course.
  void post('activity', {itemId: id, action: 'view'}, true).catch(() => {});
}

export function RecordCourseView({id}: {id: string}) {
  useEffect(() => { recordVisit(id); }, [id]);
  return null;
}

export function CourseProviderLink({id, href, className, children}: {id: string; href: string; className?: string; children: ReactNode}) {
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer"
    onClick={() => recordVisit(id)} onAuxClick={event => { if (event.button === 1) recordVisit(id); }}>{children}</a>;
}

export function TrackActions({id,track}:{id:string;track?:Tracking}) {
  const body={itemId:id,revision:track?.revision};
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-3"><Form path="tracking" label={track?.saved?'Unsave':'Save course'} body={{...body,action:track?.saved?'unsave':'save'}}/>
    {!track?.status&&<Form path="tracking" label="Start learning" body={{...body,action:'start'}}/>}</div>
    {track?.status!=='completed' && <MarkCompleted id={id} revision={track?.revision}/>}
    {track&&<><details><summary className="cursor-pointer py-3">Learning notes</summary><Form path="tracking" label="Save notes" body={{...body,action:'notes'}}><label>Private note<textarea className={control} name="notes" maxLength={500} defaultValue={track.notes??''}/></label></Form></details>
    <details><summary className="cursor-pointer py-3">Correct or remove tracking</summary>
      {['remove',...(track.status==='completed'?['reopen']:[])].map(action=><Form key={action} path="tracking" body={{...body,action}} label={action==='remove'?'Remove course':'Reopen course'}>
        <Check name="confirmed">I confirm this change and withdrawal of any linked credential.</Check></Form>)}</details></>}
  </div>;
}
export function ReportForm({id}:{id:string}) {
  return <details><summary className="cursor-pointer py-3">Report a problem</summary><Form path="reports" label="Send report" body={{itemId:id}}>
    <label>Problem<select name="reason" className={control}><option value="link">Broken link</option><option value="price">Price changed</option><option value="eligibility">Credential eligibility</option><option value="other">Other</option></select></label>
    <label>Details (optional)<textarea className={control} name="note" maxLength={500}/></label></Form></details>;
}
function createSubmissionKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback for HTTP LAN origins (non-secure context) where crypto.randomUUID is omitted.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function CredentialForm({itemId,market='GLOBAL'}:{itemId?:string;market?:string}){
  const key=useRef('');
  // Keep the same submission key for a failed request and its retry.
  const [keyValue,setKey]=useState('');
  function start(){if(!key.current){key.current=createSubmissionKey();setKey(key.current);}}
  return <details onToggle={e=>{if(e.currentTarget.open)start();}}><summary className="cursor-pointer py-3">Record an earned external credential</summary>
    <Form path="credentials" label="Save self-reported credential" body={{submissionKey:keyValue,itemId,market}} onSuccess={()=>{key.current='';start();}}>
      <label>Certification name<input className={control} name="name" maxLength={160} required/></label>
      <label>Issuing organization<input className={control} name="issuer" maxLength={160} required/></label>
      {dateInput}<label>Credential ID (optional)<input className={control} name="credentialId" maxLength={160}/></label>
      <label>Credential URL (optional)<input className={control} type="url" name="credentialUrl" placeholder="https://" /></label>
      <Check name="attested">I earned this credential from the issuing organization.</Check>
    </Form></details>;
}
type Preview={revision:string;filename:string;exists:boolean;entry:{name:string;issuer:string;date:string;credentialId?:string;credentialUrl?:string}};
export function CredentialActions({credential,resumes}:{credential:Credential;resumes:ResumeChoice[]}) {
  const [resume,setResume]=useState(''), [preview,setPreview]=useState<Preview|null>(null), [message,setMessage]=useState('');
  const [busy,run]=useTransition();
  function review(action:'preview'|'insert'){
    run(async()=>{try{
      const result=await post('credentials/resume',{action,id:credential.id,resumeId:resume,confirmed:action==='insert',revision:preview?.revision});
      if(action==='preview'){setPreview(result);setMessage('');}else{setPreview(null);setMessage(result.inserted?'Added to your selected résumé.':'Already on this résumé.');}
    }catch(e){setPreview(null);setMessage(e instanceof Error?e.message:'Unable to update résumé.');}});
  }
  return <div className="space-y-3"><details><summary className="cursor-pointer py-3">Add to résumé</summary>
    <fieldset disabled={busy} className="space-y-2"><label>Choose a saved résumé<select value={resume} onChange={e=>{setResume(e.target.value);setPreview(null);setMessage('');}} className={control}>
      <option value="">Select résumé</option>{resumes.map(r=><option key={r.id} value={r.id}>{r.filename}</option>)}</select></label>
      <Button variant="outline" disabled={!resume||busy} onClick={()=>review('preview')}>Preview entry</Button>
      {preview&&<div className="space-y-2 border-l-2 border-[var(--accent)] pl-3"><h3 className="font-semibold">{preview.filename}</h3>
        <p>{preview.entry.name} · {preview.entry.issuer} · {preview.entry.date}</p><p className="break-all">{preview.entry.credentialId} {preview.entry.credentialUrl}</p>
        {preview.exists?<p>Already on this résumé.</p>:<Button onClick={()=>review('insert')} disabled={busy}>Confirm addition to this résumé</Button>}</div>}</fieldset>
    <p role="status">{message}</p></details>
    <details><summary className="cursor-pointer py-3">Withdraw credential</summary><Form path="credentials" body={{action:'withdraw',id:credential.id,revision:credential.revision}} label="Withdraw">
      <Check name="confirmed">Withdraw this self-reported credential. Existing résumé copies are edited separately.</Check></Form></details>
  </div>;
}
