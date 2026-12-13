import Link from "next/link";
import Image from "next/image";
const fleet=[["Tecnam P2008","p2008"],["Piper PA-28","pa28"],["Cessna 152","c152"],["Tecnam P2006T","p2006"]];
const links=[
 ["Meteorology","SIGWX, wind and temperature","/meteorology"],
 ["NOTAM Map","Daily notices and custom areas","/notam-map"],
 ["VFR Map","Airfields, fixes and navaids","/vfr-map"]];
export default function HomePage(){
 return <div className="dispatch">
  <h1>Flight preparation</h1>
  <div className="dispatch-columns">
   <section><h2>Start with an aircraft</h2>
    {fleet.map(([name,img])=><div key={name}>
      <Image width={120} height={72} alt="" src={"/aircraft/"+img+".png"}/>
      <h3>{name}</h3>
      <Link href={"/performance?model="+encodeURIComponent(name)}>Performance</Link>
      <Link href={"/navlog?model="+encodeURIComponent(name)}>NavLog</Link>
    </div>)}
    <Link href="/navlog?model=Custom%20aircraft">NavLog for another aircraft →</Link>
   </section>
   <aside>
     <h2>Weather &amp; maps</h2>
     {links.map(([name,desc,url])=><Link key={url} href={url}><strong>{name}</strong><span>{desc}</span></Link>)}
     <h2>Flight documents</h2>
     <Link href="/briefing"><strong>Build briefing PDF</strong><span>Mission, supporting files and route pairs</span></Link>
   </aside>
  </div>
 </div>
}
