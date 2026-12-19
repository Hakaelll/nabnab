import { fieldHue, fieldScenes, fieldSweep, type FieldMix } from "./field-motion";
import { COLOR_WAVE_SECONDS, CONTINUOUS_COLOR_CYCLE_SECONDS } from "./graphics-color";

export type FieldDot = { x: number; y: number; phase: number; depth: number; size: number };
export type Wave = { x: number; y: number; born: number; strength: number; ellipse: number };
export const dotRadii = [.85, 1.05, 1.25, 1.55] as const;

// Each GPU point is shaded as a soft disc.
export function createFieldRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec2 origin;
    layout(location=1) in vec3 detail;
    uniform vec2 size;
    uniform float ratio;
    uniform float time;
    uniform float readingWidth;
    uniform int waveCount;
    uniform vec4 waves[3];
    uniform vec3 ellipses;
    uniform float fullColor;
    uniform float sceneHue;
    uniform vec3 morph;
    out float opacity;
    flat out float pixelRadius;
    flat out vec3 ink;
    // Keep the spatial profiles in sync with field-motion.ts.
    float fieldProfile(int scene, float u, float v) {
      switch (scene) {
        case ${fieldScenes.dipole}: {
          float x=u-.11*cos(time*.19), y=v+.17*x+.08*sin(time*.18);
          float side=x*x+y*y-.2304;
          float angle=atan(.96*y,side==0.?.0001:side);
          float arcs=pow(.5+.5*cos(angle*10.-time*.48),5.);
          float spread=exp(-pow(abs(abs(x)-.46),2.)*7.-y*y*1.6);
          float shimmer=.58+.42*cos(x*9.-y*4.+time*.33);
          return (.08+1.21*arcs)*spread*shimmer;
        }
        case ${fieldScenes.caustics}: {
          float x=u+.10*cos(v*5.+time*.31), y=v+.14*sin(u*3.-time*.26);
          float first=cos(13.*x+17.*y+time*.61), second=cos(11.*x-15.*y-time*.44);
          float ridge=abs(first+second)-.28;
          float light=pow(.5+.5*cos(6.*x+4.*y-time*.37),3.);
          return (exp(-ridge*ridge*88.)+.28*exp(-ridge*ridge*12.))*(.22+.78*light);
        }
        case ${fieldScenes.cells}: {
          float x=u*5.+.31*sin(v*5.-time*.24),y=v*5.+.29*sin(u*4.+time*.22);
          float border=max(cos(x*6.28),max(cos((.5*x+.87*y)*6.28),cos((.5*x-.87*y)*6.28)));
          float rim=exp(-pow(abs(border-.68),2.)*42.);
          float light=.12+.88*pow(.5+.5*sin(u*5.2+v*6.6-time*.67),3.);
          return rim*light;
        }
        case ${fieldScenes.wakes}: {
          float x=u+.16*sin(time*.31+v*2.2),bend=.27*sin(x*2.7+time*.18);
          float y=v-bend+x*.26;
          float crest=exp(-pow(abs(x+.52-.22*sin(time*.27)),2.)*3.);
          float tail=exp(-pow(abs(x-.57+.16*cos(time*.34)),2.)*4.);
          return crest*(exp(-pow(abs(y+.40),2.)*220.)+.58*exp(-pow(abs(y+.24),2.)*150.))
            +.88*tail*exp(-pow(abs(y-.47),2.)*185.);
        }
        case ${fieldScenes.spirals}: {
          vec2 pos = vec2(u+.72,(v-.29)*1.2);
          float radius=length(pos), angle=atan(pos.y,pos.x==0.?.0001:pos.x);
          float arm=pow(.5+.5*cos(angle*3.-radius*10.+time*.47),3.);
          float shine=sin(radius*18.-time*.5);
          return arm*exp(-pow(abs(radius-.58),2.)*7.)*(.5+.5*shine*shine);
        }
        case ${fieldScenes.ripples}: {
          float first=length(vec2(u-.83,v+.48)), second=length(vec2(u+.80,v-.49));
          return .85*pow(.5+.5*cos(first*35.-time*.63),6.)*exp(-pow(abs(first-.49),2.)*8.)
            +.71*pow(.5+.5*cos(second*35.-time*.63+2.4),6.)*exp(-pow(abs(second-.49),2.)*8.);
        }
        case ${fieldScenes.clusters}: {
          float x=u*5.3+.24*sin(v*7.+time*.34),y=v*5.8+.29*sin(u*5.-time*.30);
          float near=cos(x*3.14159265)*cos(y*3.14159265);
          float shine=sin(x*1.1+y*.7+time*.55);
          return pow(max(0.,near),3.)*(.52+.48*shine*shine);
        }
        case ${fieldScenes.halos}: {
          float first=length(vec2((u+.59)*.78,(v+.37)*1.24));
          float second=length(vec2((u-.64)*.90,(v-.35)*1.20));
          float pulse=.07*sin(time*.57);
          return exp(-pow(abs(first-.44-pulse),2.)*155.)*(.65+.35*sin(u*11.-v*8.+time*.38))
            +.86*exp(-pow(abs(second-.39+pulse),2.)*195.)*(.64+.36*cos(u*8.+v*9.-time*.43));
        }
        case ${fieldScenes.aurora}: {
          float upper=v+.32+.11*sin(u*4.2+time*.24)+.04*cos(u*9.-time*.38);
          float lower=v-.40+.10*sin(u*3.5-time*.21);
          float drapes=exp(-upper*upper*61.)+.76*exp(-lower*lower*82.);
          float fold=.5+.5*cos(u*30.+v*6.+1.6*sin(u*5.-time*.32));
          float glow=.68+.32*sin(u*4.6-v*2.1+time*.51);
          return drapes*(.43+.89*fold*fold)*glow;
        }
        case ${fieldScenes.rain}: {
          float x=u-v*.42+.04*sin(v*5.-time*.21);
          float lane=pow(.5+.5*cos(x*48.),4.);
          float drop=.5+.5*cos(v*19.-time*1.28+2.3*sin(x*22.));
          float stream=cos(x*8.+time*.28);
          return lane*(.24+1.13*drop*drop*drop)*(.49+.51*stream*stream);
        }
        case ${fieldScenes.ribbons}: {
          float bend=.60*u+.08*sin(u*6.-time*.26), phase=u*6.4-time*.52;
          float wave=.12*sin(phase), a=v-bend-wave, b=v-bend+wave;
          float shimmer=.44+.56*(.5+.5*cos(phase+v*4.));
          return (exp(-a*a*94.)+.71*exp(-b*b*117.))*shimmer;
        }
        case ${fieldScenes.fan}: {
          float x=u+.86,y=v-.53;
          float radius=length(vec2(x,y)),angle=atan(y,max(.03,x));
          float ribs=pow(.5+.5*cos(angle*23.+radius*3.+time*.38),4.);
          float sweep=.46+.54*(.5+.5*sin(time*.65-radius*10.+angle));
          return 1.25*ribs*sweep*exp(-pow(abs(radius-.89),2.)*3.1);
        }
        case ${fieldScenes.rosettes}: {
          vec2 leftPoint=vec2(u+.57,(v+.30)*1.1), rightPoint=vec2(u-.62,(v-.35)*1.16);
          float leftAngle=atan(leftPoint.y,leftPoint.x==0.?.0001:leftPoint.x);
          float rightAngle=atan(rightPoint.y,rightPoint.x==0.?.0001:rightPoint.x);
          float left=length(leftPoint)-.32-.10*cos(5.*leftAngle+time*.29);
          float right=length(rightPoint)-.29-.08*cos(6.*rightAngle-time*.27);
          float etched=exp(-left*left*430.)+.88*exp(-right*right*390.);
          float echo=exp(-pow(abs(left-.085),2.)*290.)+.78*exp(-pow(abs(right-.075),2.)*260.);
          return etched+.4*echo;
        }
        case ${fieldScenes.mosaic}: {
          float x=(u*.89+v*.64)*4.9+.16*sin(v*4.+time*.24);
          float y=(-u*.59+v*.98)*4.9+.14*sin(u*3.7-time*.22);
          vec2 local=abs(fract(vec2(x,y)+.5)-.5);
          float rim=exp(-pow(abs(max(local.x,local.y)-.35),2.)*320.);
          float shimmer=.58+.42*cos(x*1.57+y*2.12-time*.55);
          return rim*shimmer;
        }
        case ${fieldScenes.contours}: {
          float x=u+.09*sin(v*5.+time*.21);
          vec2 upper=vec2(x+.53,v+.35), lower=vec2(x-.58,v-.34);
          float relief=max(exp(-dot(upper*upper,vec2(3.3,7.))),.92*exp(-dot(lower*lower,vec2(3.1,9.))));
          float contour=pow(.5+.5*cos(relief*32.-time*.53),4.);
          return 1.62*relief*(1.-.36*relief)*(.07+contour);
        }
        case ${fieldScenes.constellation}: {
          float x=u+.10*sin(v*4.8-time*.24), y=v+.08*cos(u*4.3+time*.21);
          float a=pow(.5+.5*cos(x*18.+y*27.+time*.49),5.);
          float b=pow(.5+.5*cos(x*18.-y*27.-time*.38),5.);
          float glimmer=.43+.57*(.5+.5*sin(x*8.-y*5.+time*.63));
          return (.43*max(a,b)+.90*a*b)*glimmer;
        }
        case ${fieldScenes.dunes}: {
          float ridge=v+.15*sin(u*3.4-time*.26)+.064*sin(u*7.+v*1.8+time*.17);
          float crest=pow(.5+.5*cos(ridge*31.+u*3.2+v*v*2.1-time*.58),4.);
          float upper=v+.37+.12*cos(u*2.2-time*.12), lower=v-.38+.15*sin(u*2.+time*.13);
          return crest*(exp(-lower*lower*10.)+.82*exp(-upper*upper*14.));
        }
        case ${fieldScenes.orbit}: {
          float x=u+.08*sin(time*.19), y=v*1.7;
          float radius=length(vec2(x,y)), contour=.72+.08*cos(time*.22+x*3.);
          float arcs=.38+.62*(.5+.5*sin(x*5.-y*3.+time*.43));
          return exp(-pow(abs(radius-contour),2.)*13.)
            *(.26+.74*pow(.5+.5*cos(radius*35.-time*.65),5.))*arcs;
        }
        case ${fieldScenes.interference}: {
          float left=length(vec2(u+.61,(v+.34+.09*sin(time*.16))*1.18));
          float right=length(vec2(u-.59,(v-.31+.08*cos(time*.19))*1.2));
          float front=pow(.5+.5*cos(left*24.-time*.81),4.);
          float back=pow(.5+.5*cos(right*24.-time*.67+1.4),4.);
          float reach=front*exp(-left*left*1.25)+back*exp(-right*right*1.25);
          return .69*reach+.31*front*back;
        }
        case ${fieldScenes.weave}: {
          float a=sin(u*7.3-v*4.6+time*.29), b=sin(u*5.2+v*7.4-time*.39);
          return pow(.5+.5*cos((a+b)*5.7),5.)*(.34+.66*(.5+.5*sin(u*2.9+v*5.+time*.26)));
        }
        case ${fieldScenes.prism}: {
          float x=u+.91+.11*sin(time*.19), y=v+.52;
          float radius=length(vec2(x,y)), angle=atan(y,max(.04,x));
          float spread=angle-.46-.12*sin(time*.18);
          float ribs=pow(.5+.5*cos(angle*38.+.73*sin(radius*8.-time*.45)),3.);
          float light=.65+.35*(.5+.5*cos(radius*18.-time*1.05));
          return (.12+.96*ribs)*light*exp(-spread*spread*4.-pow(abs(radius-.93),2.)*1.2);
        }
        case ${fieldScenes.tide}: {
          float a=u+.38+sin(v*5.+time*.34)*.25, b=u-.44+cos(v*4.-time*.29)*.22;
          float bands=exp(-a*a*17.)+exp(-b*b*19.);
          return bands*(.29+.71*pow(.5+.5*cos(v*15.+u*3.-time*.58),3.));
        }
        default: return 0.;
      }
    }
    void main() {
      vec2 uv = (origin - size * vec2(.5, .48)) / 680.;
      float u = uv.x, v = uv.y, drift = time * .16;
      float first = u*.62 + sin(u*2.3+drift*.75)*.16 + cos(time*.04)*.13 - .5;
      float second = -u*.28 + sin(u*2.4-drift*.55)*.16 + .49;
      float third = .14 + sin(u*2.8+drift*.8)*.21 - .39*u;
      float ribbon = max(exp(-pow(abs((v-first)*4.1),2.)),exp(-pow(abs((v-second)*4.7),2.)));
      ribbon = max(ribbon, .44*exp(-pow(abs((v-third)*5.8),2.)));
      float filament = max(exp(-pow(abs(v-first),2.)*370.),exp(-pow(abs(v-second),2.)*470.));
      filament = max(filament, .63*exp(-pow(abs(v-third),2.)*630.));
      float depth = .45+detail.y*.35;
      vec2 p = origin + vec2(sin(v*2.4+drift)*22.+sin(u*4.1-v*3.1+drift*.8)*6.,
        cos(u*2.8-drift*.7)*17.+sin(v*4.8+u*2.1-drift)*5.)*depth;
      float light = 0.;
      float chroma = 0.;
      for (int i=0;i<3;i++) {
        if (i>=waveCount) break;
        vec2 delta = (p-waves[i].xy)/vec2(1.,ellipses[i]);
        float distance = length(delta), age = time-waves[i].z;
        float offset = distance-age*47.;
        chroma = max(chroma,exp(-offset*offset/11000.)*sin(3.14159265*clamp(age/${COLOR_WAVE_SECONDS.toFixed(1)},0.,1.))*waves[i].w);
        float envelope = exp(-offset*offset/1500.)*pow(max(0.,1.-age/13.),1.5);
        float displacement = sin(offset*.065)*envelope*waves[i].w;
        p += delta/max(1.,distance)*displacement*vec2(17.,12.);
        light += envelope*waves[i].w*(.6+cos(offset*.05)*.4);
      }
      float breathe = .81+sin(time*.22+u*4.8-v*2.7)*.19;
      float twinkle = .5+.5*sin(detail.x+time*.63+u*.9);
      float crest = pow(.5+.5*cos(v*7.-u*4.+time*.41),4.);
      vec2 eddies = vec2(length(vec2(u+.92+.12*sin(drift), (v-.48)*1.22)),
        length(vec2(u-.88+.14*cos(drift*.8), (v+.44)*1.16)));
      float etch = pow(.5+.5*cos(eddies.x*25.-time*.74+.83*sin(eddies.y*11.+drift)),12.) * exp(-eddies.x*1.65);
      etch += pow(.5+.5*cos(eddies.y*30.+time*.67+.71*sin(eddies.x*9.-drift)),16.) * exp(-eddies.y*1.55);
      float fold = sin(u*4.4-v*2.6+drift*1.4) + .7*sin(v*5.6+u*2.7-drift);
      float lattice = pow(.5+.5*cos(fold*9.+drift*1.6),14.);
      float sweep = pow(.5+.5*cos(u*4.8+v*2.4-time*.67),5.);
      float glints = filament*lattice*(.35+.65*sweep);
      float quiet = 1.-.83*exp(-pow(abs((p.x-size.x*.56)/(readingWidth*.68)),4.)-pow(abs((p.y-size.y*.50)/(size.y*.31)),4.));
      int from=int(morph.x), to=int(morph.y);
      float phase=clamp(dot(origin/size-.5,vec2(${fieldSweep.join(",")})),-.45,.45);
      float direction=from%2==0 ? 1. : -1.;
      float blend=morph.z+direction*phase*2.*morph.z*(1.-morph.z);
      float current=from==${fieldScenes.current} ? 1.-blend : to==${fieldScenes.current} ? blend : 0.;
      float variation=fieldProfile(from,u,v);
      if (blend>0.) variation=mix(variation,fieldProfile(to,u,v),blend);
      opacity = min(.58,((.032+current*(ribbon*(.42+.12*crest)+filament*.17)+variation*.84)*depth*breathe*(.86+.24*twinkle)
        +light*.19+etch*(.14+.21*current)+glints*.15*current)*quiet);
      float hue = mix(sceneHue+.026*sin(time*.18),time/${CONTINUOUS_COLOR_CYCLE_SECONDS.toFixed(1)},fullColor)
        + dot(p/size,vec2(.025,.02)) + .075*fold;
      float ambient = max((.17+.36*sweep)*max(ribbon*current,etch),(.30+.36*sweep)*variation);
      float saturation = clamp(mix(max(ambient,min(.72,chroma*.87)),max(.19+ambient,min(.85,chroma)),fullColor),0.,.88);
      vec3 spectrum = clamp(abs(fract(hue+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);
      ink = mix(vec3(1.),spectrum,saturation);
      pixelRadius = detail.z*ratio;
      vec2 position = (floor(p*ratio)+.5)/(size*ratio);
      gl_Position = vec4(position.x*2.-1.,1.-position.y*2.,0.,1.);
      gl_PointSize = 2.*pixelRadius+1.;
    }`;
  const fragment = `#version 300 es
    precision mediump float;
    in float opacity;
    flat in float pixelRadius;
    flat in vec3 ink;
    out vec4 color;
    void main() {
      float distance = length(gl_PointCoord-.5)*(2.*pixelRadius+1.);
      float coverage = clamp(pixelRadius+.5-distance,0.,1.);
      if (coverage<=0. || opacity<.025) discard;
      color = vec4(vec3(9.,10.,12.)/255.+ink*(210./255.)*opacity*coverage,1.);
    }`;
  function compile(type: number, source: string) {
    const shader = gl!.createShader(type)!;
    gl!.shaderSource(shader, source); gl!.compileShader(shader);
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
      const reason = gl!.getShaderInfoLog(shader);
      gl!.deleteShader(shader);
      throw new Error(reason || "Dot field shader could not compile.");
    }
    return shader;
  }
  const program = gl.createProgram()!;
  const buffer = gl.createBuffer()!;
  const shaders: WebGLShader[] = [];
  function dispose() {
    shaders.forEach(shader=>gl!.deleteShader(shader));
    gl!.deleteProgram(program); gl!.deleteBuffer(buffer);
  }
  try {
    shaders.push(compile(gl.VERTEX_SHADER, vertex));
    shaders.push(compile(gl.FRAGMENT_SHADER, fragment));
    shaders.forEach(shader=>gl.attachShader(program,shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "Dot field could not link.");
  } catch (error) { dispose(); throw error; }
  const uniform = (name: string) => gl.getUniformLocation(program,name);
  const uniforms = {size:uniform("size"),ratio:uniform("ratio"),time:uniform("time"),readingWidth:uniform("readingWidth"),waveCount:uniform("waveCount"),waves:uniform("waves[0]"),ellipses:uniform("ellipses"),fullColor:uniform("fullColor"),sceneHue:uniform("sceneHue"),morph:uniform("morph")};
  const waveData = new Float32Array(12), ellipseData = new Float32Array(3);
  let count = 0;
  return {
    resize(width: number, height: number, ratio: number, dots: FieldDot[]) {
      gl.useProgram(program);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const data = new Float32Array(dots.length*5);
      dots.forEach((dot,i)=>data.set([dot.x,dot.y,dot.phase,dot.depth,dotRadii[dot.size]],i*5));
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8);
      gl.uniform2f(uniforms.size,width,height); gl.uniform1f(uniforms.ratio,ratio);
      gl.uniform1f(uniforms.readingWidth,Math.min(width-64,width>=1500 ? 740 : width>=900 ? 600 : 480));
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE,gl.ONE);
      count = dots.length;
    },
    draw(time: number, waves: Wave[], fullColor: boolean, morph: FieldMix) {
      if (gl.isContextLost()) return;
      for (let i = 0; i < Math.min(3, waves.length); i++) {
        const wave = waves[i];
        waveData[i*4] = wave.x; waveData[i*4+1] = wave.y;
        waveData[i*4+2] = wave.born; waveData[i*4+3] = wave.strength;
        ellipseData[i] = wave.ellipse;
      }
      gl.uniform1f(uniforms.time,time); gl.uniform1i(uniforms.waveCount,Math.min(3,waves.length));
      gl.uniform1f(uniforms.fullColor,fullColor?1:0);
      gl.uniform1f(uniforms.sceneHue,fieldHue(morph));
      gl.uniform3f(uniforms.morph,...morph);
      gl.uniform4fv(uniforms.waves,waveData); gl.uniform3fv(uniforms.ellipses,ellipseData);
      gl.clearColor(9/255,10/255,12/255,1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS,0,count);
    },
    dispose,
  };
}
