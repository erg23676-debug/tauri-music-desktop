export const bloomVertexShader = `
  precision highp float;
  uniform float uTime, uBass, uMid, uTreble, uBeat, uEnergy, uBurstAmt;
  uniform float uPreset, uIntensity, uDepth, uPointScale, uSpeed, uTwist;
  uniform float uVinylSpin;
  uniform float uColorBoost, uScatter, uCoverRes, uBgFade;
  uniform float uHasCover, uHasDepth, uEdgeEnabled, uAiBoost;
  uniform float uMouseActive, uPixel, uColorMixT, uLoading;
  uniform sampler2D uCoverTex, uPrevCoverTex, uEdgeTex, uRippleTex;
  uniform float uRippleCount;
  uniform vec2 uMouseXY, uHandXY;
  uniform float uHandActive, uGestureGrip;
  uniform vec3 uTintColor;
  uniform float uTintStrength;
  uniform float uProgress;
  uniform float uBloomSize;
  attribute vec2 aUv;
  attribute float aRand;
  varying vec3 vColor;
  varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;

  #define PI 3.14159265359

  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 mod289v(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 perm(vec4 x){return mod289v(((x*34.0)+1.0)*x);}
  float snoise(vec3 v){
    const vec2 C=vec2(1.0/6.0,1.0/3.0);
    const vec4 D=vec4(0.0,0.5,1.0,2.0);
    vec3 i=floor(v+dot(v,C.yyy));
    vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
    vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;
    vec3 x2=x0-i2+C.yyy;
    vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
    float n_=0.142857142857;
    vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.0*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
    vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.0-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0;
    vec4 sh=-step(h,vec4(0.0));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=inversesqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
    vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
    m=m*m;
    return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }

  float hash11(float p) {
    return fract(sin(p * 127.1) * 43758.5453123);
  }

  vec2 safeCoverUv(vec2 uv) {
    return clamp(uv, vec2(0.0012), vec2(0.9988));
  }

  vec3 sampleNewCoverColor(vec2 uv) {
    return texture2D(uCoverTex, safeCoverUv(uv)).rgb;
  }

  vec3 samplePrevCoverColor(vec2 uv) {
    return texture2D(uPrevCoverTex, safeCoverUv(uv)).rgb;
  }

  vec4 sampleEdgeColor(vec2 uv) {
    return texture2D(uEdgeTex, safeCoverUv(uv));
  }

  float rippleSumAt(vec2 p, out float maxAmp) {
    float sum = 0.0; maxAmp = 0.0;
    for (int ri = 0; ri < 12; ri++) {
      if (float(ri) >= uRippleCount) break;
      float vCoord = (float(ri) + 0.5) / 12.0;
      vec4 rd = texture2D(uRippleTex, vec2(0.5, vCoord));
      float age = rd.z; float str = rd.w;
      if (str < 0.005 || age < 0.0 || age > 2.0) continue;
      float dx = p.x - rd.x, dy = p.y - rd.y;
      float dist = sqrt(dx*dx + dy*dy);
      float lifeN = age / 2.0;
      float fadeIn  = smoothstep(0.0, 0.06, age);
      float fadeOut = 1.0 - smoothstep(0.7, 1.0, lifeN);
      float env = fadeIn * fadeOut;
      float bulgeW = 0.55 + age * 0.80;
      float bulge  = exp(-dist*dist / (2.0 * bulgeW * bulgeW)) * (1.0 - smoothstep(0.0, 0.55, lifeN));
      float waveR  = age * 2.10;
      float ringW  = 0.40 + age * 0.22;
      float ring   = exp(-pow((dist - waveR) / ringW, 2.0));
      float local  = (bulge * 2.4 + ring * 1.30) * env * str;
      sum += local;
      maxAmp = max(maxAmp, abs(local));
    }
    return sum;
  }

  void main(){
    float t = uTime * uSpeed;
    vec3 pos;
    vec2 sampleUv = safeCoverUv(aUv);
    vec3 newCol = sampleNewCoverColor(sampleUv);
    vec3 prevCol = samplePrevCoverColor(sampleUv);
    vec3 coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));
    vec4 edge = sampleEdgeColor(sampleUv);
    float depthVal = edge.r;
    float edgeVal  = edge.g;
    float fgMask   = edge.b;
    float lumVal   = edge.a;
    float maxRippleAmp = 0.0;
    float rippleZ = 0.0;

    vec3 defaultColor = mix(
      vec3(0.36, 0.28, 0.72),
      mix(vec3(0.85, 0.55, 0.95), vec3(0.45, 0.78, 0.95), aUv.x),
      aUv.y
    );
    vColor = mix(defaultColor, coverColor, uHasCover);
    vAlpha = 1.0;

    float K = uIntensity * 1.6;

    // 进入动画
    float enterProgress = uProgress;
    float delay = aRand * 0.3;
    float t_enter = clamp(enterProgress - delay, 0.0, 1.0);
    t_enter = t_enter * t_enter * (3.0 - 2.0 * t_enter);

    // Preset 0: SILK
    if (uPreset < 0.5) {
      pos = position;
      rippleZ = rippleSumAt(pos.xy, maxRippleAmp);

      float midN = snoise(vec3(pos.x*1.4, pos.y*1.4, t*0.55)) * 0.6
                 + snoise(vec3(pos.x*2.8+5.0, pos.y*2.8-3.0, t*0.85)) * 0.4;
      float midMask = 0.55 + 0.45 * snoise(vec3(pos.x*0.4, pos.y*0.4, t*0.18));
      float midDisp = midN * uMid * 0.55 * midMask * K;

      float trebleJ = snoise(vec3(pos.x*6.5, pos.y*6.5, t*3.5 + aRand*4.0)) * uTreble * 0.18 * K;
      float bassBreath = snoise(vec3(pos.x*0.35, pos.y*0.35, t*0.4)) * uBass * 0.42 * K;

      float depthZ = (depthVal - 0.5) * uAiBoost * uDepth * 1.40 * uHasDepth;

      pos.z = rippleZ * 1.30 + midDisp + trebleJ + bassBreath + depthZ;
    }
    // 其他预设...
    else {
      pos = position;
    }

    // 应用进入动画（从当前位置开始）
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float depthSize = 36.0 / max(0.5, -mvPos.z);
    float audioBoost = 1.0 + maxRippleAmp * 0.7 + uBeat * 0.30 + uBurstAmt * 0.5;
    float sz = clamp(depthSize * audioBoost, 1.05, 4.95);
    gl_PointSize = sz * uPixel * uPointScale * uBloomSize;
    gl_Position = projectionMatrix * mvPos;
  }
`;
