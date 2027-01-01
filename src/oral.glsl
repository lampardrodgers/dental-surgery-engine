// Independent site, tooth, fixture and abutment fields. All share the same
// camera, depth buffer, exact material IDs and cut plane as the tooth viewer.
uniform vec4 bed;     // footprint, fixture radius, implant case
uniform vec4 socket;  // opening, preparation, cap, healing (or release, loosening, clot, healing)
uniform vec4 parts;   // component lifts (or rigid tooth transform)
const float farField=90.;

float roundCorner(float x,float y,float r) {
  vec2 d=vec2(x,y)+r;
  return min(max(d.x,d.y),0.)+length(max(d,vec2(0.)))-r;
}
vec3 removedLocal(vec3 p){
  vec2 v=p.xy-parts.xy;
  return vec3(parts.w*v.x+parts.z*v.y,parts.w*v.y-parts.z*v.x,p.z);
}
float gingivaY(vec3 p){
  vec2 a=p.xz/bed.xy;
  return 2.08+.45*a.x*a.x-.38*a.y*a.y-.102*cos(.96*p.x)+.053*cos(1.12*p.z);
}
float clearance(){
  return .031+.052*socket.x+.112*socket.y;
}
float recoveryY(){
  // First a protective clot, later a fill that remodels from the base up.
  return mix(-8.75,1.29,socket.z)+1.2*socket.w;
}
float gumPort(){
  return mix(socket.x,.87*bed.z,smoothstep(.68,1.,socket.z));
}
float bore(vec3 p){
  float y=(seatY-p.y)/lengthY;
  float r=bed.z*(.951-.174*smoothstep(.58,1.,y));
  r+=bed.z*(.061-.064*socket.w)*smoothstep(.12,.94,socket.z);
  return roundCorner(length(p.xz)-r,seatY-p.y-lengthY*socket.y,.39*bed.z);
}
float ridge(vec3 p){
  vec2 e=p.xz/bed.xy*(1.+.059*smoothstep(0.,10.,-p.y));
  vec2 e2=e*e;
  float rim=(sqrt(length(e2))-1.)*min(bed.x,bed.y);
  float base=roundCorner(rim,max(-9.32-p.y,p.y-gingivaY(p)),1.35);
  if(base>.56) return base;
  if(bed.w<.5){
    // Cavity is cut from the *fixed* original FDI volume. Neither a tilted
    // tooth nor an empty socket is allowed to carry the bone with it.
    float wall=scan(p).x-clearance();
    float covered=p.y-recoveryY()+.056*cos(2.4*p.x)*cos(1.7*p.z);
    return max(base,min(-wall,covered));
  }
  if(socket.x<=0.)return base;
  float r=length(p.xz);
  float port=max(r-gumPort(),seatY-p.y);
  float hole=socket.y>0.?min(port,bore(p)):port;
  return roundCorner(base,-hole,min(.16,.34*socket.x));
}

// The thread is a helix, not a stack of discs. Its pitch and the driver's
// rotation share one phase; its rounded crest stays inside the prepared site.
float fixture(vec3 p) {
  float d=seatY-p.y;
  float r=length(p.xz);
  float limit=max(r-bed.z,max(-d,d-lengthY));
  if(limit>.24)return limit;
  float tapered=bed.z*(.954-.173*smoothstep(.58,1.,d/lengthY));
  float phase=6.2831853*(d-parts.x)/threadPitch+atan(p.z,p.x+1e-7);
  float thread=.5+.5*cos(phase);
  float neck=smoothstep(.36,.76,d);
  float barrel=mix(.986*bed.z,tapered-.237*(1.-thread),neck);
  float edge=roundCorner(r-barrel,max(-d,d-lengthY),.16+.27*smoothstep(5.91,7.,d));
  // Small internal connection at the top of the platform.
  return max(max(.6*edge,limit-.04),min(.36*bed.z-r,p.y+.22));
}
float abutment(vec3 p, bool healing) {
  float r=length(p.xz);
  float top=healing?capY:postY;
  float shoulder=mix(.74,.895,smoothstep(seatY,2.08,p.y));
  float neck=healing?shoulder:mix(shoulder,.59,smoothstep(2.18,2.41,p.y))-.051*max(0.,p.y-2.41);
  float d=roundCorner(r-bed.z*neck,max(seatY-p.y,p.y-top),healing?.27:.11);
  float slot=max(abs(p.x),abs(p.z)*.866+.5*abs(p.x));
  return max(d,min(.21*bed.z-slot,p.y-top+.32));
}
float porcelain(vec3 p){
  float margin=2.12+.08*cos(p.x*.9);
  if(p.y<margin-.24)return margin-p.y;
  // Preserve cusp / incisal shape, replacing the roots and pulp with a
  // recess for the abutment. The recess moves with the crown throughout.
  float shell=roundCorner(scan(p).x,margin-p.y,.23);
  return max(shell,.024-abutment(p,false));
}
// The anatomy preset opens the supporting tissues around the hardware.
// Explicit section mode always slices every part, including the metal.
bool sectioned(int id) {
  if(split>.001)return id==2;
  return unroof<.5 || bed.w<.5 || (id!=1 && id!=3);
}
// Order matches the four split-view offsets used by the guide: 0 crown
// (or extracted tooth), 1 abutment, 2 supporting tissue, 3 titanium fixture.
float region(vec3 p,int id) {
  vec3 q=p-offset(id);
  if(id==2)return ridge(q);
  if(bed.w<.5)return id==0 && parts.y<40.?scan(removedLocal(q)).x:farField;
  if(id==3)return fixture(q-vec3(0.,parts.x,0.));
  if(id==1)return abutment(q-vec3(0.,min(parts.y,parts.z),0.),parts.y<parts.z);
  return parts.w<30.?porcelain(q-vec3(0.,parts.w,0.)):farField;
}
vec3 surfaceNormal(vec3 p,int id) {
  float h=clamp(pxSize*.68,.026,.068);
  vec3 x=vec3(h,0.,0.);
  vec3 n=vec3(region(p+x,id)-region(p-x,id),
    region(p+x.yxz,id)-region(p-x.yxz,id),
    region(p+x.zyx,id)-region(p-x.zyx,id));
  return length(n)>.00001?normalize(n):eye;
}

vec3 ceramicColor(vec3 p,float surfaceD){
  vec3 axis=vec3(.49,0.,0.);
  float relief=surfaceD-.25*(scan(p+axis).x+scan(p-axis).x+scan(p+axis.zxy).x+scan(p-axis.zxy).x);
  return mix(vec3(.984,.989,1.),vec3(.67,.77,.89),.48*smoothstep(.016,.155,relief));
}
vec3 baseColor(vec3 p,int id,bool section,out int material){
  vec3 q=p-offset(id);
  if(id==0){
    if(bed.w>.5) {
      q.y-=parts.w;
      material=PICK_CERAMIC;
      if(section){
        float inner=abutment(q,false);
        // A porcelain blue rim keeps the white crown readable on light glass.
        float rim=1.-smoothstep(.0,.16,-scan(q).x);
        vec3 face=mix(vec3(.879,.946,1.),vec3(.51,.71,.86),rim);
        return mix(vec3(.42,.81,.94),face,smoothstep(.02,.15,inner));
      }
      return ceramicColor(q,scan(q).x);
    }
    q=removedLocal(q);
    vec4 s=scan(q);
    if(section && s.z<0.){material=3;return vec3(.985,.354,.47);}
    if(s.y<0.){
      material=0;
      return section?vec3(.964,.985,1.):ceramicColor(q,s.x);
    }
    if(s.x+s.w>0. && s.w>.012){material=2;return vec3(.977,.756,.506);}
    material=1;
    return section?vec3(1.,.738,.294):vec3(.996,.919,.816);
  }
  if(id==1){
    bool temporary=parts.y<parts.z;
    q.y-=min(parts.y,parts.z);
    material=temporary?PICK_CAP:PICK_ABUTMENT;
    float slot=1.-smoothstep(.2,.32,length(q.xz)/bed.z);
    vec3 c=temporary?vec3(.37,.78,.84):vec3(.994,.743,.345);
    return c*(1.-.45*slot*smoothstep((temporary?capY:postY)-.36,(temporary?capY:postY)-.3,q.y));
  }
  if(id==3){
    material=PICK_FIXTURE;
    float inset=1.-smoothstep(.32,.51,length(q.xz)/bed.z);
    float ring=1.-smoothstep(.025,.065,abs(q.y-parts.x-.126));
    return mix(vec3(.67,.783,.895),vec3(.13,.409,.65),ring)
      *(1.-.51*inset*smoothstep(-.25,-.14,q.y-parts.x));
  }
  float r=length(q.xz);
  float wall=bed.w<.5?scan(q).x-clearance():bore(q);
  bool gum=q.y>seatY+.073+.048*smoothstep(.2,2.6,r)*sin(1.25*q.x);
  float inside=1.-smoothstep(0.,.092,wall);
  float rim=length(q.xz/bed.xy);
  if(bed.w<.5 && socket.z>0. && inside>.5 && q.y>recoveryY()-10.6*(1.-socket.w)){
    material=PICK_CLOT;
    return mix(vec3(.765,.254,.383),vec3(.998,.652,.707),.12*noise(q*4.)+.76*socket.w);
  }
  if(gum){
    material=PICK_GUM;
    vec3 c=mix(vec3(.92,.323,.46),vec3(1.,.641,.684),smoothstep(.1,2.4,q.y));
    float collar=bed.w>.5?abs(r-gumPort()):abs(wall);
    float edge=bed.w<.5?1.-socket.w:step(.001,socket.x);
    c=mix(c,vec3(1.,.697,.751),edge*.43*exp(-3.4*collar));
    return c*(1.-edge*.15*exp(-4.3*collar));
  }
  material=PICK_BONE;
  vec3 c=vec3(1.,.89,.713);
  if(section){
    // Rounded trabecular flecks under an uninterrupted cortical rim.
    float cortex=max(smoothstep(.81,.94,rim),max(smoothstep(-.17,.41,q.y),1.-smoothstep(-9.,-8.,q.y)));
    float f=noise(3.67*q)+.26*noise(7.31*q);
    c=mix(vec3(1.,.881,.65),vec3(.849,.562,.331),.55*smoothstep(.71,.986,f));
    c=mix(c,vec3(1.,.925,.781),cortex);
  }
  if(bed.w<.5){
    if(socket.w<.68 && abs(wall)<.056 && parts.y>.46) material=PICK_SOCKET;
    float socketShadow=(1.-smoothstep(-.06,.33,wall))*(1.-socket.w);
    c=mix(c,vec3(.779,.421,.303),socketShadow*(section?.59:.41));
  }else if(socket.y>0.){
    float nearHole=1.-smoothstep(.012,.31,wall);
    if(abs(wall)<.055 && parts.x>.07)material=PICK_BED;
    // The timeline compresses the healing interval. The surrounding bone
    // regains its warm tone progressively, with a narrow rim at the interface.
    float band=1.-smoothstep(.06,.64,wall);
    float bond=smoothstep(.06,.91,socket.w+.16*(noise(q*3.2)-.5));
    c=mix(c,vec3(.713,.386,.265),(.48*nearHole+.21*band)*(1.-bond));
    c=mix(c,vec3(1.,.785,.438),bond*band*.72);
  }
  return c;
}
vec3 lightAt(vec3 p,int id,bool section,out int material){
  vec3 n=section?(split>.001?vec3(0.,0.,1.):plane.xyz):surfaceNormal(p,id);
  vec3 albedo=baseColor(p,id,section,material);
  float facing=max(0.,dot(n,eye));
  vec3 key=normalize(eye*1.17+up*.84-right*.82);
  float diffuse=max(dot(n,key),0.);
  vec3 reflected=reflect(-eye,n);
  float spec=pow(max(dot(key,reflected),0.),24.);
  float edge=pow(1.-facing,2.6);
  float sheen=pow(max(0.,dot(reflected,normalize(eye-right+.3*up))),8.);
  vec3 color;
  if(id==1 || id==3){
    float strip=pow(max(0.,1.-abs(dot(reflected,right)-.43)),9.);
    color=albedo*(.6+.44*diffuse+.14*max(0.,dot(n,up)));
    if(!section)color+=.33*spec+.28*strip+.17*sheen+.13*edge;
    else color=albedo*(.85+.11*facing+.043*sin(8.*p.x+3.*p.y));
  }else{
    vec3 shade=mix(vec3(.68,.71,.813),vec3(1.031,1.016,1.),.79*diffuse+.21*facing);
    if(id==2 && material==PICK_GUM)shade+=vec3(.07,.013,.018);
    if(section) shade=vec3(.95+.047*facing);
    color=albedo*shade;
    if(!section){
      float gloss=id==0?.24:material==PICK_GUM?.19:.093;
      color+=gloss*(spec+.46*sheen);
      color=mix(color,vec3(.433,.59,.733),edge*.56);
      if(id==0 && split<.001)color*=.88+.12*smoothstep(1.82,3.98,p.y);
      if(id==2 && p.y<seatY)color*=.78+.22*smoothstep(-8.7,.22,p.y);
    }
  }
  // A cool, narrow contour keeps the rounded silhouette legible on glass.
  return min(vec3(1.),mix(color,vec3(.22,.33,.51),.47*smoothstep(.8,1.,edge)));
}

// Clip each ray to the actual part. During an extraction there can be a
// large empty gap between root and ridge, never spend samples in this gap.
float castPart(vec3 ro,vec3 rd,vec3 inv,int id,float endAt) {
  vec3 origin=offset(id);
  vec3 extent;
  if(id==0) {
    if(bed.w>.5){
      origin.y+=6.3+parts.w;
      extent=vec3(7.59,4.68,6.63);
    }else{
      origin.xy+=parts.xy;
      origin.y+=1.3;
      extent=vec3(8.93,10.44,6.63);
    }
  }else if(id==2){
    origin.y-=3.39;
    extent=vec3(bed.x+.05,6.34,bed.y+.05);
  }else if(id==3){
    origin.y+=parts.x+seatY-lengthY*.5;
    extent=vec3(bed.z+.08,lengthY*.5+.09,bed.z+.08);
  }else{
    origin.y+=min(parts.y,parts.z)+2.68;
    extent=vec3(bed.z+.06,2.47,bed.z+.06);
  }
  vec2 hit=interval(ro-origin,inv,extent);
  float t=hit.x,end=min(hit.y,endAt);
  if(t>end)return farField;
  // A planar section is a half space. Start on its face whenever possible.
  if(sectioned(id)){
    vec4 cut=split>.001?vec4(0.,0.,1.,0.):plane;
    float a=dot(rd,cut.xyz), b=dot(ro,cut.xyz)-cut.w;
    if(abs(a)<1.e-6){ if(b>.002)return farField; }
    else if(a<0.)t=max(t,-b/a);
    else end=min(end,-b/a);
  }
  // A nearly tangent ray may skim a long gingival edge or pass along
  // a root socket before reaching solid tissue on the far side.
  float minStep=id==2?.05:.018;
  for(int i=0;i<196;i++){
    if(t>end+.0001)break;
    float d=region(ro+rd*t,id);
    if(d<.003)return t;
    t+=max(minStep,.8*d);
  }
  return farField;
}
bool onCut(vec3 p,int id) {
  if(!sectioned(id))return false;
  float cut=split>.001?p.z:dot(plane.xyz,p)-plane.w;
  return abs(cut)<.006 && region(p,id)<-.001;
}
void main(){
  vec3 ro=center+right*((uv.x-.5)*span.x)+up*((uv.y-.5)*span.y)+eye*40.;
  vec3 rd=-eye;
  vec3 inv=(2.*step(vec3(0.),rd)-1.)/max(abs(rd),vec3(1e-7));
  bool ghost=alpha.x<.6 && split<.001;
  bool implant=bed.w>.5;
  float ridgeT=castPart(ro,rd,inv,2,farField);
  float t=ghost?farField:ridgeT;
  int id=2;
  if(implant){
    if(parts.x<38.){
      float d=castPart(ro,rd,inv,3,t);
      if(d<t){t=d;id=3;}
    }
    if(min(parts.y,parts.z)<38.){
      float d=castPart(ro,rd,inv,1,t);
      if(d<t){t=d;id=1;}
    }
  }
  float body=farField;
  if((implant?parts.w:parts.y)<32.) {
    body=castPart(ro,rd,inv,0,ghost?farField:t);
    if(body<t){t=body;id=0;}
  }
  if(t==farField)t=ridgeT;
  frag=vec4(0.);
  surface=vec4(0.);
  gl_FragDepth=1.;
  if(t==farField)return;
  vec3 p=ro+t*rd;
  int material;
  vec3 color=lightAt(p,id,onCut(p,id),material);
  float opacity=1.;
  if(ghost){
    if(id==2){
      float rim=1.-abs(dot(surfaceNormal(p,2),eye));
      color=mix(color,vec3(.47,.746,.976),.56);
      opacity=.31+.38*rim*rim;
    }else if(id==0 && implant && min(parts.y,parts.z)<38.) {
      // Show the abutment through the ceramic, still selectable at depth.
      float inner=castPart(ro,rd,inv,1,farField);
      if(inner<farField){
        vec3 q=ro+inner*rd;
        color=mix(lightAt(q,1,false,material),color,.19);
        p=q;t=inner;
      }else opacity=.36;
    }else if(id==0 && !implant) {
      // A thin enamel silhouette surrounds the interior in the X-ray view.
      vec3 q=p;
      for(int i=0;i<50;i++){
        vec4 s=scan(removedLocal(q));
        if(s.z<.01){
          color=mix(vec3(.971,.35,.479),color,.19);
          material=3;p=q;break;
        }
        if(s.x>.025)break;
        q+=rd*max(.024,.77*s.z);
      }
      if(material!=3)opacity=.48;
    }
    if(ridgeT<t)color=mix(color,vec3(.49,.732,.984),.16);
  }
  surface=vec4(p/24.+.5,float(material+1)/255.);
  frag=vec4(color*opacity,opacity);
  gl_FragDepth=clamp(t/80.,0.,1.);
}
