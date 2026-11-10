const epsilon=1e-8;

export function strokeParts(points,breaks) {
  if(breaks!==undefined){
    const limits=[0,...breaks,points.length];
    return limits.slice(1).map((end,index)=>points.slice(limits[index],end));
  }
  // Sample the same quadratics that the intact stroke renders.
  const line=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const [x,y]=line.at(-1),[cx,cy]=points[i],[nx,ny]=points[i+1];
    const endX=(cx+nx)/2,endY=(cy+ny)/2;
    const deviation=Math.hypot(x-2*cx+endX,y-2*cy+endY)/4;
    const samples=Math.min(4,Math.max(1,Math.ceil(Math.sqrt(deviation/.25))));
    for(let j=1;j<samples;j++){
      const t=j/samples;
      const firstX=x+(cx-x)*t,secondX=cx+(endX-cx)*t;
      const firstY=y+(cy-y)*t,secondY=cy+(endY-cy)*t;
      line.push([firstX+(secondX-firstX)*t,firstY+(secondY-firstY)*t]);
    }
    line.push([endX,endY]);
  }
  line.push(points.at(-1));
  return [line];
}

export function joinStrokeParts(parts) {
  const points=[],breaks=[];
  for(const part of parts){
    if(points.length)breaks.push(points.length);
    points.push(...part);
  }
  return {points,breaks};
}

const interval=(lo,hi)=>lo<=hi&&hi>=0&&lo<=1?[Math.max(0,lo),Math.min(1,hi)]:null;

function circleInterval(x,y,dx,dy,cx,cy,radius) {
  const ox=x-cx,oy=y-cy;
  const a=dx*dx+dy*dy,c=ox*ox+oy*oy-radius*radius;
  if(a<epsilon)return c<=0?[0,1]:null;
  const b=ox*dx+oy*dy,discriminant=b*b-a*c;
  if(discriminant<0)return null;
  const root=Math.sqrt(discriminant);
  return interval((-b-root)/a,(-b+root)/a);
}

function axisInterval(origin,delta,min,max) {
  if(Math.abs(delta)<epsilon)return origin>=min&&origin<=max?[0,1]:null;
  const a=(min-origin)/delta,b=(max-origin)/delta;
  return interval(Math.min(a,b),Math.max(a,b));
}

// The swept eraser is a rectangle with a circular cap at each end.
function capsuleCut([x,y],[endX,endY],from,to,radius,length) {
  const [ax,ay]=from,[bx,by]=to,dx=endX-x,dy=endY-y;
  const start=circleInterval(x,y,dx,dy,ax,ay,radius);
  if(length<epsilon)return start;
  const end=circleInterval(x,y,dx,dy,bx,by,radius);
  const tx=(bx-ax)/length,ty=(by-ay)/length;
  const ox=x-ax,oy=y-ay;
  const along=axisInterval(ox*tx+oy*ty,dx*tx+dy*ty,0,length);
  const across=axisInterval(-ox*ty+oy*tx,-dx*ty+dy*tx,-radius,radius);
  const middle=along&&across&&interval(Math.max(along[0],across[0]),Math.min(along[1],across[1]));
  const pieces=[start,end,middle].filter(Boolean);
  return pieces.length?[Math.min(...pieces.map(range=>range[0])),Math.max(...pieces.map(range=>range[1]))]:null;
}

export function eraseStrokeParts(parts,from,to,radius) {
  const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
  const left=Math.min(from[0],to[0])-radius,right=Math.max(from[0],to[0])+radius;
  const top=Math.min(from[1],to[1])-radius,bottom=Math.max(from[1],to[1])+radius;
  const result=[];
  let changed=false;
  for(const part of parts){
    let kept=[part[0]];
    const flush=()=>{
      if(kept.length>1)result.push(kept);
      kept=[];
    };
    const append=point=>{
      const previous=kept.at(-1);
      if(!previous||Math.hypot(point[0]-previous[0],point[1]-previous[1])>epsilon)kept.push(point);
    };
    for(let i=1;i<part.length;i++){
      const a=part[i-1],b=part[i];
      if(Math.max(a[0],b[0])<left||Math.min(a[0],b[0])>right||
         Math.max(a[1],b[1])<top||Math.min(a[1],b[1])>bottom){append(b);continue;}
      const cut=capsuleCut(a,b,from,to,radius,length);
      if(!cut||cut[1]-cut[0]<epsilon){append(b);continue;}
      changed=true;
      const point=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      if(cut[0]>epsilon){append(a);append(point(cut[0]));}
      flush();
      if(cut[1]<1-epsilon){append(point(cut[1]));append(b);}
    }
    flush();
  }
  return changed?result:null;
}
