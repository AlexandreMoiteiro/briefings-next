import Link from "next/link";
import { navigationItems } from "@/lib/navigation";

const tools = [
  ["Performance", "Check loading, centre of gravity and runway performance.", "M3 19h18M5 15l4-9h6l4 9M12 7v2m0 3v3"],
  ["NavLog", "Build or load a route, then review headings, times and fuel.", "M6 17L11 7l7 6M3 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0M9 5h4v4H9zM16 12h5v5h-5z"],
  ["Briefing", "Gather mission details, weather, NOTAMs and documents in one PDF.", "M5 2h10l4 4v16H5zM14 2v5h5M9 12h6m-6 4h6"],
  ["NOTAM Map", "Portugal · Seven-day view", "M12 21s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12zM12 6v4m0 3v.1"],
  ["VFR Map", "Charts, fixes and navaids", "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17"],
  ["Meteorology", "AEMET · SIGWX and winds aloft", "M6 16a5 5 0 1 1 1-10 6 6 0 0 1 11 3a4 4 0 0 1 0 8M3 20h10m-3-4h4"]
];

function entry(i:number) {
  const [name,copy,path] = tools[i];
  return <Link key={name} href={navigationItems[i].href} className="desk-link">
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={path}/></svg>
    {i<3 && <small>0{i+1}</small>}
    <div><h3>{name}</h3><p>{copy}</p></div><span aria-hidden>→</span>
  </Link>
}

export default function HomePage(){
 return <div className="desk">
   <header>
    <div><small>Briefings</small><h1>Flight preparation</h1></div>
    <svg viewBox="0 0 560 176" aria-hidden="true">
     <g fill="none" stroke="#487287">
      {[40,68,96,124,152,180].map(r=><circle key={r} cx="369" cy="96" r={r}/>)}
      {Array.from({length:72},(_,i)=><path key={i} transform={`rotate(${i*5} 369 96)`} d={i%6?"M369 -26v5":"M369 -26v14"}/>)}
      <path d="M369 0v176M140 96h420M245 172L488 20" strokeDasharray="4 5"/>
     </g>
     <path d="M12 175L180 78L290 129L518 -8" fill="none" stroke="#67dfcf" strokeWidth="2"/>
     <g fill="#102f43" stroke="#67dfcf" strokeWidth="3"><circle cx="180" cy="78" r="6"/><circle cx="290" cy="129" r="6"/></g>
     <path transform="translate(395 66) rotate(59)" fill="white" d="M0 -26Q4 -25 4 -11L4 -5L26 9V14L4 7L3 20L10 25V28L0 26L-10 28V25L-3 20L-4 7L-26 14V9L-4 -5L-4 -11Q-4 -25 0 -26"/>
    </svg>
   </header>
   <section><h2>Plan a flight</h2><div>{[0,1,2].map(entry)}</div></section>
   <section><h2>Weather &amp; maps</h2><div>{[5,3,4].map(entry)}</div></section>
 </div>
}
