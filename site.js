'use strict';

// The downloaded edition includes the video files. The hosted edition uses Adobe's public players.
const localVideos = false;
const $ = selector => document.querySelector(selector);
const el = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const total = projects.length;
const wrap = (n, size = total) => ((n % size) + size) % size;
const offset = delta => wrap(delta + total / 2) - total / 2;
const digits = n => String(n).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const reel = $('#reel'), stage = $('#stage'), track = $('#track');
const progress = $('#progress'), detail = $('#detail'), lightbox = $('#lightbox');

const homeTitle = document.title;
let selected = -1, position = 0, target = 0, frame, lastTime = 0, gesture;
let page = 'work', current = 0, artIndex = 0, group = 'All';
let audio;

function tick() {
  if (!audio || $('#audio').getAttribute('aria-pressed') !== 'true') return;
  const tone = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
  tone.type = 'sine';
  tone.frequency.setValueAtTime(680, t);
  tone.frequency.exponentialRampToValueAtTime(210, t + .065);
  gain.gain.setValueAtTime(.07, t);
  gain.gain.exponentialRampToValueAtTime(.0001, t + .076);
  tone.connect(gain).connect(audio.destination);
  tone.start(t);
  tone.stop(t + .085);
}
$('#audio').onclick = function () {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  audio.resume();
  const enable = this.getAttribute('aria-pressed') === 'false';
  this.setAttribute('aria-pressed', String(enable));
  this.querySelector('strong').textContent=enable?'On':'Off';
  this.title = enable ? 'Turn sound off' : 'Turn sound on';
  tick();
};

const imageFor = (p, alt, grid=false) => {
  const img = new Image();
  img.alt = alt;
  img.style.objectPosition = p.position + ' center';
  img.draggable = false;
  img.src = grid && p.thumbnail ? p.thumbnail : p.cover;
  return img;
};
const hints = Array.from(document.querySelectorAll('.inquiries strong'));
const lerp = (a,b,t) => a+(b-a)*t;
const ease = t => t*t*(3-2*t);
const narrow = matchMedia('(max-width: 850px)');
const mobile = ()=>narrow.matches && innerHeight > 490;
// The wordmark is rotated, so its width determines how far down it reaches.
// The full-screen mobile menu is independent of the sticky Playground header.
const mast=$('.mast'), identity=$('.identity'), navigation=$('.navigation');
const headerObserver=new ResizeObserver(()=>{
  const height=Math.max(identity.offsetWidth,narrow.matches?0:navigation.offsetHeight);
  mast.style.setProperty('--mast-content',height+'px');
});
headerObserver.observe(identity);
headerObserver.observe(navigation);
const index = $('#directory'), digit = $('#counter');
const tones = Array.from({length:3},()=>{
  const tile=el('i');
  $('#colors').append(tile);
  return tile;
});
progress.max = total;
$('#total').textContent = '/' + digits(total);
const entries = projects.map((p,i)=>{
  const entry=el('button','project-label');
  entry.tabIndex = -1;
  entry.append(el('span','kind',p.discipline),el('strong','',p.title),el('i'),el('span','blurb',p.summary));
  entry.onclick=()=>{if (!suppressClick) i===selected ? openProject(i):goTo(i)};
  index.append(entry);
  return entry;
});
const prints = projects.map((p,i)=>{
  const node=el('button','print');
  const face=el('span','paper');
  const img=imageFor(p,p.alt,true);
  if(i===0) img.fetchPriority='high';
  node.dataset.index=i;
  node.dataset.slug=p.slug;
  node.tabIndex=-1;
  node.setAttribute('aria-label','Select '+p.title+(p.campaign?' web campaigns':''));
  face.append(img);
  node.append(face);
  track.append(node);
  return node;
});
// Drive the captions, counter and colour chips with the same fractional
// position as the artwork. Reversing a drag reverses the transition too.
const fields = [
  [$('#role'), p=>p.role],
  [$('.project-meta .date span'), p=>p.campaign?'Year':'Published'],
  [$('#published'), p=>p.published],
  [$('#format'), p=>p.format]
];
const swatches = projects.map(p=>p.palette.map(hex=>
  hex.slice(1).match(/../g).map(channel=>parseInt(channel,16))
));
let lastCaptionPosition;
function moveCaptions(){
  const pos = reduced.matches ? Math.round(position) : position;
  if(pos===lastCaptionPosition) return;
  lastCaptionPosition=pos;
  const base=Math.floor(pos), from=wrap(base), to=wrap(base+1);
  const fraction=pos-base, distance=Math.round(pos)-pos;
  const opacity=ease(Math.min(1,(.5-Math.abs(distance))/.4));
  for (const [node,read] of fields) {
    const changes=read(projects[from])!==read(projects[to]);
    node.style.opacity=changes?opacity:1;
    node.style.transform=changes && distance?'translateY('+(distance*14)+'px)':'';
  }
  digit.style.opacity=opacity;
  digit.style.transform=distance?'translateY('+(distance*.23)+'em)':'';
  const blend=ease(fraction);
  tones.forEach((tone,j)=>{
    const rgb=swatches[from][j].map((v,k)=>Math.round(lerp(v,swatches[to][j][k],blend)));
    tone.style.backgroundColor='rgb('+rgb.join(',')+')';
  });
}

function select(i) {
  if(i===selected) return;
  const prior=selected;
  if (prior>=0) {
    prints[prior].classList.remove('active');
    prints[prior].tabIndex=-1;
    prints[prior].setAttribute('aria-label','Select '+projects[prior].title+(projects[prior].campaign?' web campaigns':''));
    entries[prior].classList.remove('active');
    entries[prior].tabIndex=-1;
    if(!detail.open && !reel.hidden) tick();
  }
  selected=i;
  const p=projects[i];
  prints[i].tabIndex=0;
  prints[i].classList.add('active');
  prints[i].setAttribute('aria-label','Open '+p.title+(p.campaign?' web campaigns':''));
  entries[i].classList.add('active');
  entries[i].tabIndex=0;
  if(prior>=0 && document.activeElement===prints[prior]) prints[i].focus({preventScroll:true});
  if(prior>=0 && document.activeElement===entries[prior]) entries[i].focus({preventScroll:true});
  for (const [node,read] of fields) node.textContent=read(p);
  $('#current-title').textContent=p.title+', '+p.discipline+', '+p.year;
  digit.textContent=digits(i+1);
  progress.value=i+1;
  progress.setAttribute('aria-valuetext',(i+1)+' of '+total+', '+p.title);
}

// Poses are expressed as affine transforms of a single uncut print.
// Neighbours overlap along a diagonal. The selected page steps free of both stacks.
let tiltX=0,tiltY=0,aimX=0,aimY=0,tiltFrame;
let screen={width:innerWidth,height:innerHeight};
function draw(){
  const focus=wrap(Math.round(position));
  if (reel.hidden) { select(focus); moveCaptions(); return; }
  const phone=mobile(), w=screen.width,h=screen.height;
  const unit=phone ? Math.min(w*1.57,h*.81) : Math.min(h,w*.61);
  const stepY=phone ? 0 : Math.max(130,Math.min(.25*h,.257*w));
  const captionRange=h<680 ? .16 : .21;
  const extraHeight = phone ? 0 : Math.max(0,h-unit);
  const turn = Math.max(-1,Math.min(1,target-position));
  const motion = reduced.matches ? 0:1;
  prints.forEach((node,i)=>{
    const d=offset(i-position), abs=Math.abs(d);
    const on=abs < 7.75;
    node.style.visibility=on?'visible':'hidden';
    if (on) {
      const sign=Math.sign(d), s=ease(Math.min(1,abs/.98)), side=d>0;
      const x = -unit * ((phone ? (side ? .178 : .12) : (side ? .26 : .163))*s*sign + .0305*d) + tiltX*unit*(.013+.023*s);
      const pitch=phone ? (side ? .52:.345) : (side ? .493:.411);
      const overlap = side ? .25*extraHeight : .045*extraHeight;
      const y = (h*pitch-overlap)*sign*s + unit*.057*d + tiltY*unit*(.014+s*.019);
      const coverScale=1+Math.min(.213,.52*extraHeight/w);
      const a=lerp(coverScale,.944,s), b=lerp(.017,.151,s)+tiltX*.016;
      const c=lerp(-.026,.098,s)+tiltY*.017+motion*turn*.078;
      const e=lerp(.982*coverScale,.945,s);
      node.style.transform='translate(-50%,-50%) translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) matrix('+[a,b,c,e,0,0].join(',')+')';
      node.style.zIndex=1000-Math.round(abs*50);
    }
    const title=entries[i];
    const shown=phone ? i===focus : abs<3.4;
    title.style.visibility=shown?'visible':'hidden';
    if(shown){
      // On phones the next print passes through the caption area.
      // Fade the type clear of the print before it crosses that space.
      const offsetY=phone ? motion*24*d : stepY*d;
      title.style.transform='translate3d(-50%,calc(-50% + '+offsetY.toFixed(2)+'px),0)';
      const alpha=phone ? 1-motion*ease(Math.min(1,abs/captionRange))
                        : Math.max(.055,1-.77*ease(Math.min(abs,1))-.116*Math.max(abs-1,0));
      title.style.opacity=alpha;
      title.style.pointerEvents=phone && alpha<.25?'none':'';
    }
  });
  select(focus);
  moveCaptions();
}
function parallax(){
  tiltX=lerp(tiltX,aimX,.11);
  tiltY=lerp(tiltY,aimY,.11);
  if (!frame && !reel.hidden && !detail.open) draw();
  tiltFrame=Math.abs(tiltX-aimX)+Math.abs(tiltY-aimY) > .003 ? requestAnimationFrame(parallax) : 0;
}
function aim(x,y) {
  if(mobile()||reduced.matches||gesture) return;
  aimX=x;
  aimY=y;
  if(!tiltFrame) tiltFrame=requestAnimationFrame(parallax);
}
reel.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse') aim(e.clientX/innerWidth-.5,e.clientY/innerHeight-.5);
});
reel.addEventListener('pointerleave',()=>aim(0,0));
function measure(){
  screen={width:reel.clientWidth||innerWidth,height:reel.clientHeight||innerHeight};
  draw();
}
new ResizeObserver(measure).observe(reel);
window.addEventListener('resize',measure);
let velocity=0;
function animate(now){
  const dt=lastTime ? Math.min(48,now-lastTime) : 16;
  lastTime=now;
  if(gesture?.moved){
    position=lerp(position,target,1-Math.exp(-dt/44));
    velocity=0;
  }else{
    // Critical damping gives the type and artwork a gentle start together.
    // Keep the current velocity when another wheel or key event arrives.
    const time=88, decay=Math.exp(-dt/time);
    const gap=position-target, change=(velocity+gap/time)*dt;
    position=target+(gap+change)*decay;
    velocity=(velocity-change/time)*decay;
  }
  const moving=(Math.abs(target-position)>.0006 || Math.abs(velocity)>.00001) && !reduced.matches;
  if(!moving){position=target;velocity=0}
  draw();
  if(moving) frame=requestAnimationFrame(animate);
  else {frame=null;lastTime=0;stage.classList.remove('moving')}
}
function seek(value,immediate=false){
  target=value;
  if (immediate || reduced.matches){
    cancelAnimationFrame(frame);
    frame=null;
    lastTime=0;
    position=value;
    velocity=0;
    stage.classList.remove('moving');
    draw();
  } else if(!frame){
    stage.classList.add('moving');
    frame=requestAnimationFrame(animate);
  }
}
const moveBy=delta=>seek(Math.round(target)+delta);
const goTo=(i,immediate=false)=>seek(Math.round(target)+offset(i-Math.round(target)),immediate);
$('#scroll').onclick=()=>moveBy(1);
progress.oninput=()=>goTo(Number(progress.value)-1,true);
let lastWheel=0, wheelSum=0, lastStep=0;
window.addEventListener('wheel', e=>{
  if(page!=='work'||document.querySelector('dialog[open]')||gesture||e.ctrlKey||document.body.classList.contains('menu-open')) return;
  e.preventDefault();
  const delta = Math.abs(e.deltaX)>Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const now=performance.now();
  if(now-lastWheel>145 || Math.sign(delta)!==Math.sign(wheelSum)) wheelSum=0;
  lastWheel=now;
  wheelSum+=delta*(e.deltaMode?30:1);
  if(Math.abs(wheelSum)>=32 && (now-lastStep>265||!lastStep)){
    moveBy(Math.sign(wheelSum));
    lastStep=now;
    wheelSum=0;
  }
},{passive:false});

let suppressClick=false;
reel.onpointerdown=e=>{
  if(e.button!==0 || !e.isPrimary || e.target.closest('input,#scroll,#watch'))return;
  gesture={x:e.clientX,y:e.clientY,origin:position,last:0,time:e.timeStamp,speed:0,pointer:e.pointerId};
};
reel.onpointermove=e=>{
  if(!gesture || e.pointerId!==gesture.pointer)return;
  const dx=gesture.x-e.clientX,dy=gesture.y-e.clientY;
  if(!gesture.moved && Math.hypot(dx,dy)<7)return;
  if(!gesture.moved){
    gesture.moved=true;
    gesture.vertical=Math.abs(dy)>Math.abs(dx);
    reel.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  }
  const v=(gesture.vertical?dy:dx)/Math.min(225,Math.max(118,screen.height*.207));
  const elapsed=e.timeStamp-gesture.time;
  if(elapsed>0) gesture.speed=(v-gesture.last)/elapsed;
  gesture.last=v;
  gesture.time=e.timeStamp;
  seek(gesture.origin+v);
};
function endDrag(e){
  if (gesture?.pointer!==e.pointerId) return;
  if(gesture.moved){
    const speed=e.timeStamp-gesture.time<75 ? gesture.speed:0;
    const delta=gesture.last+Math.max(-2,Math.min(2,speed*79));
    const step=Math.abs(delta)>.22&&Math.abs(delta)<.5?Math.sign(delta):Math.round(delta);
    seek(Math.round(gesture.origin)+step);
    suppressClick=true;
    setTimeout(()=>{suppressClick=false},110);
  }
  gesture=null;
  stage.classList.remove('dragging');
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
stage.onclick=e=>{
  const button=e.target.closest('.print');
  if(!button||suppressClick)return;
  const i=+button.dataset.index;
  if(i===selected)openProject(i); else goTo(i);
};


function renderGrid() {
  const nodes = [];
  projects.forEach((p,i) => {
    if (group !== 'All' && !p.groups.includes(group)) return;
    const link = el('a','tile');
    link.href = '#project/'+p.slug;
    link.dataset.index = i;
    const holder = el('div');
    if (group==='Web campaigns' && p.campaign) {
      const keys = p.campaign.brand==='ey' ? ['sunday-mobile','crowning-mobile'] : ['outerwear','women'];
      for (const key of keys) {
        const img = new Image();
        img.alt = '';
        img.src = p.campaign.assets[key].src;
        const frame = el('span');
        frame.append(img);
        holder.append(frame);
      }
    } else holder.append(imageFor(p,'',true));
    link.append(holder,el('h3','',p.title),el('p','',p.discipline + ' · ' + p.year));
    nodes.push(link);
  });
  $('#grid').classList.toggle('campaign-pair',group==='Web campaigns');
  $('#grid').replaceChildren(...nodes);
  $('#amount').textContent = nodes.length;
  for (const b of $('#filters').children) b.setAttribute('aria-pressed',String(b.textContent===group));
}
for (const filter of new Set(['All',...projects.flatMap(p=>p.groups)])) {
  const button = el('button','',filter);
  button.onclick = () => {
    group=filter;
    if(group==='Web campaigns'||location.hash==='#web-campaigns')
      history.replaceState(null,'',group==='Web campaigns'?'#web-campaigns':'#grid');
    renderGrid();
  };
  $('#filters').append(button);
}

// Hash links work on a static host, inside a subdirectory and straight from disk.
let returnPage = 'work', returnScroll = 0;
function openProject(i) { location.hash = 'project/' + projects[i].slug; }
function projectStep(direction) {
  let i = current;
  do {i = wrap(i + direction)} while (returnPage==='grid' && group!=='All' && !projects[i].groups.includes(group));
  return i;
}
function advance(direction) {
  const i = projectStep(direction);
  history.replaceState(history.state,'','#project/' + projects[i].slug);
  showProject(i);
}

let spreadTransition;
function showProject(i) {
  const p = projects[i];
  const changing = detail.open && i!==current;
  current = i;
  if (!detail.open) {
    returnPage = page;
    returnScroll = scrollY;
    detail.showModal();
  }
  if (lightbox.open) lightbox.close();
  document.title = (p.campaign ? p.originalTitle : p.title) + ' — Sriram Chintalapudi';
  $('#name').textContent = p.title;
  $('#story').textContent = p.description;
  $('#category').textContent = p.discipline + ' · ' + p.year;
  $('#source').href = p.url;
  $('#source').textContent = p.campaign ? 'Visit website ↗' : 'View on Behance';
  detail.classList.toggle('retail', !!p.campaign);
  if (p.campaign) detail.dataset.brand = p.campaign.brand;
  else delete detail.dataset.brand;
  $('#slide-number').textContent = digits(i+1) + ' / ' + digits(total);
  $('#palette').replaceChildren(...p.palette.map(colour=>{
    const swatch = el('i');
    swatch.style.background = colour;
    return swatch;
  }));
  $('#continue strong').textContent = projects[projectStep(1)].title;
  const gallery = $('#gallery');
  gallery.replaceChildren();
  const figures = p.campaign ? [] : p.images.map(([path,w,h],j)=>{
    const button = el('button');
    button.style.maxWidth = Math.min(w*1.12, h>w*1.12?820:1600) + 'px';
    button.setAttribute('aria-label','Enlarge ' + p.title + ' image ' + (j+1));
    const img = new Image(w,h);
    img.alt = p.title + ' — ' + p.discipline + ', image ' + (j+1);
    img.loading = j === 0 ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.src = path;
    button.append(img);
    button.onclick = () => showArtwork(j);
    return button;
  });
  const players = p.clips.map(([url,w,h,file],j)=>{
    const player = el(localVideos?'video':'iframe');
    player.style.aspectRatio = w+' / '+h;
    player.title = p.title + ' — video ' + (j+1);
    player.style.maxWidth = h>w ? '520px' : '100%';
    if (localVideos) {
      player.controls = true;
      player.playsInline = true;
      player.preload = 'metadata';
      player.src = 'videos/' + file;
    } else {
      player.allowFullscreen = true;
      player.allow = 'fullscreen; picture-in-picture';
      player.loading = 'lazy';
      player.src = url;
    }
    return player;
  });
  if (p.campaign) renderCampaign(p,gallery,showArtwork);
  else if (p.slug==='environments') figures.forEach((image,j)=>gallery.append(image,players[j]));
  else if (p.slug==='digital-art') gallery.append(...figures,...players);
  else gallery.append(...players,...figures);
  detail.scrollTop = 0;
  spreadTransition?.cancel();
  if(changing && !reduced.matches){
    spreadTransition=detail.querySelector('.spread').animate(
      [{opacity:.12,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:280,easing:'cubic-bezier(.2,.72,.25,1)'}
    );
  }
  $('#name').focus({preventScroll:true});
  goTo(i,true);
}
function exitProject() {
  if (history.state?.fromPortfolio) history.back();
  else {
    history.replaceState(null,'','#'+returnPage);
    route();
  }
}
$('#close').onclick = exitProject;
detail.oncancel = e => {e.preventDefault();exitProject()};
$('#back-project').onclick = () => advance(-1);
$('#next-project').onclick = $('#continue').onclick = () => advance(1);
const canvas = $('.canvas');
function zoom(reset=false) {
  const big = !reset && !canvas.classList.contains('enlarged');
  canvas.classList.toggle('enlarged', big);
  $('#zoom').textContent = big ? 'Zoom out' : 'Zoom in';
  canvas.scrollTo((canvas.scrollWidth-canvas.clientWidth)/2,0);
}
function showArtwork(index) {
  const p = projects[current];
  artIndex = wrap(index,p.images.length);
  const [path,w] = p.images[artIndex];
  const img = $('#art');
  img.alt = p.campaign?.alts[artIndex] || p.title + ' — image ' + (artIndex+1);
  img.src = path;
  img.style.setProperty('--width',Math.max(w,innerWidth*1.4)+'px');
  $('#image-number').textContent = (artIndex+1)+' / '+p.images.length;
  $('#prev-art').hidden = $('#next-art').hidden = p.images.length===1;
  if (!lightbox.open) lightbox.showModal();
  zoom(true);
}
$('#exit-light').onclick = () => lightbox.close();
$('#zoom').onclick = $('#art').onclick = () => zoom();
$('#prev-art').onclick = () => showArtwork(artIndex-1);
$('#next-art').onclick = () => showArtwork(artIndex+1);
canvas.onclick = e => { if (e.target===canvas) lightbox.close(); };

const contact = $('#contact-panel'), films = $('#showreel'), movie=$('#showreel video');
const menu = $('#menu-toggle');
const programme = projects.find(p=>p.slug==='ad-films').clips;
let cut=0;
function playFilm(i) {
  cut=wrap(i,programme.length);
  movie.src='videos/'+programme[cut][3];
  movie.title='Advertising film '+(cut+1);
  $('#film-no').textContent=digits(cut+1)+' / '+digits(programme.length);
  movie.play().catch(()=>{ /* Native controls remain available when autoplay is disabled. */ });
}
$('#watch').onclick=()=>{films.showModal();playFilm(0)};
$('#prev-film').onclick=()=>playFilm(cut-1);
$('#next-film').onclick=()=>playFilm(cut+1);
movie.onended=()=>{if(cut+1<programme.length) playFilm(cut+1)};
films.onclose=()=>{movie.pause();movie.removeAttribute('src');movie.load()};
for(const dialog of [films,contact]) {
  dialog.querySelector('.dismiss').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog && dialog===contact)dialog.close()};
}
function toggleMenu(open) {
  document.body.classList.toggle('menu-open',open);
  menu.textContent=open?'Close':'Menu';
  menu.setAttribute('aria-expanded',String(open));
}
menu.onclick=()=>toggleMenu(!document.body.classList.contains('menu-open'));
document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>toggleMenu(false)));
for(const button of document.querySelectorAll('.contact-trigger'))button.onclick=()=>{
  toggleMenu(false);
  contact.showModal();
};
let copyTimer;
$('.inquiries').onclick=async()=>{
  const mail=$('#email');
  try {
    await navigator.clipboard.writeText(mail.textContent);
    $('#notice').textContent='Email copied';
  } catch {
    contact.showModal();
    const range=document.createRange();
    range.selectNodeContents(mail);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }
  clearTimeout(copyTimer);
  copyTimer=setTimeout(()=>$('#notice').textContent='',1800);
};
const pages={work:reel,grid:$('#index-view'),about:$('#bio')};
function route(e){
  const hash=location.hash.slice(1);
  toggleMenu(false);
  if(contact.open)contact.close();
  if(films.open)films.close();
  const i=projects.findIndex(p=>hash==='project/'+p.slug);
  if(i!==-1){
    if(e && !detail.open && !history.state)history.replaceState({fromPortfolio:true},'',location.href);
    showProject(i);
    return;
  }
  const returning=detail.open;
  if(returning){
    lightbox.close();
    detail.close();
    $('#gallery').replaceChildren();
  }
  const isCampaignGrid=hash==='web-campaigns';
  page=isCampaignGrid?'grid':Object.hasOwn(pages,hash)?hash:'work';
  if(isCampaignGrid && group!=='Web campaigns'){group='Web campaigns';renderGrid()}
  else if(hash==='grid' && group==='Web campaigns'){group='All';renderGrid()}
  document.body.dataset.page=page;
  document.body.classList.toggle('in-reel',page==='work');
  for(const [key,node] of Object.entries(pages))node.hidden=key!==page;
  const links=[...document.querySelectorAll('nav a')];
  links.forEach((link,j)=>{
    if(link.hash==='#'+page){
      link.setAttribute('aria-current','page');
      document.querySelector('nav').style.setProperty('--line-no',j);
    }else link.removeAttribute('aria-current');
  });
  document.title=page==='work'?homeTitle:({grid:'Playground',about:'About'})[page]+' — Sriram Chintalapudi';
  if(page==='grid' && !$('#grid').children.length)renderGrid();
  if(page==='work')measure();
  window.scrollTo(0,returning && page===returnPage?returnScroll:0);
  if(hash==='contact')contact.showModal();
}
history.scrollRestoration='manual';
window.addEventListener('hashchange',route);
$('#brand').onclick=()=>{toggleMenu(false);group='All';$('#grid').replaceChildren();goTo(0,true);window.scrollTo(0,0)};
$('#work-link').onclick=()=>{if(page==='work')goTo(0)};
window.addEventListener('keydown',e=>{
  if(e.ctrlKey || e.metaKey || e.altKey || e.target===progress || contact.open || films.open || e.target.tagName==='VIDEO')return;
  if(document.body.classList.contains('menu-open')){if(e.key==='Escape')toggleMenu(false);return}
  const dir=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1})[e.key];
  if(lightbox.open||detail.open){
    if(dir && ['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      if(lightbox.open)showArtwork(artIndex+dir);else advance(dir);
    }
    return;
  }
  if(e.key==='Escape' && page!=='work')location.hash='work';
  if(page!=='work')return;
  if(dir){e.preventDefault();moveBy(dir)}
  if(e.key==='Home')goTo(0);
  if(e.key==='End')goTo(total-1);
  if(e.key==='Enter'&&e.target===document.body)openProject(selected);
});
const localTime = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
function updateClock() {$('#clock').textContent=localTime.format(new Date())}
updateClock();
setInterval(updateClock,15000);
measure();
route();

