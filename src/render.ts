import {type Point,type Route,type Result,pose,move,frame,partners,width,height,radius,distanceAt,buffer,quarter} from './model.js'

const ink='#192821',ivory='#fff9e9',colors=['#58ffcf','#ffd173','#deccff'],dark=['#007460','#975918','#63499a']
const tau=2*Math.PI
export function handles(r:Route){
  const entry=pose(r,r.entry)
  return [entry,{...entry,x:entry.x+r.bend}]
}
export function draw(canvas:HTMLCanvasElement,rs:Route[],count:number,closest:Result,ghost:boolean,original?:Route) {
  const css=canvas.clientWidth,scale=Math.min(3,window.devicePixelRatio||1)*css/width
  if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale)
  }
  const g=canvas.getContext('2d')!,small=css<560
  g.setTransform(scale,0,0,scale,0,0)
  g.clearRect(0,0,width,height)
  const factor=Math.min(1.65,Math.max(1,700/css))
  const circle=(p:Point,r:number,fill:string,stroke?:string,w=.03)=>{
    g.beginPath();g.arc(p.x,p.y,r,0,tau);g.fillStyle=fill;g.fill()
    if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke()}
  }
  function line(points:Point[],color:string,w:number,dash:number[]=[]){
    g.beginPath();points.forEach(p=>g.lineTo(p.x,p.y))
    g.strokeStyle=color;g.lineWidth=w;g.setLineDash(dash);g.stroke();g.setLineDash([])
  }
  function label(p:Point,str:string,fill:string,color:string,size:number,pad:number){
    g.save();g.translate(p.x,p.y)
    // Use CSS-pixel sized text for consistent small-font rasterization.
    g.scale(1/100,1/100)
    g.font='bold '+Math.round(100*size)+'px Arial, sans-serif'
    const w=g.measureText(str).width+pad*200,h=size*160
    g.fillStyle=fill;g.beginPath();g.roundRect(-w/2,-h/2,w,h,h*.34);g.fill()
    g.textBaseline='middle';g.textAlign='center';g.fillStyle=color;g.fillText(str,0,1)
    g.restore()
  }
  g.lineCap='round';g.lineJoin='round'
  function trail(r:Route,i:number,old=false){
    const length=distanceAt(r,8)
    const pts=Array.from({length:161},(_,n)=>pose(r,n*length/160))
    const dash=old?[.11,.09]:[[],[.16,.13],[.012,.15]][i]
    const thick=(old?.032:i===0?.06:.051)*Math.sqrt(factor)
    line(pts,'#27180c59',thick+.045,dash)
    line(pts,old?'#fffbecb0':colors[i],thick,dash)
    if(old) return
    circle(pts[0],.069*factor,colors[i])
    for(const d of [length*.24,length*(i===0?.70:.52),length]){
      const p=pose(r,d),size=.17*Math.sqrt(factor)
      const wing=(sign:number)=>move(p,p.h+Math.PI+sign*.64,size)
      line([wing(1),p,wing(-1)],colors[i],thick*1.2)
    }
    if(!ghost)return
    g.save();g.globalAlpha=.70;g.fillStyle=colors[i]
    for(let d=.45,step=0;d<distanceAt(r,count)-.58;d+=.52,step++){
      const p=pose(r,d),side=step%2?1:-1,q=move(p,p.h+quarter*side,.155)
      g.save();g.translate(q.x,q.y);g.rotate(p.h+side*.16)
      g.beginPath();g.ellipse(.04,0,.085,.046,0,0,tau);g.fill()
      g.beginPath();g.ellipse(-.073,0,.036,.038,0,0,tau);g.fill();g.restore()
    }
    g.restore()
  }
  if(original){
    trail(original,0,true)
    for(const q of frame(original,count)) {
      g.setLineDash([.07,.05]);circle(q,radius,'#fff7df25','#fffbe4bd',.027);g.setLineDash([])
    }
  }
  for(const i of [2,1,0])trail(rs[i],i)
  if(closest.gap<buffer && closest.j>=0) {
    const a=frame(rs[closest.i],closest.count)[closest.a],b=frame(rs[closest.j],closest.count)[closest.b]
    const q={x:(a.x+b.x)/2,y:(a.y+b.y)/2}
    const left=q.x>width*.5?-1:1
    const anchor={x:q.x+left*1.8*factor,y:q.y-.55*factor}
    g.setLineDash([.09,.09]);circle(q,.52,'#ff9b312a','#ffbe75',.032);g.setLineDash([])
    line([q,{x:q.x+.55*left*factor,y:anchor.y},anchor],'#ffdfae',.021*factor)
    circle(q,.055*factor,'#ffcf83')
    label(anchor,closest.gap.toFixed(2)+' m','#38281fee','#ffe1a9',.225*factor,.16*factor)
  }
  const controls=handles(rs[0])
  const bendEnd=pose(rs[0],rs[0].entry+quarter*rs[0].bend)
  line([...controls,bendEnd],'#fff8da90',.018*factor,[.07,.095])
  for(const q of controls) {
    circle(q,.147*factor,'#143f35',ivory,.033*factor)
    circle(q,.066*factor,colors[0])
  }
  const tags:Point[]=[]
  const centers=rs.map(r=>pose(r,distanceAt(r,count)))
  for(const i of [2,1,0]){
    const p=centers[i],pair=partners(p)
    g.save()
    g.shadowColor='#180a04b0';g.shadowBlur=scale*.09;g.shadowOffsetY=.05*scale
    line(pair,ink,.20);line(pair,colors[i],.12)
    for(const q of pair)circle(q,radius,colors[i],ivory,.031)
    g.restore()
    pair.forEach((q,k)=>{
      const h=p.h+k*Math.PI
      const crest=move(q,h,.045)
      circle(q,.185,dark[i])
      circle(crest,.121,colors[i])
      line([move(q,h-.55,.175),move(q,h,.222),move(q,h+.55,.175)],ivory,.032)
    })
    const pos=[-quarter,quarter,Math.PI,0,-2.3,-.75,2.3,.75].map(h=>move(p,h,.54*factor+.25*Math.abs(Math.cos(p.h-h))))
    const tag=pos.find(q=>q.x>.5&&q.y>.5&&q.x<11.5&&q.y<6.94&&
      !tags.some(t=>Math.hypot(q.x-t.x,q.y-t.y)<.65*factor)&&
      !centers.some((t,j)=>j!==i&&Math.hypot(q.x-t.x,q.y-t.y)<.88))??pos[0]
    tags.push(tag)
    label(tag,'ABC'[i],ink,colors[i],.216*factor,.107*factor)
  }
  const x=.58,y=height-.6
  line([{x,y:y-.085},{x,y},{x:x+1,y},{x:x+1,y:y-.085}],ivory,small?.033:.024)
  label({x:x+.5,y:y-.23},'1 m','transparent',ivory,.19*factor,0)
}
