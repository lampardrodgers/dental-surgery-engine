uniform vec4 disease; // lesion, fracture, inflammation, manual edit enabled
uniform vec3 treatment; // access type, resin display, endodontic stage
uniform sampler3D edits;
uniform float picking;
float fissure(vec3 p){
  return p.x-3.65+.58*(p.y-7.5)+p.z*.19+.068*sin(7.*p.y+3.*p.z);
}
float access(vec3 p){
  float w=treatment.x>1.5?1.60:1.42;
  float base=treatment.x>1.5?2.61:4.82;
  vec2 v=vec2(length(p.xz-vec2(0.,.22))-w+.36,base-p.y+.36);
  return length(max(v,vec2(0.)))+min(max(v.x,v.y),0.)-.36;
}
float decay(vec3 p,float t){
  // Widened zone below a narrower occlusal entry.
  vec3 q=p-vec3(0.,7.71,.25);
  float r=.28+.77*t;
  float pit=length(vec3(q.x,q.y*.64,q.z))-r;
  float core=length(vec3(q.x,(q.y+2.04*t)*.73,q.z))-1.08*t;
  return min(pit,core);
}
vec4 operate(vec3 p,vec4 d,vec4 s){
  if(disease.x>.27){
    float bite=decay(p,disease.x*.69)+.19;
    d.xyz=max(d.xyz,vec3(-bite));
  }
  if(disease.y>1.5) d.xyz=max(d.xyz,vec3(.76*fissure(p)));
  if(treatment.x>.5 && treatment.y<.5)d.xyz=max(d.xyz,vec3(-access(p)));
  if(treatment.z>.5){
    if(treatment.z<1.5)d.w=100.;
    else if(treatment.z<2.5)d.w=max(d.w,p.y-.86);
  }
  if(disease.w>.5){
    vec3 coord=vec3(.5-p.z/15.6,.5+p.x/18.,.5-p.y/23.2);
    float brush=(texture(edits,coord).r*255.-128.)/128.;
    d.xyz=max(d.xyz,vec3(-brush));
  }
  return d;
}
vec3 illustrate(vec3 color,vec3 p,int id,float key){
  if(id==3){
    if(treatment.z>2.5 && p.y>.86)return vec3(.92,.97,1.)*(.83+.17*key);
    if(treatment.z>1.5)return mix(vec3(.78,.25,.07),vec3(1.,.59,.19),key);
    if(disease.z>0.){
      float heat=smoothstep(-.8,.8,p.y-5.7+13.*disease.z);
      color=mix(color,vec3(.67+.22*key,.035,.17),heat*.95);
    }
  }
  if(id>2)return color;
  if(disease.x>.0){
    float edge=decay(p,disease.x)+.16*(noise(6.4*p)-.5);
    float f=1.-smoothstep(-.08,.11,edge);
    vec3 tint=disease.x<.27?vec3(1.,1.,.93):mix(vec3(.23,.093,.06),vec3(.67,.35,.13),smoothstep(-.42,.1,edge));
    color=mix(color,tint*(.76+.24*key)+.084*noise(p*27.),f);
  }
  if(disease.y>.5 && p.y>3.5){
    float crack=abs(fissure(p));
    color=mix(color,vec3(.25,.20,.29),1.-smoothstep(.026,.098,crack));
  }
  if(treatment.y>.5){
    vec3 fill=treatment.y<1.5?vec3(.27,.82,1.):vec3(.92,.97,1.);
    color=mix(color,fill*(.83+.17*key),1.-smoothstep(-.033,.02,access(p)));
  }
  return color;
}
