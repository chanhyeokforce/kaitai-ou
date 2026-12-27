'use strict'
const prices={glass:5000,floor:50000,pillar:10000,car:800000,pool:3000000,office:50000000}
const ranks=['見習い','ハンマー係','現場監督','解体社長','都市の天敵','更地の神']
const limits=[0,3e7,3e8,3e9,3e10,3e11], key='kaitaiou_v1', ground=691, dt=1/60
const tier=n=>limits.filter(x=>n>=x).length-1
const artLimits={'崩壊の格':25,'連鎖の広がり':30,'崩壊の間合い':25,'全壊のドラマ':20}
const stylePoints={'沈み込み':5,'横流れ':8,'パンケーキ':12,'吹き飛び':15,'横倒し':18,'ドミノ':25}
function createGame(random=Math.random,fx=()=>{}){
  let saved={}
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  const blocks=[],pillars=[], towers=[]
  const g={blocks,pillars,towers,state:'ready',reward:0,destroyed:0,fullDemolition:false,
    cumulative:saved.cumulative||0,best:saved.best||0,get rank(){return ranks[tier(this.cumulative)]},
    isNarigin:random()<.12,time:0,combo:0,mult:1,get totalBlocks(){return blocks.length},tapPillar,step}
  const types=['スリムタワー','ワイドビル','ステップタワー','ツインタワー','オーバーハング']
  const kind=Math.floor(random()*types.length),extra=Math.floor(random()*2)
  const luck={safe:0,events:[],bonus:0}
  Object.assign(g,{buildingType:types[kind],patterns:[],luck})
  const art=g.art={total:0,breakdown:Object.fromEntries(Object.keys(artLimits).map(k=>[k,0]))}
  g.bestArt=saved.bestArt??0
  const damagedRows=new Set(),damagedTowers=new Set()
  let firstBreak,nearFull,rhythm=0
  function judge(row){
    damagedRows.add(row)
    damagedTowers.add(row.rows)
    // Exclude the manual tap and the settling time after the last break.
    if(g.destroyed>1){
      firstBreak??=g.time
      const gap=g.time-last
      if(gap>=.12&&gap<1.2)rhythm+=gap<=.55?5:2
    }
    const ratio=g.destroyed/g.totalBlocks
    if(ratio>=.9)nearFull??=g.time
    const scores=art.breakdown
    const style=Math.max(0,...g.patterns.map(name=>stylePoints[name]))
    scores['崩壊の格']=Math.round(style*Math.min(1,g.destroyed/20))
    scores['連鎖の広がり']=Math.min(30,3*(damagedRows.size-1)+9*(damagedTowers.size-1))
    scores['崩壊の間合い']=Math.min(15,rhythm)+Math.min(10,Math.round(3*(g.time-(firstBreak??g.time))))
    if(ratio>=.98&&!scores['全壊のドラマ']){
      const wait=g.time-nearFull
      scores['全壊のドラマ']=wait>=.2&&wait<=1.2?20:10
    }
    art.total=Object.values(scores).reduce((a,b)=>a+b,0)
    if(art.total>=70)g.artMoment??=g.time
  }
  function tower(center,width,h,n,main,shape=()=>[center,width]){
    const rows=[]
    towers.push(rows)
    const rich=main&&g.isNarigin, carAt=Math.floor(n*(.3+.35*random()))
    for(let i=0;i<n;i++){
      const [x,w]=shape(i),bottom=ground-i*h
      const row={i,rows,x,bottom,parts:[],main,rich}
      rows.push(row)
      function add(type,dx,dy,width,height){
        const b={type,x:x+dx,y:bottom-dy,w:width,h:height,row,a:0,v:0,vx:0,spin:0,status:'fixed'}
        blocks.push(b);row.parts.push(b)
        return b
      }
      row.columns=[-1,1].map(s=>{
        const b=add('pillar',s*(w/2-17),(h-8)/2,26,h-8)
        pillars.push(b)
        return b
      })
      const office=main&&(i===n-1||rich&&i%3===1)
      if(office)add('office',0,(h-8)/2,w-60,h-8)
      else{
        const count=main?Math.round((w-60)/24):2,ww=(w-60)/count
        for(let k=0;k<count;k++)add('glass',(k-(count-1)/2)*ww,(h-8)/2,ww,h-8)
        if(main&&(i===carAt||rich))add('car',0,13,85,26)
      }
      row.slab=add('floor',0,h-4,w,8)
      if(main&&i===n-1)add('pool',0,h+12,144,24)
    }
  }
  // Load-bearing joints are at the base, setback, connecting floor or cantilever.
  const [joint,side,mode]=[
    [0,-1,'横倒し'],[0,1,'沈み込み'],[2,-1,'パンケーキ'],[1,1,'ドミノ'],[3,1,'吹き飛び']
  ][kind]
  switch(kind){
    case 0: tower(265,154,41,11+extra,true);tower(87,132,44,4,false);break
    case 1: tower(225,404,53,6+extra,true);break
    case 2: tower(225,390,47,9+extra,true,i=>[225,390-58*Math.floor(i/2)]);break
    case 3: tower(119,190,46,9+extra,true);tower(331,190,46,9,false);break
    case 4: tower(134,164,49,9+extra,true,i=>i<4?[134,164]:[238,372]);break
  }
  towers[0][joint].columns[side>0?1:0].joint=true
  // Draw hidden loot only after the visible layout is complete.
  const floors=blocks.filter(b=>b.type==='floor')
  const safe=random()<.6?floors[Math.floor(random()*floors.length)]:null
  let origin,pattern,critical,event,wind=0
  function record(name){
    if(!g.patterns.includes(name))g.patterns.push(name)
  }
  let last=-10,idle=0
  // A cracked storey transfers the loss of support upward with a delay.
  function fail(row,dir){
    if(row.start!=null)return
    row.start=g.time+(pattern==='沈み込み' ? .27 : .19)
    row.dir=dir
  }
  function destroy(b,dir){
    if(b.status==='dead')return
    b.status='dead'
    if(b.type==='pillar'||b.type==='floor')fail(b.row,dir)
    if(b===safe)luck.safe++
    g.combo=g.time-last<.84?g.combo+1:1
    g.mult=[1,2,5,10,30,100][[3,7,15,28,55].filter(n=>g.combo>=n).length]
    const old=g.reward
    g.reward+=prices[b.type]*g.mult
    g.destroyed++
    judge(b.row)
    last=g.time
    fx(b,g,String(old).length<String(g.reward).length)
  }
  function tapPillar(i){
    const b=pillars[i]
    if(!b||g.state!=='ready')return
    g.state='collapsing'
    const dir=Math.sign(b.x-b.row.x),r=b.row
    origin=r.i
    critical=r.main&&r.i===joint&&dir===side
    pattern=critical?mode:r.i>=r.rows.length-2?'吹き飛び':
      towers.length>1&&dir===(r.main?(kind===0?-1:1):(kind===0?1:-1))?'横倒し':
      dir<0?'沈み込み':'パンケーキ'
    const roll=random()
    event=roll<.05?'大当たり':roll<.25?'連鎖賞':roll<.4?'強風':null
    destroy(b,dir)
  }
  function release(row){
    row.released=true
    const style=row.domino?'ドミノ':pattern
    record(style)
    const below=row.rows[row.i-1]
    if((critical||style==='パンケーキ'&&row.i===origin)&&below)fail(below,row.dir)
    if(critical&&row.main&&row.i===joint&&towers.length>1){
      const next=towers[1][0]
      next.domino=true
      fail(next,row.dir)
      next.start+=.55
    }
    const above=row.rows[row.i+1]
    if(above){above.domino=row.domino;fail(above,row.dir)}
    for(const b of row.parts){
      if(b.status!=='fixed')continue
      if(!critical&&row.i===0&&(b.type==='pillar'||b.type==='glass'&&(b.x-row.x)*row.dir<0)){b.braced=true;continue}
      b.status='moving'
      const lean=(b.x-row.x)*row.dir/100
      b.vx=row.dir*(42+row.i*7+lean*16)
      b.spin=row.dir*(.34+row.i*.045+lean*.25)
      b.v=14+lean*12
      if(style==='パンケーキ'){b.v=155;b.vx=5*row.dir;b.spin=.03}
      if(style==='沈み込み'){b.v=48;b.vx=12*row.dir;b.spin=.12*row.dir}
      if(style==='吹き飛び'){
        b.vx=(Math.sign(b.x-row.x)||row.dir)*210
        b.v=-95;b.spin=b.vx/95
      }
      if(style==='ドミノ'){b.vx*=1.65;b.spin*=2}
      b.vx+=wind
    }
  }
  function step(){
    if(g.state!=='collapsing')return
    g.time+=dt
    if(g.time-last>=.84){g.combo=0;g.mult=1}
    if(event&&g.time>=.32){
      luck.events.push(event)
      if(event==='強風'){
        wind=random()<.5?-95:95
        record('横流れ')
        for(const b of blocks)if(b.status==='moving')b.vx+=wind
      }
      event=null
    }
    let active=false
    for(const rows of towers)for(const r of rows){
      if(r.start!=null&&!r.released){
        active=true
        if(g.time>=r.start)release(r)
      }
    }
    for(const b of blocks){
      if(b.status==='rest'){
        if(critical&&g.time>b.settled+.22){
          destroy(b,b.row.dir)
          continue
        }
        if(critical)active=true
        if(b.support?.status==='dead'||b.support?.status==='moving'){
          b.status='moving';b.support=null
        }else if(b.crush){
          active=true
          if(g.time>=b.crush)destroy(b.support,Math.sign(b.vx)||1)
        }
      }
      if(b.status!=='moving')continue
      active=true
      b.v+=235*dt
      b.x+=b.vx*dt;b.y+=b.v*dt;b.a+=b.spin*dt
      if(b.x<b.w/2||b.x>450-b.w/2){
        b.x=Math.max(b.w/2,Math.min(450-b.w/2,b.x));b.vx*=-.24
      }
      let hit=null,top=ground
      for(const c of blocks){
        if(c.status!=='fixed'&&c.status!=='rest')continue
        const edge=c.y-c.h/2
        if(edge>=top||b.y+b.h/2<edge||b.y-b.h/2>=c.y+c.h/2||
          Math.abs(c.x-b.x)>=(b.w+c.w)/2-1)continue
        // Ignore pre-existing overlaps such as parked cars behind windows.
        if(c.row===b.row&&c.status==='fixed')continue
        top=edge;hit=c
      }
      if(b.y+b.h/2<top)continue
      const speed=Math.hypot(b.v,b.vx*.65),dir=b.x>(hit?.row.x??225)?1:-1
      b.y=top-b.h/2
      // Intact lower decks absorb local impacts outside the load-bearing joint.
      const reinforced=hit?.braced||hit&&!critical&&hit.status==='fixed'&&hit.row.i<origin&&hit.row.rows===b.row.rows
      if(hit&&!reinforced&&speed>(hit.type==='floor'?170:110))destroy(hit,dir)
      if(speed>(b.type==='glass'?54:105))destroy(b,dir)
      else{
        b.status='rest';b.settled=g.time;b.support=hit;b.v=0
        b.crush=hit&&!reinforced&&b.type!=='glass'&&(hit.type!=='floor'||b.type==='floor')?g.time+1.05:0
      }
    }
    idle=active?0:idle+dt
    if(idle>1.45||g.time>=25-1e-9){
      g.state='result'
      g.fullDemolition=g.destroyed/g.totalBlocks>=.98
      if(g.fullDemolition)g.reward*=3
      const base=g.reward
      luck.safeBonus=luck.safe*base*.4
      luck.eventBonus=luck.events.includes('大当たり')?base*2:luck.events.includes('連鎖賞')?base*.6:0
      luck.bonus=luck.safeBonus+luck.eventBonus
      g.reward+=luck.bonus
      g.previous=g.best;g.best=Math.max(g.best,g.reward)
      g.cumulative+=g.reward
      g.artRecord=art.total>g.bestArt
      g.bestArt=Math.max(g.bestArt,art.total)
      try{localStorage.setItem(key,JSON.stringify({best:g.best,cumulative:g.cumulative,bestArt:g.bestArt}))}catch{}
    }
  }
  return g
}
if(typeof module!=='undefined')module.exports=createGame
if(typeof window!=='undefined')start()

function start(){
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d')
  c.scale(2,2)
  const ink='#101e38',gold='#ffda32',white='#fff',red='#ff4834'
  const money=n=>n.toLocaleString('en-US')+'円'
  function box(x,y,w,h,color,r=0,stroke='',line=2){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
    if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
  }
  function poly(color,...pts){
    c.beginPath()
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
    c.closePath();c.fillStyle=color;c.fill()
  }
  function gradient(y,h,...colors){
    const gr=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((v,i)=>gr.addColorStop(i/(colors.length-1),v))
    return gr
  }
  function label(str,x,y,size,color=white,max=440,outline=0,align='center'){
    c.font='1000 '+size+'px Arial,"Noto Sans CJK JP",sans-serif'
    c.textAlign=align;c.textBaseline='middle';c.lineJoin='round'
    if(outline){c.strokeStyle=ink;c.lineWidth=outline;c.strokeText(str,x,y,max)}
    c.fillStyle=color;c.fillText(str,x,y,max)
    c.lineWidth=size*.025;c.strokeStyle=color;c.strokeText(str,x,y,max)
  }
  function hazard(y){
    box(0,y,450,10,ink)
    for(let x=-20;x<460;x+=30)poly(gold,x,y,x+15,y,x+7,y+10,x-8,y+10)
  }
  let g,particles=[],shake=0,pop=0,clock=0,ac,noise,lastSound=-1
  function sound(){
    if(!window.AudioContext)return
    if(!ac){
      ac=new AudioContext()
      noise=ac.createBuffer(1,ac.sampleRate*.25,ac.sampleRate)
      const data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }
    ac.resume()
  }
  function note(freq,vol,duration,delay=0){
    if(!ac)return
    const t=ac.currentTime+delay,o=freq?ac.createOscillator():ac.createBufferSource(),v=ac.createGain()
    if(freq){o.frequency.value=freq;o.type='triangle'
      if(freq<150)o.frequency.exponentialRampToValueAtTime(28,t+duration)
    }else o.buffer=noise
    v.gain.setValueAtTime(vol,t);v.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(v).connect(ac.destination);o.start(t);o.stop(t+duration)
  }
  function effects(b,game,digit){
    shake=Math.max(shake,digit?9:4);pop=Math.max(pop,digit?1:.38)
    if(clock-lastSound>.055||digit){
      lastSound=clock;note(110,.24,.29);note(0,.062,.18)
      const f=440+Math.min(game.combo,40)*17
      note(f,.07,.16)
      if(game.mult>=5||digit)note(f*1.5,.05,.19,.04)
      if(game.mult>=30||digit)note(f*2,.04,.22,.08)
    }
    for(let i=0;i<12&&particles.length<180;i++)particles.push({
      x:b.x,y:b.y,vx:Math.random()*320-160,vy:-Math.random()*235,
      life:.35+Math.random()*.5,color:[white,gold,ink,'#90dcff'][i%4],s:3+Math.random()*7})
  }
  function reset(){
    g=createGame(Math.random,effects);particles=[];pop=shake=0
    window.__kaitai={tapPillar:g.tapPillar,get pillars(){return g.state==='ready'?g.pillars.map(({x,y})=>({x,y})):[]}}
    for(const k of ['state','reward','destroyed','totalBlocks','fullDemolition','cumulative','rank','isNarigin','buildingType','patterns','luck','art','bestArt'])
      Object.defineProperty(window.__kaitai,k,{get:()=>g[k]})
  }
  reset()
  function target(x,y){
    return g.pillars.findIndex(b=>Math.abs(x-b.x)<22&&Math.abs(y-b.y)<b.h/2+4)
  }
  function pointer(e){
    const r=canvas.getBoundingClientRect()
    return [(e.clientX-r.left)*450/r.width,(e.clientY-r.top)*800/r.height]
  }
  canvas.onpointermove=e=>{
    const [x,y]=pointer(e)
    canvas.style.cursor=(g.state==='ready'&&target(x,y)>=0||g.state==='result'&&x>51&&x<399&&y>659&&y<736)?'pointer':'default'
  }
  canvas.onpointerdown=e=>{
    const [x,y]=pointer(e)
    if(g.state==='ready'&&target(x,y)>=0){sound();g.tapPillar(target(x,y))}
    else if(g.state==='result'&&x>51&&x<399&&y>659&&y<736){reset();note(660,.1,.12)}
  }
  function city(){
    box(-15,0,480,700,gradient(85,585,'#269af5','#70dbff','#fff6cb'))
    for(const [x,y,s] of [[-44,210,1],[295,175,.78],[197,345,1.15],[-60,440,.8],[337,265,.44]]){
      c.save();c.translate(x,y);c.scale(s,s)
      box(0,0,211,9,'#ffffffbf',6);box(25,-12,143,18,white,10)
      box(58,-31,76,34,white,18);box(115,-21,32,25,white,12);c.restore()
    }
    for(let j=0;j<2;j++){
      for(let i=0;i<12;i++){
        const x=i*48-25+j*17,y=375+j*119+(i*73+j*51)%137
        const col=j?'#4c89b6':'#85c5e1'
        box(x+10,y-12,23,15,col);box(x,y,46,700-y,col)
        box(x,y,8,700-y,'#12447422')
        for(let a=x+13;a<x+43;a+=10)for(let b=y+9;b<680;b+=15)box(a,b,5,8,'#dbffff73')
      }
    }
    box(-10,ground,470,120,'#374665');box(-10,ground,470,6,'#bbcde0')
    for(let x=0;x<470;x+=55)box(x,706,31,4,'#8898b2')
  }
  const bg=document.createElement('canvas')
  bg.width=900;bg.height=1600;city();bg.getContext('2d').drawImage(canvas,0,0)
  function drawBlock(b){
    const {w,h,type,row}=b,x=-w/2,y=-h/2
    c.save();c.translate(b.x,b.y);c.rotate(b.a)
    if(type==='floor'){
      box(x,y,w,h,'#8ca0be',1,ink,2);box(x+2,y+1,w-4,2,'#e5f6ff')
      for(let i=x+12;i<w/2;i+=30)box(i,0,3,2,ink)
    }else if(type==='pillar'){
      const pulse=g.state==='ready'?.5+.5*Math.sin(clock*4+row.i*.45):0
      box(x-2,y,w+4,h,'#eb6620',3,ink,3)
      box(x+1,y+1,w-4,h-5,pulse>.55?'#fff26a':'#ffce26',2)
      box(x+2,y+2,4,h-8,'#fff9ab')
      for(const j of [-6,2])poly(ink,-8,j-2,0,j+2,8,j-2,8,j+3,0,j+7,-8,j+3)
      box(x,y,w,3,'#fff7a1');box(x,-y-4,w,3,'#ff9222')
      if(b.joint)for(const j of [-1,1])box(-12,j*(h/2-5)-2,24,4,'#ff5836',1,ink,1)
    }else if(type==='glass'){
      box(x,y,w,h,row.rich?'#ef9c20':row.main?'#1e548c':'#38517d',0,ink)
      box(x+3,y+4,w-6,h-9,gradient(y,h,...(row.rich?['#ffe352','#ff9136']:row.main?['#77eeff','#2287db']:['#bcbcff','#6078c3'])))
      poly('#ffffff55',x+4,y+5,4,y+5,x+4,8)
      box(x+3,7,w-6,2,'#ffffff66')
    }else if(type==='office'){
      box(x,y,w,h,gradient(y,h,'#fff57e','#ff9b0a'),0,ink,3)
      for(const s of [-1,1]){
        box(s*(w/2-8)-5,y,10,h,'#ffe577',0,'#ce7000')
        label('✦',s*Math.min(44,w/2-16),0,18,white)
      }
      poly('#953714',-25,-10,-12,-2,0,-15,12,-2,25,-10,19,9,-19,9)
      box(-19,11,38,3,'#953714');label('◆',0,0,13,gold)
    }else if(type==='car'){
      poly(ink,-43,9,-42,-3,-23,-6,-11,-13,14,-13,26,-5,42,-2,43,9)
      box(-40,-3,80,11,red,4);poly(red,-27,-2,-10,-11,14,-11,27,-2)
      poly(ink,-18,-4,-9,-10,0,-10,0,-4);poly(ink,3,-10,13,-10,21,-4,3,-4)
      box(30,-2,9,4,white,2);box(-31,2,57,2,'#ff9570')
      for(const i of [-25,25]){box(i-7,0,14,14,ink,7);box(i-3,4,6,6,white,3)}
    }else{
      box(x,-5,w,17,'#00c9f4',3,ink,3);box(x+2,-4,w-4,4,white)
      for(let i=x+6;i<65;i+=19)box(i,4,12,3,'#72f6ff',2)
      for(const i of [36,50]){box(i,-18,5,27,ink,2);box(i+1,-17,2,24,white)}
      box(40,-13,11,3,ink)
      box(-52,-12,32,12,red,6,ink);box(-44,-12,15,12,white)
    }
    c.restore()
  }
  function hud(){
    box(0,0,450,94,ink);hazard(94)
    if(g.state==='ready'){
      c.save();c.translate(92,46);c.rotate(-.065)
      box(-47,-38,94,29,red,5)
      label('爆裂！',3,-24,22)
      label('解体王',0,17,46,'#b94918',169,7)
      label('解体王',0,12,46,gold,169)
      c.restore()
      box(190,11,246,72,'#071327',10,'#374767')
      label('解 体 報 酬',313,29,15,'#a7c7eb')
      label(money(0),313,59,37,gold)
      box(12,113,200,34,ink,8)
      label(g.buildingType,112,130,19,white,184)
      label('柱の赤い帯に注目！',225,705,14,gold,240,4)
      if(g.isNarigin){
        box(265,111,173,38,ink,8,gold)
        label('★ 成金タワー ★',351,130,19,gold)
      }
    }else{
      label('解 体 報 酬',225,19,16,'#a7c7eb')
      label(money(g.reward),225,59,49+15*pop,pop>.57?white:gold,390+54*pop,6)
      const news=[g.luck.safe?'金庫ヒット +40%':'',...g.luck.events.map(e=>e==='連鎖賞'?'連鎖賞 +60%':e==='大当たり'?'大当たり +200%':e)].filter(Boolean)
      if(news.length)label(news.join('  /  '),225,169,20,gold,410,6)
      if(g.time-g.artMoment<.8)label('★ 芸術的！',225,211,30,'#75ffee',340,7)
      if(g.combo)label(g.combo+' COMBO  ×'+g.mult,225,131,29+pop*4,gold,415,8)
    }
    box(0,720,450,80,ink)
    if(g.state==='ready'){
      label('▼',36,758+4*Math.sin(clock*5),22,gold)
      label('柱を1本タップして消せ！',230,757,29,white,343)
      label('▼',414,758+4*Math.sin(clock*5),22,gold)
    }else{
      label('破壊率',69,758,19)
      box(115,749,228,18,'#374767',8)
      box(115,749,228*g.destroyed/g.totalBlocks,18,gold,8)
      label(Math.floor(100*g.destroyed/g.totalBlocks)+'%',392,758,23,gold)
    }
    hazard(790)
  }
  function result(){
    box(0,0,450,800,'#06112ad9')
    box(20,25,410,744,ink,22,'#587595',3)
    label('◆  解 体 結 果  ◆',225,51,21,gold)
    label(g.buildingType+'  /  '+g.patterns.join('・'),225,80,16,white,374)
    const {safe,events,safeBonus,eventBonus}=g.luck
    label([safe?'金庫 +'+money(safeBonus):'金庫なし',events[0]||'イベントなし'].join('　')+
      (eventBonus?' +'+money(eventBonus):''),225,224,15,gold,370)
    label('最終報酬',225,108,18)
    label(money(g.reward),225,151,53,gold,380)
    const pct=Math.floor(100*g.destroyed/g.totalBlocks)
    label('破壊率 '+pct+'%　'+(g.fullDemolition?'全壊ボーナス ×3':'全壊ボーナスなし'),225,197,20,g.fullDemolition?gold:white)
    if(pct>=90&&!g.fullDemolition)label('惜しい！あと少しで全壊だった',225,250,17,'#ff9559')
    label(g.reward>g.previous?'★ 自己ベスト更新！':'自己ベストまで '+money(g.best-g.reward),225,277,21,gold)
    label('前回までの自己ベスト  '+money(g.previous),225,304,16,'#c6d9ee')
    const t=tier(g.cumulative),card=[['#fffbee','#ded2b7'],['#e9eff5','#99afc7'],['#a1b4ca','#fff','#a4bccd'],['#ffdf68','#fff6ba','#e8a639'],['#ffa929','#fff8ab','#ffbe26','#fff596'],['#ff98ac','#fff684','#96ffe8','#a8aeff','#ffb4fc']][t]
    const mint='#75ffee'
    box(40,325,370,137,'#082836',14,mint)
    label('芸術点  '+g.art.total+' / 100点',56,352,24,mint,196,0,'left')
    label((g.artRecord?'★ 更新！ ':'')+'最高 '+g.bestArt+'点',394,352,16,mint,134,0,'right')
    box(55,375,340,1,'#39717a')
    Object.entries(g.art.breakdown).forEach(([name,value],i)=>{
      const x=54+176*(i%2),y=401+34*Math.floor(i/2)
      label(name,x,y,15,white,99,0,'left')
      label(value+'/'+artLimits[name],x+163,y,17,mint,59,0,'right')
    })
    box(46,477,358,165,gradient(477,165,...card),14,white)
    box(54,485,342,149,'transparent',10,ink)
    label('解 体 業 許 可 証',225,505,19,ink)
    box(70,520,310,2,ink)
    label(g.rank,225,546,33,ink)
    label('累計報酬  '+money(g.cumulative),225,584,18,ink,310)
    label(t===5?'★ 最高称号 ★':'次の称号まであと '+money(limits[t+1]-g.cumulative),225,612,15,ink,310)
    box(51,666,348,72,'#db7620',14)
    box(51,659,348,70,gold,14)
    label('もう1回',225,694,32,ink)
  }
  let prev=performance.now(),acc=0,started
  function frame(now){
    const delta=Math.min(.1,(now-prev)/1000);prev=now;clock+=delta
    if(g.state==='collapsing'){
      started??=now
      acc+=delta*(now-started<12000 ? .64 : 1.4)
      while(acc>=dt){g.step();acc-=dt}
      if(now-started>=24990&&g.state==='collapsing'){g.time=25;g.step()}
      if(g.state==='result')[523,659,784,1046].forEach((f,i)=>note(f,.12,.46,i*.105))
    }else{started=null;acc=0}
    pop=Math.max(0,pop-delta*3);shake*=Math.exp(-delta*8)
    c.save();c.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake)
    c.drawImage(bg,0,0,450,800)
    for(const b of g.blocks)if(b.status!=='dead')drawBlock(b)
    particles=particles.filter(p=>p.life>0)
    for(const p of particles){
      p.life-=delta;p.x+=p.vx*delta;p.y+=p.vy*delta;p.vy+=500*delta
      box(p.x,p.y,p.s,p.s,p.color)
    }
    c.restore()
    hud()
    if(g.state==='result')result()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
