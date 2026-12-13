"use client";
import {useRef,useState,type ReactNode} from "react";

const stages = ["Weather","Loading","Fuel","Runways","Review & PDF"];
export function PerformanceSteps({children, summary, alerts}:{children:ReactNode;summary:ReactNode;alerts:readonly string[]}) {
 const [stage,setStage]=useState(0);
 const top=useRef<HTMLDivElement>(null);
 function show(i:number){
   setStage(i);
   top.current?.scrollIntoView({block:"start"});
 }
 return <div ref={top} className="worksheet" data-stage={stage}>
   <div className="sheet-tabs" role="group" aria-label="Performance sections">
    {stages.map((s,i)=><button type="button" key={s} onClick={()=>show(i)} aria-pressed={i===stage}><span>0{i+1}</span> {s}</button>)}
   </div>
   <div className="sheet-status">{summary}</div>
   {!!alerts.length && <div role="status" className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">{alerts.map((a,i)=><p key={i}>{a}</p>)}</div>}
   {children}
   <div className="flex items-center justify-between gap-3 py-4 text-sm font-semibold">
    <button type="button" className="p-2 disabled:invisible" disabled={!stage} onClick={()=>show(stage-1)}>← {stages[stage-1]}</button>
    {stage<4 && <button type="button" className="rounded-md bg-zinc-950 px-5 py-3 text-white" onClick={()=>show(stage+1)}>Next · {stages[stage+1]} →</button>}
   </div>
 </div>
}
