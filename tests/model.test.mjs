import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routes,scenes,analyze,frame,sweep,wall,edit,pose,severity,tickAt,last} from '../dist/model.js'

const p=(x,y=2)=>({x,y})
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol, a+' ≠ '+b)
test('sweep catches crossing between renders, equal velocities, contact and disjoint times',()=>{
  const hit=sweep(p(-20),p(20),p(0,-18),p(0,22))
  near(hit.t,.5);near(hit.gap,-.46)
  near(sweep(p(0),p(1),p(1),p(2)).gap,.54)
  near(sweep(p(0),p(0),p(0),p(0)).gap,-.46)
  near(sweep(p(-1),p(1),p(0,2.46),p(0,2.46)).gap,0)
  assert.ok(sweep(p(-1),p(3),p(0,-1),p(0,3)).gap>.3)
  near(wall(p(.23)),0);near(wall(p(8,7.3)),-.13)
  assert.deepEqual([-.01,0,.299,.3].map(severity),['Overlap','Close pass','Close pass','Clear'])
})
test('every initial exercise has a conflict and reproducible solution',()=>{
  const solutions=[{start:2},{start:3},{entry:7}]
  for(const [i,s] of scenes.entries()) {
    const solve=patch=>analyze(routes(s,{...s.initial,...patch}))
    assert.ok(solve({}).gap<.3)
    assert.ok(solve(solutions[i]).gap>=.3)
    assert.ok(solve({entry:4,travel:9.6}).gap>=.3)
  }
  const first=analyze(routes(scenes[0],scenes[0].initial))
  near(first.gap,.114797,.00001);near(first.count,6.55229,.0001)
})
test('frame stays connected over wrap and input stays bounded',()=>{
  const s=scenes[0],r={...s.b,h:-3}
  for(let i=0;i<=700;i++) {
    const [a,b]=frame(r,1+i/100);near(Math.hypot(a.x-b.x,a.y-b.y),.58)
    const d=i/100
    assert.ok(Math.abs(pose(r,d+.001).h-pose(r,d).h)<.001)
  }
  assert.equal(edit(s.initial,'entry',Infinity),s.initial)
  assert.equal(edit(s.initial,'start',999).start,5)
  assert.equal(edit(s.initial,'bend',-1).bend,1)
})
test('fixed tick playback agrees for 30, 60 and 144 Hz with delayed frames',()=>{
  for(const hz of [30,60,144]) {
    let tick=0
    for(let n=1;n<=hz*2;n++) tick=tickAt(120,n*1000/hz,.5)
    assert.equal(tick,312);assert.equal(tickAt(120,2000,.5),tick)
    assert.equal(tickAt(tick,9000,1),last)
  }
})

// Independent dense oracle: evaluate the circular turn directly in local axes.
// No use of production interpolation, body construction, wall or sweep code.
function reference(rs) {
  let min=Infinity
  const points=rs.map(()=>[[0,0],[0,0]])
  for(let n=0;n<=70000;n++){
    for(const [i,r] of rs.entries()){
      const d=Math.max(0,1+n/10000-r.start)*r.travel/7
      const t=Math.min(Math.PI/2,Math.max(0,(d-r.entry)/r.bend))
      const along=Math.min(d,r.entry)+r.bend*Math.sin(t)
      const across=r.bend*(Math.cos(t)-1)-Math.max(0,d-r.entry-Math.PI/2*r.bend)
      for(const [k,q] of points[i].entries()){
        const side=k===0?-.29:.29
        q[0]=r.x+along*Math.cos(r.h)-across*Math.sin(r.h)+side*Math.cos(r.h-t)
        q[1]=r.y+along*Math.sin(r.h)+across*Math.cos(r.h)+side*Math.sin(r.h-t)
        min=Math.min(min,Math.min(q[0],q[1],12-q[0],7.4-q[1])-.23)
        for(let j=0;j<i;j++) for(const other of points[j])
          min=Math.min(min,Math.hypot(q[0]-other[0],q[1]-other[1])-.46)
      }
    }
  }
  return min
}
test('swept solver agrees with independent 0.0001-count reference within 0.3 mm',()=>{
  const fixed={...scenes[0].b,travel:0,x:3,y:2}
  const line={...fixed,entry:20,x:1,travel:8}
  const cases=[
    [fixed,{...fixed,y:2.46}],[line,{...fixed,y:2.46}],[line,{...line,h:Math.PI,x:9}],
    [{...line,y:.23}],[{...line,x:.4}],[line,{...line,start:3,x:3}],
    ...scenes.flatMap(s=>[s.initial,{...s.initial,start:3},{...s.initial,bend:1,travel:14}].map(p=>routes(s,p)))
  ]
  let worst=0
  for(const rs of cases) {
    const delta=Math.abs(analyze(rs).gap-reference(rs))
    assert.ok(delta<=.0003,String(delta))
    worst=Math.max(worst,delta)
  }
  console.log('Largest absolute error (m)',worst)
})
