/* Golden loading intro: reusable loading-animation component.
 *
 *   0.0s  dark studio with a rough slate-rock floor, "LOADING EXPERIENCE ..."
 *   0.5s  a molten gold ball (dark glossy metal with glowing seams) falls on
 *         streaks of light; its glow lights up the rock as it comes down
 *   1.2s  each landing: flash, sparks and rings of light across the rock;
 *         it bounces lower each time
 *   1.7s  after the last bounce it heats up and bursts into swirling golden
 *         dust and sparkles
 *   1.9s  the page's own golden wave (same strands, colour and opacity as the
 *         mouse-hover effect) flows out of the burst across the whole
 *         screen, moving like flowing ribbons with soft depth
 *   2.6s  the page is revealed from the ball outward and the wave fades
 *
 * The scene is rendered in WebGL with camera-like tone mapping; the wave,
 * dust and sparks are Canvas 2D on top. The page
 * is never redrawn: the overlay only covers what is still hidden, so
 * everything underneath keeps working. No libraries.
 * No WebGL: a simpler Canvas 2D version plays. No canvas: the site shows
 * straight away. Reduced motion: a short fade instead.
 *
 * Customise: edit CONFIG below, or set window.INTRO_CONFIG = {...} in a
 * <script> before this file. ?introAt=1.6 in the address freezes a moment.
 */
(function () {
  'use strict';

  var CONFIG = {
    totalDuration: 2.7,    // whole sequence in seconds; every phase scales to fit
    calmTime: 0.3,         // dark surface before the drop
    dropTime: 0.55,        // ball drop speed: seconds to fall to the floor
    bounceCount: 1,        // bounces after the first impact
    restitution: 0.38,     // share of speed kept on each bounce (0–1)
    impactIntensity: 1,    // flash, rings and sparks strength
    particleDensity: 1,    // sparks and golden dust after the burst
    crackTime: 0.18,       // ball heating up before it bursts
    waveFormTime: 0.9,     // golden wave spreading out of the burst
    revealTime: 0.6,       // page revealed from the ball outward
    waveSpeed: 1,          // flow speed of the golden wave
    exposure: 1,           // overall brightness of the lit scene
    glow: 1,               // light glow / bloom strength (0 = off)
    loadingText: 'LOADING EXPERIENCE ...',
    introName: '',          // optional text formed by the wave after the burst, e.g. 'SHASHANKA' ('' = off)
    oncePerSession: false, // true: play only on the first page view per tab
    maxAssetWait: 6        // never hold the page longer than this (seconds)
  };
  if (window.INTRO_CONFIG) for (var key in window.INTRO_CONFIG) CONFIG[key] = window.INTRO_CONFIG[key];

  var root = document.documentElement;
  function dropCover() { root.classList.remove('intro-on'); }
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var forced = /[?&]introAt=/.test(location.search);
  try {
    if (CONFIG.oncePerSession && !forced && sessionStorage.getItem('introSeen')) { dropCover(); return; }
    sessionStorage.setItem('introSeen', '1');
  } catch (e) {}

  // ---------- overlay ----------
  var overlay = document.createElement('div');
  overlay.className = 'intro-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  var frost = document.createElement('div');
  frost.className = 'intro-frost';
  var canvas = document.createElement('canvas');            // 2D layer: dust, sparks
  var ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) { dropCover(); return; }
  var label = document.createElement('div');
  label.className = 'intro-label';
  label.innerHTML = '<span>' + CONFIG.loadingText + '</span><i></i>';
  var bar = label.querySelector('i');
  var skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'intro-skip';
  skipBtn.textContent = 'Skip intro';
  overlay.appendChild(frost);

  // ---------- helpers ----------
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function easeOut(x) { x = clamp01(x); return 1 - Math.pow(1 - x, 3); }
  function easeInOut(x) { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  // ---------- WebGL: rock floor, molten ball, lights, glow ----------
  var scene = (function () {
    var c = document.createElement('canvas');
    var gl = null;
    try { gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }) || c.getContext('experimental-webgl'); } catch (e) {}
    if (!gl) return null;

    var vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    var fs = [
      'precision highp float;',
      'uniform vec2 uRes;uniform float uHy,uF,uCamH,uTime,uDpr,uExp,uGlow;',
      'uniform vec4 uBall;uniform vec4 uBallFx;uniform float uLightI;uniform vec4 uFlash;uniform float uDark;',
      'uniform vec3 uRings[8];uniform vec4 uBeam;uniform vec4 uGlowA;uniform vec4 uGlowB;uniform vec4 uReveal;',
      'uniform sampler2D uNoise;',
      'float tx(vec2 p){return texture2D(uNoise,p).r;}',
      'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*tx(p);p=p*2.03+vec2(.37,.11);a*=.5;}return s/.97;}',
      'float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
      'float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
      ' return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),',
      '  mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}',
      'vec3 sky(vec3 d,float refl){',
      ' float h=d.y;',
      ' vec3 c=mix(vec3(.0025,.008,.0065),vec3(.0006,.0015,.0012),smoothstep(0.,.45,h));',
      ' c+=vec3(.006,.03,.022)*exp(-(d.x*d.x*4.+(h-.1)*(h-.1)*12.));',
      ' c+=vec3(.025,.08,.062)*exp(-abs(h)*70.)*exp(-d.x*d.x*3.);',
      ' c+=vec3(.5,3.2,1.9)*exp(-abs(h)*900.-d.x*d.x*70.);',
      ' if(refl>.5){',                                                     // studio lights, only seen in reflections
      '  c+=vec3(.10,.09,.08)*smoothstep(.05,.9,h);',
      '  c+=vec3(2.4,2.3,2.1)*smoothstep(.34,.2,abs(d.x+.18))*smoothstep(.5,.72,h)*smoothstep(-.3,.2,d.z);',
      '  c+=vec3(1.2,1.,.75)*smoothstep(.3,.16,abs(h-.12))*smoothstep(.62,.86,d.x);',
      '  c+=vec3(.25,.4,.36)*smoothstep(.35,.18,abs(h-.08))*smoothstep(-.6,-.86,d.x);',
      ' }',
      ' return c;}',
      'float hitS(vec3 ro,vec3 rd,vec3 c,float r){vec3 oc=ro-c;float b=dot(oc,rd);float h=b*b-dot(oc,oc)+r*r;if(h<0.)return -1.;return -b-sqrt(h);}',
      'vec3 pl(vec3 p,vec3 n,vec3 v,vec3 lp,vec3 col,vec3 alb,float shin,vec3 spec){',
      ' vec3 L=lp-p;float d2=dot(L,L);L*=inversesqrt(d2);float nl=dot(n,L);if(nl<=0.)return vec3(0.);',
      ' vec3 h=normalize(L+v);return col/(d2+.04)*(alb*nl+spec*pow(max(dot(n,h),0.),shin)*nl);}',
      'vec3 lights(vec3 p,vec3 n,vec3 v,vec3 alb,float shin,vec3 spec){',
      ' vec3 s=vec3(0.);',
      ' if(uLightI>0.)s+=pl(p,n,v,uBall.xyz,vec3(1.,.62,.26)*uLightI,alb,shin,spec);',
      ' if(uFlash.w>0.)s+=pl(p,n,v,uFlash.xyz,vec3(1.,.72,.4)*uFlash.w,alb,shin,spec);',
      ' return s;}',
      // ---- rough slate rock ----
      'float hgt(vec2 uv,float lod,out float n){',
      ' n=fbm(uv);float tt=n*6.;',
      ' float terr=(floor(tt)+smoothstep(0.,.3,fract(tt)))/6.;',                // layered flakes with sharp edges
      ' float h=mix(n,terr*.75+n*.25,lod);',
      ' return h+(tx(uv*7.)+tx(uv*17.+.3)*.5)*.05*lod;}',                     // fine grain
      'vec3 rock(vec3 p,vec3 rd,float td){',
      ' vec2 uv=p.xz*vec2(.032,.05);',
      ' float lod=clamp(1.4-td*.06,0.,1.);',
      ' float n,n2,n3x;float h=hgt(uv,lod,n);',
      ' float e=.003;float hx=hgt(uv+vec2(e,0.),lod,n2),hz=hgt(uv+vec2(0.,e),lod,n3x);',
      ' vec3 nr=normalize(vec3(-(hx-h)/e*.12,1.,-(hz-h)/e*.12));',
      ' vec3 v=-rd;',
      ' vec3 alb=vec3(.04,.05,.046)*(.55+.9*n);',
      ' vec2 db=p.xz-uBall.xz;float hb=max(uBall.y-uBall.w,0.);',
      ' float ao=1.-.85*uBallFx.x*exp(-dot(db,db)/pow(uBall.w*(1.1+hb*1.6),2.))/(1.+hb*2.5);',
      ' vec3 col=alb*vec3(.12,.17,.15)*ao;',                                    // dim green ambient from the room
      ' vec3 Lk=normalize(vec3(-.3,.5,.85));float kd=max(dot(nr,Lk),0.);',       // soft raking light shows the relief
      ' col+=alb*vec3(1.1,1.2,1.15)*kd*kd*ao+vec3(.05)*pow(max(dot(nr,normalize(Lk+v)),0.),20.)*lod;',
      ' col+=lights(p,nr,v,alb*3.,24.,vec3(.22))*ao;',
      ' float dc=length(db);vec3 em=vec3(0.);',
      ' for(int i=0;i<8;i++){vec3 rg=uRings[i];if(rg.z!=0.){float x=(dc-rg.x)/rg.y;em+=(rg.z>0.?vec3(1.,.64,.26):vec3(0.,.85,.45))*abs(rg.z)*exp(-x*x);}}',
      ' col+=em*(.25+1.3*h);',
      ' float fr=.03+.5*pow(1.-max(dot(nr,v),0.),5.);',
      ' col+=sky(reflect(rd,nr),0.)*fr*.35*ao;',
      ' float fog=1.-exp(-td*.02);',
      ' return mix(col,vec3(.003,.012,.01),fog*.7);}',
      // ---- molten ball: displaced sphere, dark glossy metal with glowing seams ----
      'mat3 bRot(){float a=uBallFx.z,c=cos(a),s=sin(a);float ct=.92,st=.39;',
      ' return mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,ct,st,0.,-st,ct);}',
      'float bNoise(vec3 q){vec3 s=q*1.6+vec3(0.,uTime*.12,0.);',
      ' vec3 w=vec3(n3(s+3.1),n3(s+7.7),n3(s+1.3));',
      ' return n3(s*1.35+w*1.9+vec3(uTime*(.18+uBallFx.w),0.,0.));}',
      'float bSdf(vec3 q,out float nv){nv=bNoise(q);return length(q)-1.+(nv-.5)*(.3+.1*uBallFx.w);}',
      'vec3 ballShade(vec3 nW,vec3 rd,float nv,float ndvRaw){',
      ' vec3 v=-rd;float ndv=max(ndvRaw,0.);vec3 r=reflect(rd,nW);',
      ' vec3 env=r.y<0.?vec3(.012,.011,.01)+vec3(1.,.6,.25)*uLightI*.02:sky(r,1.);',
      ' vec3 F0=vec3(.46,.44,.43);vec3 F=F0+(1.-F0)*pow(1.-ndv,5.);',
      ' vec3 col=env*F;',
      ' col+=lights(uBall.xyz+nW*uBall.w*1.05,nW,v,vec3(0.),60.,F)*.08;',
      ' float seam=exp(-pow((nv-.5)/.022,2.));',                                  // glowing seams between the folds
      ' float crev=smoothstep(.5,.3,nv);',
      ' float rim=pow(1.-ndv,2.2);',
      ' float heat=uBallFx.y;',
      ' vec3 gc=vec3(1.,.6,.2);',
      ' col+=gc*(seam*1.5+crev*.06+rim*rim*1.6)*(1.+heat*1.5)+vec3(1.,.85,.6)*heat*(seam*3.+crev*1.5);',
      ' col+=vec3(0.,.85,.55)*pow(1.-ndv,3.)*smoothstep(.1,-.6,nW.x)*.9;',
      ' return col;}',
      'vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}',
      'float glowF(vec2 px,vec4 g){if(g.w<=0.)return 0.;float r=length(px-g.xy)/g.z;return g.w*(.55*exp(-r*1.15)+.18/(1.+r*r*.35));}',
      'void main(){',
      ' vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);',
      ' vec3 ro=vec3(0.,uCamH,0.);',
      ' vec3 rd=normalize(vec3((px.x-uRes.x*.5)/uF,(uHy-px.y)/uF,1.));',
      ' vec3 col;',
      ' if(rd.y<0.){float t=-ro.y/rd.y;col=rock(ro+rd*t,rd,t);}else col=sky(rd,0.);',
      ' float edgeGlow=0.,onBall=0.;',
      ' if(uBallFx.x>0.){',
      '  float tE=hitS(ro,rd,uBall.xyz,uBall.w*1.14);',
      '  if(tE>0.){',
      '   mat3 R=bRot();float t=tE,nv=.5,md=1e3;bool hit=false;',
      '   for(int i=0;i<40;i++){vec3 q=R*((ro+rd*t)-uBall.xyz)/uBall.w;float d=bSdf(q,nv);md=min(md,d);',
      '    if(d<.002){hit=true;break;}t+=d*uBall.w*.7;if(t>tE+uBall.w*2.3)break;}',
      '   if(hit){',
      '    vec3 q=R*((ro+rd*t)-uBall.xyz)/uBall.w;float e=.012,dn;',
      '    vec3 g=vec3(bSdf(q+vec3(e,0.,0.),dn)-bSdf(q-vec3(e,0.,0.),dn),bSdf(q+vec3(0.,e,0.),dn)-bSdf(q-vec3(0.,e,0.),dn),bSdf(q+vec3(0.,0.,e),dn)-bSdf(q-vec3(0.,0.,e),dn));',
      '    vec3 nW=normalize(g*R);',                                               // back to world space (transpose)
      '    vec3 bc=ballShade(nW,rd,nv,dot(nW,-rd));',
      '    col=mix(col,bc,uBallFx.x);onBall=uBallFx.x;',
      '   }else edgeGlow=exp(-max(md,0.)/.05);',                                   // soft glowing silhouette
      '  }',
      ' }',
      ' vec3 warm=vec3(1.,.64,.28);',
      ' col+=warm*edgeGlow*.45*uBallFx.x*(1.+uBallFx.y*2.);',
      ' col+=warm*(glowF(px,uGlowA)*(1.-.85*onBall)+glowF(px,uGlowB))*uGlow;',
      ' if(uGlowB.w>0.){float dy=abs(px.y-uGlowB.y),dx=abs(px.x-uGlowB.x);',
      '  col+=warm*uGlowB.w*.6*exp(-dy/(1.6*uDpr))*exp(-dx/(uRes.x*.22))*uGlow;',          // anamorphic flare
      '  col+=vec3(1.,.78,.5)*uGlowB.w*.45*exp(-dx/(2.2*uDpr))*smoothstep(uGlowB.y+4.*uDpr,0.,px.y)*uGlow;}', // light pillar
      ' if(uBeam.w>0.){float cut=smoothstep(uBeam.y+uBeam.z*.35,uBeam.y-uBeam.z*.35,px.y);float py=min(px.y,uBeam.y);',
      '  float s=0.;for(int i=0;i<9;i++){float fi=float(i);float o=(fract(sin(fi*91.7)*437.5)-.5)*1.7*uBeam.z;',
      '   float w=(.8+fract(sin(fi*12.3)*91.1)*1.6)*uDpr;float len=(.35+.65*fract(sin(fi*7.7)*55.3))*uBeam.y;',
      '   s+=exp(-pow((px.x-uBeam.x-o)/w,2.))*smoothstep(uBeam.y-len,uBeam.y,py)*(.4+.6*fract(sin(fi*3.1)*17.));}',
      '  float core=exp(-pow((px.x-uBeam.x)/(uBeam.z*.12),2.))*smoothstep(0.,uBeam.y,py);',
      '  float wide=exp(-pow((px.x-uBeam.x)/(uBeam.z*1.1),2.))*smoothstep(0.,uBeam.y,py)*.25;',
      '  col+=warm*uBeam.w*(s*.8+core*2.2+wide)*cut;}',
      ' col=aces(col*uExp*(1.-uDark));col=pow(col,vec3(1./2.2));',
      ' vec2 sv=px/uRes;',
      ' float g1=clamp(1.-length((sv-vec2(-.01,.18))/vec2(.56,.47)),0.,1.)*.16;',
      ' float g2=clamp(1.-length((sv-vec2(.98,.9))/vec2(.62,.58)),0.,1.)*.12;',
      ' vec3 page=mix(mix(vec3(7.,11.,9.)/255.,vec3(0.,217.,154.)/255.,g1),vec3(0.,120.,75.)/255.,g2);',
      ' col=mix(col,page,uDark);',
      ' col+=(fract(sin(dot(px+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)*.012*(1.-uDark);',        // film grain, no banding
      ' float a=1.;',
      ' if(uReveal.z>0.){float dr=length((px-uReveal.xy)*vec2(1.,1./.7));a=smoothstep(uReveal.z*(1.-uReveal.w),uReveal.z,dr);}',
      ' gl_FragColor=vec4(col*a,a);}'
    ].join('\n');

    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (gl.getShaderParameter(o, gl.COMPILE_STATUS)) return o; if (window.console) console.warn('[intro] shader:', gl.getShaderInfoLog(o)); return null; }
    function program(v, f) {
      var a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f);
      if (!a || !b) return null;
      var p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (window.console) console.warn('[intro] link:', gl.getProgramInfoLog(p)); return null; }
      return p;
    }
    var prog = program(vs, fs);
    if (!prog) return null;

    var quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var qLoc = gl.getAttribLocation(prog, 'p');

    // random noise texture for the rock (tileable, smooth when filtered)
    var N = 256, data = new Uint8Array(N * N), r = rng(5);
    for (var q = 0; q < N * N; q++) data[q] = (r() * 255) | 0;
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, N, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    function locs(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
    var U = locs(prog, ['uRes', 'uHy', 'uF', 'uCamH', 'uTime', 'uDpr', 'uExp', 'uGlow', 'uBall', 'uBallFx', 'uLightI', 'uFlash', 'uDark', 'uRings', 'uBeam', 'uGlowA', 'uGlowB', 'uReveal', 'uNoise']);
    gl.useProgram(prog); gl.uniform1i(U.uNoise, 0);
    var ringBuf = new Float32Array(24);
    return {
      canvas: c,
      size: function (w, h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); },
      render: function (s) {
        gl.disable(gl.BLEND);
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(qLoc); gl.vertexAttribPointer(qLoc, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(U.uRes, c.width, c.height);
        gl.uniform1f(U.uHy, s.hy); gl.uniform1f(U.uF, s.f); gl.uniform1f(U.uCamH, s.camH);
        gl.uniform1f(U.uTime, s.time); gl.uniform1f(U.uDpr, s.dpr); gl.uniform1f(U.uExp, s.exposure); gl.uniform1f(U.uGlow, s.glow);
        gl.uniform4fv(U.uBall, s.ball); gl.uniform4fv(U.uBallFx, s.ballFx);
        gl.uniform1f(U.uLightI, s.lightI); gl.uniform1f(U.uDark, s.dark);
        gl.uniform4fv(U.uFlash, s.flash);
        for (var i = 0; i < 24; i++) ringBuf[i] = s.rings[i] || 0;
        gl.uniform3fv(U.uRings, ringBuf);
        gl.uniform4fv(U.uBeam, s.beam); gl.uniform4fv(U.uGlowA, s.glowA); gl.uniform4fv(U.uGlowB, s.glowB);
        gl.uniform4fv(U.uReveal, s.reveal);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disableVertexAttribArray(qLoc);
      },
      destroy: function () { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
    };
  })();

  if (scene) overlay.appendChild(scene.canvas);
  overlay.appendChild(canvas);
  overlay.appendChild(label);
  overlay.appendChild(skipBtn);
  document.body.appendChild(overlay);

  // block scrolling during the intro without hiding the scrollbar (no layout shift)
  var blocking = true;
  function block(e) { if (blocking) e.preventDefault(); }
  function blockKeys(e) { if (blocking && /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key)) e.preventDefault(); }
  window.addEventListener('wheel', block, { passive: false });
  window.addEventListener('touchmove', block, { passive: false });
  window.addEventListener('keydown', blockKeys);
  function unblock() {
    blocking = false;
    window.removeEventListener('wheel', block);
    window.removeEventListener('touchmove', block);
    window.removeEventListener('keydown', blockKeys);
  }

  var fx = document.createElement('canvas'), f = fx.getContext('2d');     // dust and sparks
  var bl = document.createElement('canvas'), blx = bl.getContext('2d');   // small soft copy: golden haze
  var bl2 = document.createElement('canvas'), bl2x = bl2.getContext('2d'); // smaller still: wide glow
  var bg = document.createElement('canvas'), bgx = bg.getContext('2d');  // 2D fallback floor
  var wv = document.createElement('canvas'), w2 = wv.getContext('2d');    // wave field
  var wbl = document.createElement('canvas'), wblx = wbl.getContext('2d'); // soft out-of-focus copy

  // four-point sparkle sprite for the glints in the dust
  var star = document.createElement('canvas'); star.width = star.height = 64;
  (function () {
    var s = star.getContext('2d');
    var g = s.createRadialGradient(32, 32, 0, 32, 32, 10);
    g.addColorStop(0, 'rgba(255,250,232,1)'); g.addColorStop(0.3, 'rgba(240,210,140,.55)'); g.addColorStop(1, 'rgba(214,166,75,0)');
    s.fillStyle = g; s.fillRect(0, 0, 64, 64);
    [[0, 1], [1, 0]].forEach(function (d) {
      var lg = d[0] ? s.createLinearGradient(0, 32, 64, 32) : s.createLinearGradient(32, 0, 32, 64);
      lg.addColorStop(0, 'rgba(214,166,75,0)'); lg.addColorStop(0.5, 'rgba(255,244,215,.95)'); lg.addColorStop(1, 'rgba(214,166,75,0)');
      s.fillStyle = lg;
      if (d[0]) s.fillRect(0, 31.2, 64, 1.6); else s.fillRect(31.2, 0, 1.6, 64);
    });
  })();

  var puff = document.createElement('canvas'); puff.width = puff.height = 64;
  (function () {
    var s = puff.getContext('2d'), g = s.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(235,190,105,.9)'); g.addColorStop(0.4, 'rgba(214,166,75,.35)'); g.addColorStop(1, 'rgba(190,140,60,0)');
    s.fillStyle = g; s.fillRect(0, 0, 64, 64);
  })();

  // ---------- page readiness: images + fonts, with a time limit ----------
  var ready = false;
  var loaded = new Promise(function (res) {
    if (document.readyState === 'complete') res();
    else window.addEventListener('load', res, { once: true });   // also fires when an image fails
  });
  var fonts = document.fonts && document.fonts.ready ? document.fonts.ready.catch(function () {}) : Promise.resolve();
  Promise.race([
    Promise.all([loaded, fonts]),
    new Promise(function (res) { setTimeout(res, CONFIG.maxAssetWait * 1000); })
  ]).then(function () { ready = true; });

  // ---------- camera and sizing ----------
  // world units: floor is y = 0, the ball rests at distance D in front of the camera
  var D = 8;
  var dpr = 1, sdpr = 1, wdpr = 1, W = 0, H = 0, CW = 0, CH = 0, mobile = false;
  var hy = 0, fC = 0, camH = 0, surfaceY = 0, ballX = 0, R = 20, rW = 0.4, dropH = 1;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    mobile = W < 760;
    dpr = Math.min(window.devicePixelRatio || 1, W * H > 1500000 ? 1.25 : 1.75);
    sdpr = Math.min(window.devicePixelRatio || 1, W * H > 1400000 ? 1 : 1.5);
    CW = Math.round(W * dpr); CH = Math.round(H * dpr);
    canvas.width = fx.width = bg.width = CW;
    canvas.height = fx.height = bg.height = CH;
    wdpr = W * H < 700000 ? dpr : Math.min(dpr, 1);   // small screens: full sharpness is cheap; large: 1x is enough
    wv.width = Math.round(W * wdpr); wv.height = Math.round(H * wdpr);
    wbl.width = Math.max(1, Math.round(CW / 5)); wbl.height = Math.max(1, Math.round(CH / 5));
    bl.width = Math.max(1, Math.round(CW / 6)); bl.height = Math.max(1, Math.round(CH / 6));
    bl2.width = Math.max(1, Math.round(CW / 16)); bl2.height = Math.max(1, Math.round(CH / 16));
    hy = H * (mobile ? 0.6 : 0.56);                    // horizon
    fC = H * 1.2;                                      // focal length in CSS px
    surfaceY = hy + H * 0.1;                           // where the ball touches the floor
    camH = (surfaceY - hy) * D / fC;
    ballX = W * 0.5;
    R = Math.max(28, Math.min(84, W * 0.045));         // ball radius on screen
    rW = R * D / fC;
    dropH = camH + hy * D / fC + 2 * rW;               // starts just above the top of the screen
    if (scene) scene.size(Math.round(W * sdpr), Math.round(H * sdpr));
    else paintBackground();
    if (shattered) buildName();
  }
  function projY(y, z) { return hy - (y - camH) / z * fC; }

  // ---------- timeline ----------
  var g = 2 / (CONFIG.dropTime * CONFIG.dropTime);
  var bounceSpan = 0, v0 = g * CONFIG.dropTime, vv = v0;
  for (var b = 0; b < CONFIG.bounceCount; b++) { vv *= CONFIG.restitution; bounceSpan += 2 * vv / g; }
  var T = {};
  T.drop = CONFIG.calmTime;
  T.settle = T.drop + CONFIG.dropTime + bounceSpan;
  T.wave = T.settle + CONFIG.crackTime;
  T.reveal = T.wave + CONFIG.waveFormTime;
  T.end = T.reveal + CONFIG.revealTime;
  var timeScale = T.end / CONFIG.totalDuration;

  // ---------- ball physics: fixed step, gravity, collision, restitution ----------
  var ball = { h: 1, v: 0, bounces: 0, resting: false, started: false, lastImpact: -1, gone: 0 };
  var STEP = 1 / 240, acc = 0;
  function stepBall(t) {
    if (!ball.started) { if (t < T.drop) return; ball.started = true; }
    if (ball.resting) return;
    ball.v -= g * STEP;
    ball.h += ball.v * STEP;
    if (ball.h <= 0) {
      var speed = -ball.v;
      ball.h = 0;
      impact(speed / v0, t);
      if (ball.bounces >= CONFIG.bounceCount) { ball.v = 0; ball.resting = true; }
      else { ball.v = speed * CONFIG.restitution; ball.bounces++; }
    }
  }

  // ---------- impact effects ----------
  var flashes = [], rings = [], sparks = [];
  function impact(strength, t) {
    var s = strength * CONFIG.impactIntensity;
    ball.lastImpact = t;
    flashes.push({ t: t, s: s });
    for (var i = 0; i < 4; i++) rings.push({ t: t + i * 0.07, s: s * (1 - i * 0.15) });
    var n = Math.round(110 * Math.min(1.2, s) * CONFIG.particleDensity * (mobile ? 0.55 : 1));
    for (var k = 0; k < n; k++) {
      var sp = (160 + Math.random() * 520) * Math.min(1.3, s + 0.2);
      var a = -Math.PI * (0.06 + 0.88 * Math.random());
      sparks.push({ x: ballX + Math.cos(a) * R * 0.8, y: surfaceY - R * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.6, age: 0, w: Math.random() < 0.2 ? 1.8 : 1 });
    }
  }
  function flashLevel(t) {
    var m = 0;
    for (var i = 0; i < flashes.length; i++) { var p = (t - flashes[i].t) / 0.55; if (p >= 0 && p < 1) m = Math.max(m, Math.pow(1 - p, 2.2) * Math.min(1.1, flashes[i].s)); }
    return m;
  }

  // ---------- the burst: the ball dissolves into swirling golden dust ----------
  var shattered = false, burstT = -1;
  var dust = null, nDust = 0;
  function shatter(t) {
    shattered = true; ball.gone = 1; burstT = t;
    buildName();
    flashes.push({ t: t, s: 1.3 * CONFIG.impactIntensity });
    rings.push({ t: t, s: 1.1 }); rings.push({ t: t + 0.08, s: 1, mint: true });   // one mint ring, the page's accent
    nDust = Math.round(2600 * CONFIG.particleDensity * (mobile ? 0.55 : 1));
    dust = new Float32Array(nDust * 8);           // x y vx vy age life kind size
    var cy = surfaceY - R;
    for (var k = 0; k < nDust; k++) {
      var a = Math.random() * 6.2832, rr = Math.sqrt(Math.random());
      var sp = 15 + Math.pow(Math.random(), 2.5) * 380;
      var o = k * 8;
      dust[o] = ballX + Math.cos(a) * R * rr; dust[o + 1] = cy + Math.sin(a) * R * rr;
      dust[o + 2] = Math.cos(a) * sp; dust[o + 3] = Math.sin(a) * sp * 0.8 - 60 - Math.random() * 60;
      dust[o + 4] = -Math.random() * 0.12; dust[o + 5] = 0.9 + Math.random() * 1.2;
      dust[o + 6] = Math.random() < 0.03 ? 1 : 0; dust[o + 7] = 5 + Math.random() * 12;
    }
    var m = Math.round(70 * CONFIG.particleDensity * (mobile ? 0.6 : 1));
    for (var j = 0; j < m; j++) {
      var a2 = -Math.PI * Math.random(), sp2 = 200 + Math.random() * 600;
      sparks.push({ x: ballX, y: cy, vx: Math.cos(a2) * sp2, vy: Math.sin(a2) * sp2, life: 0.35 + Math.random() * 0.5, age: 0, w: Math.random() < 0.25 ? 1.8 : 1 });
    }
  }

  var DA = [0.07, 0.15, 0.28, 0.48];
  function drawParticles(c, dt, t, fade) {
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    for (var q = sparks.length - 1; q >= 0; q--) {
      var pt = sparks[q];
      pt.age += dt; pt.vy += 560 * dt; pt.vx *= 0.99;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.y > surfaceY) { pt.y = surfaceY; pt.vy *= -0.25; pt.vx *= 0.6; }
      var pa = 1 - pt.age / pt.life;
      if (pa <= 0) { sparks.splice(q, 1); continue; }
      c.strokeStyle = pt.w > 1.5 ? 'rgba(255,238,205,' + pa + ')' : 'rgba(230,180,90,' + pa * 0.9 + ')';
      c.lineWidth = pt.w;
      c.beginPath(); c.moveTo(pt.x, pt.y); c.lineTo(pt.x - pt.vx * 0.02, pt.y - pt.vy * 0.02); c.stroke();
    }
    if (!dust) return;
    var paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], glints = [], puffs = [], alive = 0;
    var blend = Math.min(1, dt * 1.6);
    for (var k = 0; k < nDust; k++) {
      var o = k * 8;
      if (dust[o + 4] < 0) { dust[o + 4] += dt; alive++; continue; }
      var age = (dust[o + 4] += dt), life = dust[o + 5];
      if (age >= life) continue;
      alive++;
      var x = dust[o], y = dust[o + 1];
      // swirling flow: the dust curls into wisps of smoke
      var fxv = 75 * (Math.sin(y * 0.011 + t * 0.9) + 0.7 * Math.sin((x - y) * 0.008 - t * 1.3 + 1.7));
      var fyv = 75 * (Math.cos(x * 0.010 - t * 0.8) + 0.7 * Math.cos((x + y) * 0.009 + t * 1.1)) - 55;
      dust[o + 2] += (fxv - dust[o + 2]) * blend; dust[o + 3] += (fyv - dust[o + 3]) * blend;
      x += dust[o + 2] * dt; y += dust[o + 3] * dt;
      if (y > surfaceY) y = surfaceY;
      dust[o] = x; dust[o + 1] = y;
      var a = Math.min(1, age / 0.1) * Math.pow(1 - age / life, 1.5) * fade;
      if (dust[o + 6] > 0) { glints.push(x, y, dust[o + 7], a); continue; }
      var bi = Math.min(3, (a * 4) | 0), p = paths[bi];
      p.moveTo(x, y); p.lineTo(x - dust[o + 2] * 0.06, y - dust[o + 3] * 0.06);
      if ((k & 7) === 0) puffs.push(x, y, dust[o + 7] * 3, a);
    }
    for (var pi = 0; pi < puffs.length; pi += 4) {              // soft smoke around the wisps
      var ps = puffs[pi + 2];
      c.globalAlpha = puffs[pi + 3] * 0.1;
      c.drawImage(puff, puffs[pi] - ps, puffs[pi + 1] - ps, ps * 2, ps * 2);
    }
    c.globalAlpha = 1;
    c.lineWidth = 1.1;
    for (var bb = 0; bb < 4; bb++) { c.strokeStyle = 'rgba(232,186,100,' + DA[bb] + ')'; c.stroke(paths[bb]); }
    for (var gi = 0; gi < glints.length; gi += 4) {
      var s = glints[gi + 2] * (0.7 + 0.3 * Math.sin(t * 9 + gi));
      c.globalAlpha = glints[gi + 3];
      c.drawImage(star, glints[gi] - s, glints[gi + 1] - s, s * 2, s * 2);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (!alive) dust = null;
  }

  // ---------- the page's golden wave field (same as bg-wave.js) ----------
  // Same strand families, step, colour, line width and opacities as the
  // mouse-hover effect. Two things differ: it spreads out of the ball over
  // the whole screen instead of a lens around the cursor, and it moves like
  // flowing ribbons: brighter pulses travel along the strands and a soft
  // out-of-focus copy gives it depth.
  function hash(a, b) { var h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); }
  var WGOLD = '214,166,75';
  var WSTEP = 9;
  var FAM = [
    { ang: -0.38, sp: 24, a1: 42, f1: 0.0040, s1: 0.32, a2: 13, f2: 0.0110, s2: -0.55, fan: 0.40, rx: 0.0011, ry: 0.0007, ph: 0.0 },
    { ang: 0.62,  sp: 21, a1: 58, f1: 0.0029, s1: -0.24, a2: 10, f2: 0.0140, s2: 0.75, fan: 0.55, rx: -0.0008, ry: 0.0011, ph: 2.1 },
    { ang: 1.32,  sp: 29, a1: 30, f1: 0.0058, s1: 0.42, a2: 17, f2: 0.0090, s2: -0.38, fan: 0.30, rx: 0.0012, ry: -0.0005, ph: 4.0 },
    { ang: -1.05, sp: 23, a1: 48, f1: 0.0035, s1: 0.28, a2: 12, f2: 0.0160, s2: 0.50, fan: 0.45, rx: 0.0006, ry: 0.0013, ph: 1.2 }
  ];
  FAM.forEach(function (fm) { fm.dx = Math.cos(fm.ang); fm.dy = Math.sin(fm.ang); fm.nx = -fm.dy; fm.ny = fm.dx; fm.amp = fm.a1 + fm.a2 + 22; });
  var LINE_A = [0.10, 0.17, 0.24, 0.32];
  var DOT_A = [0.22, 0.34, 0.46, 0.60];

  var cache = new Float64Array(0);
  // your name, drawn once into a small mask; wave strands passing through it light up
  var nameCv = document.createElement('canvas'), nameData = null, nameA = 0, NM = 3;
  function buildName() {
    nameData = null;
    if (!CONFIG.introName) return;
    var mw = Math.ceil(W / NM), mh = Math.ceil(H / NM);
    nameCv.width = mw; nameCv.height = mh;
    var m = nameCv.getContext('2d');
    var fs = Math.min(W * 0.9 / (CONFIG.introName.length * 0.66), H * 0.24) / NM;
    m.font = '700 ' + fs + "px 'Space Grotesk','DM Sans',sans-serif";
    if ('letterSpacing' in m) m.letterSpacing = (fs * 0.05) + 'px';
    m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillStyle = 'rgb(232,196,120)';
    m.fillText(CONFIG.introName, mw / 2, (H * (mobile ? 0.36 : 0.4)) / NM);
    nameData = m.getImageData(0, 0, mw, mh).data;
  }
  function inName(x, y) {
    var mx = (x / NM) | 0, my = (y / NM) | 0;
    if (mx < 0 || my < 0 || mx >= nameCv.width || my >= nameCv.height) return 0;
    return nameData[(my * nameCv.width + mx) * 4 + 3] > 110 ? 1 : 0;
  }
  function drawField(c, t, cx, cy, rad, fams) {
    var x0 = Math.max(-40, cx - rad - 40), x1 = Math.min(W + 40, cx + rad + 40);
    var y0 = Math.max(-40, cy - rad - 40), y1 = Math.min(H + 40, cy + rad + 40);
    if (x1 <= x0 || y1 <= y0) return;
    var lines = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var dots = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    var glow = new Path2D(), nLines = new Path2D(), nDots = new Path2D(), useName = nameA > 0.01 && nameData;
    var lim = (rad + 40) * (rad + 40);
    var corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
    for (var fq = 0; fq < fams.length; fq++) {
      var fi = fams[fq], fm = FAM[fi];
      var umin = 1e9, umax = -1e9, vmin = 1e9, vmax = -1e9;
      for (var ci = 0; ci < 4; ci++) {
        var uu = corners[ci][0] * fm.dx + corners[ci][1] * fm.dy, vv2 = corners[ci][0] * fm.nx + corners[ci][1] * fm.ny;
        if (uu < umin) umin = uu; if (uu > umax) umax = uu; if (vv2 < vmin) vmin = vv2; if (vv2 > vmax) vmax = vv2;
      }
      var u0 = Math.floor(umin / WSTEP), u1 = Math.ceil(umax / WSTEP);
      var lo = vmin - fm.amp, hi = vmax + fm.amp, sa = fm.sp * (1 + fm.fan), sb = fm.sp * (1 - fm.fan);
      var k0 = Math.floor(Math.min(lo / sa, lo / sb)), k1 = Math.ceil(Math.max(hi / sa, hi / sb));
      // per-column terms, computed once (sin(a + b) = sin a cos b + cos a sin b)
      var nu = u1 - u0 + 1;
      if (cache.length < nu * 8) cache = new Float64Array(nu * 8 + 64);
      for (var ui = 0; ui < nu; ui++) {
        var uu2 = (u0 + ui) * WSTEP, o8 = ui * 8, A1 = uu2 * fm.f1 + t * fm.s1, A2 = uu2 * fm.f2 + t * fm.s2,
            A3 = uu2 * 0.013 + t * 0.7, A4 = uu2 * 0.0045 - t * 1.25 + fi * 2.1;
        cache[o8] = Math.sin(A1); cache[o8 + 1] = Math.cos(A1);
        cache[o8 + 2] = Math.sin(A2); cache[o8 + 3] = Math.cos(A2);
        cache[o8 + 4] = Math.sin(A3); cache[o8 + 5] = Math.cos(A3);
        cache[o8 + 6] = 1 + fm.fan * Math.sin(uu2 * 0.0021 + t * 0.09 + fi * 1.7);
        cache[o8 + 7] = A4;
      }
      var prev = null;
      for (var k = k0; k <= k1; k++) {
        var row = [], any = false;
        var phk = hash(k, fi) * 6.283;
        var c1 = Math.cos(k * 0.045), s1 = Math.sin(k * 0.045), c2 = Math.cos(phk), s2 = Math.sin(phk),
            c3 = Math.cos(k * 0.6), s3 = Math.sin(k * 0.6), kb = k * 0.05;
        for (var ui = u0; ui <= u1; ui++) {
          var u = ui * WSTEP, o = (ui - u0) * 8;
          var v = k * fm.sp * cache[o + 6];
          var ax = u * fm.dx + v * fm.nx, ay = u * fm.dy + v * fm.ny;      // position before the wave offset
          if (ax < x0 - fm.amp || ax > x1 + fm.amp || ay < y0 - fm.amp || ay > y1 + fm.amp) { row.push(null); continue; }
          var rw = Math.sin(ax * fm.rx + ay * fm.ry + fm.ph + t * 0.03);
          if (rw < -0.58) { row.push(null); continue; }                   // strand invisible here
          var d = fm.a1 * (cache[o] * c1 + cache[o + 1] * s1)
                + fm.a2 * (cache[o + 2] * c2 + cache[o + 3] * s2)
                + 9 * (cache[o + 4] * c3 + cache[o + 5] * s3) * Math.sin(v * 0.011 - t * 0.5);
          var sx = u * fm.dx + (v + d) * fm.nx;
          var sy = u * fm.dy + (v + d) * fm.ny;
          if (sx < x0 || sx > x1 || sy < y0 || sy > y1) { row.push(null); continue; }
          var ddx = sx - cx, ddy = sy - cy;
          if (ddx * ddx + ddy * ddy > lim) { row.push(null); continue; }
          // the hover effect samples this at the bent point; the unbent one differs by under a strand
          var w = clamp01(0.35 + 0.8 * rw);
          var band = 0.5 + 0.5 * Math.sin(cache[o + 7] + kb);
          w = clamp01(w * (0.6 + 0.8 * band * band * 1.5));         // ribbon-like pulses flowing along
          var inN = useName ? inName(sx, sy) : 0;
          if (w > 0.04 || inN) { row.push([sx, sy, Math.max(w, 0.05), inN]); any = true; } else row.push(null);
        }
        if (!any) { prev = row; continue; }
        for (var i = 1; i < row.length; i++) {
          var p0 = row[i - 1], p1 = row[i];
          if (!p0 || !p1) continue;
          var bi = Math.min(3, ((p0[2] + p1[2]) * 2) | 0);
          lines[bi].moveTo(p0[0], p0[1]); lines[bi].lineTo(p1[0], p1[1]);
          if (p0[3] && p1[3]) { nLines.moveTo(p0[0], p0[1]); nLines.lineTo(p1[0], p1[1]); }
        }
        for (var j = 0; j < row.length; j++) {
          var p = row[j];
          if (!p) continue;
          var hh = hash(k * 31 + fi, u0 + j);
          if (p[3]) nDots.rect(p[0] - 1, p[1] - 1, 2, 2);
          if (hh < 0.5) {
            var big = hh < 0.06, s = big ? 2 : 1.2;
            dots[Math.min(3, (p[2] * 4) | 0)].rect(p[0] - s / 2, p[1] - s / 2, s, s);
            if (big) { glow.moveTo(p[0] + 3.2, p[1]); glow.arc(p[0], p[1], 3.2, 0, 6.283); }
          }
          if (prev && hh > 0.9 && prev[j]) {
            var q = prev[j], bq = Math.min(3, ((p[2] + q[2]) * 1.5) | 0);
            lines[bq].moveTo(p[0], p[1]); lines[bq].lineTo(q[0], q[1]);
          }
        }
        prev = row;
      }
    }
    c.lineWidth = 0.7;
    for (var b2 = 0; b2 < 4; b2++) {
      c.strokeStyle = 'rgba(' + WGOLD + ',' + LINE_A[b2] + ')'; c.stroke(lines[b2]);
      c.fillStyle = 'rgba(' + WGOLD + ',' + DOT_A[b2] + ')'; c.fill(dots[b2]);
    }
    c.fillStyle = 'rgba(' + WGOLD + ',0.12)';
    c.fill(glow);
    if (useName) {                                             // the name, written by the strands
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(245,215,150,' + 0.8 * nameA + ')'; c.stroke(nLines);
      c.fillStyle = 'rgba(255,240,205,' + 0.9 * nameA + ')'; c.fill(nDots);
    }
  }

  // wave field spreading from the ball with a soft edge, like the hover lens
  function paintWave(rad, alpha, t) {
    w2.setTransform(1, 0, 0, 1, 0, 0);
    w2.clearRect(0, 0, wv.width, wv.height);
    if (alpha <= 0.001 || rad <= 2) return;
    var cy = surfaceY - R;
    w2.setTransform(wdpr, 0, 0, wdpr, 0, 0);
    drawField(w2, t, ballX, cy, rad * 1.12 + 60, [0, 1, 2, 3]);   // every strand, every frame
    if (nameA > 0.01 && nameData) {                           // soft glow behind the name, inside the spread
      w2.globalAlpha = (mobile ? 0.32 : 0.09) * nameA;   // small screens: letters are thinner than the strand gaps w2.drawImage(nameCv, 0, 0, W, H); w2.globalAlpha = 1;
    }
    w2.globalCompositeOperation = 'destination-in';
    var gr = w2.createRadialGradient(ballX, cy, 0, ballX, cy, rad);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.72, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    w2.fillStyle = gr; w2.fillRect(ballX - rad, cy - rad, rad * 2, rad * 2);
    w2.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (CONFIG.glow > 0) {                                     // soft depth, like out-of-focus ribbons
      wblx.clearRect(0, 0, wbl.width, wbl.height); wblx.drawImage(wv, 0, 0, wbl.width, wbl.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.5 * CONFIG.glow; ctx.drawImage(wbl, 0, 0, CW, CH);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(wv, 0, 0, CW, CH);
    ctx.globalAlpha = 1;
  }

  // ---------- 2D fallback (no WebGL) ----------
  function paintBackground() {
    var x = bgx;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#050706'; x.fillRect(0, 0, W, H);
    var c1 = x.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.62);
    c1.addColorStop(0, 'rgba(14,44,35,0.9)'); c1.addColorStop(1, 'rgba(4,8,7,0)');
    x.fillStyle = c1; x.fillRect(0, 0, W, H);
    var fl = x.createLinearGradient(0, hy, 0, H);
    fl.addColorStop(0, 'rgba(30,32,31,0.6)'); fl.addColorStop(1, 'rgba(8,9,9,0.3)');
    x.fillStyle = fl; x.fillRect(0, hy, W, H - hy);
    var hl = x.createLinearGradient(0, 0, W, 0);
    hl.addColorStop(0, 'rgba(150,220,195,0.05)'); hl.addColorStop(0.5, 'rgba(215,250,238,0.7)'); hl.addColorStop(1, 'rgba(150,220,195,0.05)');
    x.fillStyle = hl; x.fillRect(0, hy - 0.5, W, 1.3);
  }
  function drawFallback(t, q) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    if (q > 0) {                                           // reveal hole from the ball outward
      var far = Math.hypot(Math.max(ballX, W - ballX), Math.max(surfaceY, H - surfaceY) / 0.7);
      var r = (far / 0.65 + 40) * easeInOut(q);
      ctx.setTransform(dpr, 0, 0, dpr * 0.7, ballX * dpr, surfaceY * dpr);
      var g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, r));
      g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.65, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g2; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ball.started && ball.gone < 1) {
      var y = projY(rW + ball.h * dropH, D);
      ctx.globalCompositeOperation = 'lighter';
      var halo = ctx.createRadialGradient(ballX, y, R * 0.8, ballX, y, R * 3);
      halo.addColorStop(0, 'rgba(230,175,85,0.45)'); halo.addColorStop(1, 'rgba(230,175,85,0)');
      ctx.fillStyle = halo; ctx.fillRect(ballX - R * 3, y - R * 3, R * 6, R * 6);
      ctx.globalCompositeOperation = 'source-over';
      var body = ctx.createRadialGradient(ballX - R * 0.3, y - R * 0.35, R * 0.05, ballX, y, R);
      body.addColorStop(0, '#d9c3a3'); body.addColorStop(0.25, '#3b2a1c'); body.addColorStop(0.75, '#1c130c'); body.addColorStop(0.92, '#d6a64b'); body.addColorStop(1, '#f0d391');
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(ballX, y, R, 0, 6.2832); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    var k = flashLevel(t);
    if (k > 0) {
      ctx.save(); ctx.translate(ballX, surfaceY); ctx.scale(1, 0.09);
      var sg = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.3);
      sg.addColorStop(0, 'rgba(245,215,150,' + 0.5 * k + ')'); sg.addColorStop(1, 'rgba(214,166,75,0)');
      ctx.fillStyle = sg; ctx.fillRect(-W * 0.3, -W * 0.3, W * 0.6, W * 0.6); ctx.restore();
    }
    for (var i = 0; i < rings.length; i++) {
      var rp = rings[i], p = (t - rp.t) / 1.4;
      if (p < 0 || p >= 1) continue;
      var rx = R * 1.3 + easeOut(p) * W * 0.38 * Math.min(1.15, rp.s + 0.12);
      ctx.strokeStyle = (rp.mint ? 'rgba(0,217,154,' : 'rgba(225,178,90,') + 0.8 * Math.pow(1 - p, 1.2) + ')';
      ctx.lineWidth = 2.5 * (1 - p) + 0.8;
      ctx.beginPath(); ctx.ellipse(ballX, surfaceY, rx, rx * camH / D, 0, 0, 6.2832); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- main loop ----------
  var simT = 0, anim = 0, last = 0, raf = 0, finishing = false, skipped = false, unlocked = false, frostOn = false, labelOff = false;
  var smoothDt = 1 / 60, crackP = 0, spin = Math.random() * 6;
  var ringArr = new Array(24);
  var waveT0 = Math.random() * 40;
  var V4 = function () { return new Float32Array(4); };
  var u = { ball: V4(), ballFx: V4(), flash: V4(), beam: V4(), glowA: V4(), glowB: V4(), reveal: V4() };
  function set4(a, x, y, z, w) { a[0] = x; a[1] = y; a[2] = z; a[3] = w; return a; }

  function frame(now) {
    var raw = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    raw = Math.min(0.05, Math.max(0.004, raw));
    smoothDt += (raw - smoothDt) * 0.25;                    // one slow frame never makes the motion jump
    var dt = smoothDt;
    anim += dt;
    var target = simT + dt * timeScale * (skipped ? 3 : 1);
    if (!ready && target > T.reveal) target = Math.max(simT, T.reveal);   // hold until the page is ready
    acc += target - simT;
    while (acc >= STEP) { stepBall(simT + STEP); acc -= STEP; }
    simT = target;

    bar.style.transform = 'scaleX(' + (0.15 + 0.85 * clamp01(simT / T.settle)).toFixed(3) + ')';
    if (!labelOff && simT >= T.wave) { labelOff = true; label.style.opacity = '0'; }
    if (!unlocked && simT >= T.reveal) { unlocked = true; overlay.style.pointerEvents = 'none'; unblock(); }

    crackP = ball.resting && !shattered ? clamp01((simT - T.settle) / CONFIG.crackTime) : 0;
    if (simT >= T.wave && !shattered) shatter(simT);
    var maxRad = Math.hypot(Math.max(ballX, W - ballX), Math.max(surfaceY, H - surfaceY)) + 60;
    var rad = 0, env = 0, q = 0, fade = 1;
    if (simT >= T.wave) {
      var pf = (simT - T.wave) / CONFIG.waveFormTime;
      env = easeOut(Math.min(1, pf * 3));
      rad = R * 0.8 + (maxRad / 0.6) * Math.pow(Math.min(1, pf * 2.2), 1.2);   // grows out of the explosion, fills the screen by ~half-way, then holds
    }
    if (simT >= T.reveal) {
      q = easeInOut((simT - T.reveal) / CONFIG.revealTime);
      rad = maxRad / 0.6;
      fade = 1 - smooth((q - 0.1) / 0.8);                  // the wave melts into the page
    }
    nameA = simT >= T.wave ? smooth(((simT - T.wave) / CONFIG.waveFormTime - 0.18) / 0.22) * (1 - smooth(q / 0.45)) : 0;
    if (q > 0 && !frostOn) { frostOn = true; frost.style.opacity = '1'; }
    if (frostOn) frost.style.opacity = String(1 - smooth((q - 0.3) / 0.6));

    var ballYw = rW + ball.h * dropH;                       // ball centre height (world)
    var since = ball.lastImpact >= 0 ? simT - ball.lastImpact : 9;
    var sq = since < 0.08 ? Math.sin(since / 0.08 * Math.PI) * 0.06 : 0;
    var ballSy = projY(ballYw, D), ballVis = ball.started && ball.gone < 1 ? 1 : 0;
    var flash = flashLevel(simT);
    var near = clamp01(1 - ball.h * 1.5);
    spin += dt * (0.5 + (ball.resting ? 0 : 1.2));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CW, CH);

    if (scene) {
      var s = sdpr;
      for (var ri = 0, n = 0; ri < rings.length && n < 8; ri++) {
        var rp = rings[ri], p = (simT - rp.t) / 1.5;
        if (p >= 1) { rings.splice(ri, 1); ri--; continue; }
        if (p < 0) continue;
        var ringMax = 0.4 * W * D / fC;
        ringArr[n * 3] = rW * 1.2 + easeOut(p) * ringMax * Math.min(1.15, rp.s + 0.12);
        ringArr[n * 3 + 1] = 0.014 + 0.035 * p;
        ringArr[n * 3 + 2] = 1.6 * Math.pow(1 - p, 1.8) * Math.min(1, rp.s + 0.3) * (rp.mint ? -1.3 : 1);
        n++;
      }
      for (var z = n * 3; z < 24; z++) ringArr[z] = 0;
      var falling = ballVis > 0 && ball.v < -0.2 ? clamp01(-ball.v / v0 * 1.4) : 0;
      var heat = crackP * crackP * 2.2;
      var shake = crackP > 0 ? Math.sin(anim * 90) * crackP * 0.012 * rW : 0;
      var bAfter = burstT >= 0 ? Math.pow(Math.max(0, 1 - (simT - burstT) / 0.45), 2) * 1.1 : 0;
      scene.render({
        hy: hy * s, f: fC * s, camH: camH, time: anim % 100, dpr: s, exposure: CONFIG.exposure, glow: CONFIG.glow,
        ball: set4(u.ball, shake, ballYw - rW * sq, D, rW * (1 + 0.07 * crackP)),
        ballFx: set4(u.ballFx, ballVis, heat, spin, crackP * 1.5),
        lightI: ballVis * (0.8 + heat * 1.4),
        dark: burstT >= 0 ? smooth((simT - burstT - 0.08) / 0.4) : 0,   // floor and sky become the page's own background
        flash: set4(u.flash, 0, 0.35, D, flash * 6),
        rings: ringArr,
        beam: set4(u.beam, ballX * s, (ballSy - R * 0.85) * s, R * s, falling * 0.9),
        glowA: set4(u.glowA, ballX * s, ballSy * s, R * 1.1 * s, ballVis * (0.16 + 0.1 * near + heat * 0.5 + flash * 0.3)),
        glowB: set4(u.glowB, ballX * s, surfaceY * s, Math.min(W, H) * 0.06 * s, flash * 1.6 + bAfter),
        reveal: set4(u.reveal, ballX * s, surfaceY * s, q > 0 ? (Math.hypot(Math.max(ballX, W - ballX), Math.max(surfaceY, H - surfaceY) / 0.7) / 0.6 + 40) * easeInOut(q) * s : 0, 0.4)
      });
    } else {
      drawFallback(simT, q);
    }

    // the page's golden wave, flowing out of the burst over the whole screen
    paintWave(rad, env * fade, waveT0 + anim * 1.6 * CONFIG.waveSpeed);

    // golden dust and sparks, with a soft haze around them
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, CW, CH);
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    var dustK = burstT >= 0 ? 1 - 0.7 * smooth((simT - burstT - 0.15) / 0.5) : 1;   // the burst glow clears so the wave reads
    drawParticles(f, dt * timeScale, anim, fade * dustK);
    if (sparks.length || dust) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(fx, 0, 0);
      if (CONFIG.glow > 0) {
        blx.clearRect(0, 0, bl.width, bl.height); blx.drawImage(fx, 0, 0, bl.width, bl.height);
        ctx.globalAlpha = Math.min(1, 0.6 * CONFIG.glow); ctx.drawImage(bl, 0, 0, CW, CH);
        bl2x.clearRect(0, 0, bl2.width, bl2.height); bl2x.drawImage(bl, 0, 0, bl2.width, bl2.height);
        ctx.globalAlpha = Math.min(1, 0.45 * CONFIG.glow); ctx.drawImage(bl2, 0, 0, CW, CH);
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    if (simT >= T.end && !finishing) finish();
    if (!finishing || overlay.isConnected) raf = requestAnimationFrame(frame);
  }

  function cleanup() {
    cancelAnimationFrame(raf);
    unblock();
    overlay.remove();
    if (scene) { scene.destroy(); scene.canvas.width = scene.canvas.height = 0; }
    fx.width = bl.width = bl2.width = bg.width = wv.width = wbl.width = canvas.width = 0;   // free canvas memory
    dust = null;
    window.removeEventListener('resize', resize);
    window.dispatchEvent(new Event('intro:done'));
  }
  function finish() {
    finishing = true;
    overlay.style.pointerEvents = 'none';
    unblock();
    overlay.classList.add('intro-done');
    setTimeout(cleanup, 450);
  }

  function skip() {
    if (skipped || finishing) return;
    skipped = true;
    if (simT < T.reveal) {
      simT = Math.max(simT, T.reveal - 0.05);
      ball.gone = 1; ball.started = ball.resting = true; shattered = true;
      flashes.length = rings.length = sparks.length = 0; dust = null;
    }
  }
  overlay.addEventListener('pointerdown', skip);
  skipBtn.addEventListener('click', skip);
  window.addEventListener('keydown', function onKey(e) {
    if (finishing) { window.removeEventListener('keydown', onKey); return; }
    if (e.key === 'Escape' || e.key === 'Enter') skip();
  });
  window.addEventListener('resize', resize);

  resize();

  if (reduceMotion) {
    if (scene) frame(performance.now()); else { ctx.drawImage(bg, 0, 0); }
    cancelAnimationFrame(raf);
    dropCover();
    var waitStart = performance.now();
    (function waitReady() {
      if (ready || performance.now() - waitStart > CONFIG.maxAssetWait * 1000) { overlay.classList.add('intro-done'); setTimeout(cleanup, 450); }
      else setTimeout(waitReady, 100);
    })();
    return;
  }

  // debug: ?introAt=1.6 freezes the intro at that second to inspect a phase
  var freezeAt = parseFloat((location.search.match(/[?&]introAt=([\d.]+)/) || [])[1]);
  if (freezeAt >= 0) {
    ready = true;
    var fake = 0, realFrame = frame;
    frame = function () {
      fake += 1000 / 60; realFrame(fake);
      cancelAnimationFrame(raf);
      if (simT / timeScale < freezeAt && !finishing) setTimeout(frame, 0);
    };
  }

  try {
    frame(performance.now());              // paint the first frame before dropping the CSS cover
  } catch (err) {
    if (window.console) console.warn('[intro]', err);
    cleanup(); dropCover();
    return;
  }
  dropCover();

  window.GoldIntro = {
    config: CONFIG, timeline: T, skip: skip, webgl: !!scene,
    state: function () { return { simT: simT, ball: ball }; }
  };
})();
