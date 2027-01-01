precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
uniform sampler2D paint, surface, depthMap, windowPaint;
uniform bool windowOpen, moving;
uniform int selected;
uniform float ratio, darkBacking;
uniform vec2 invSize;
uniform vec3 motionCrop;

float matches(ivec2 pixel) {
  ivec2 edge = textureSize(surface, 0) - ivec2(1);
  pixel = clamp(pixel, ivec2(0), edge);
  if (windowOpen) return step(.5, texelFetch(windowPaint, pixel, 0).a);
  int id = int(round(texelFetch(surface, pixel, 0).a * 255.)) - 1;
  return id == selected ? 1. : 0.;
}

float border(ivec2 p, float radius) {
  int r = max(1, int(round(radius)));
  int s = max(1, int(round(radius * .707)));
  ivec2 a = ivec2(r,0), b = ivec2(s,s), c = ivec2(-s,s);
  float inside = matches(p+a) + matches(p-a) + matches(p+a.yx) + matches(p-a.yx)
               + matches(p+b) + matches(p-b) + matches(p+c) + matches(p-c);
  return 1. - smoothstep(4., 8., inside);
}

// Directional edge-span anti-aliasing (no subpixel box blur): reconstructs
// smooth diagonal silhouettes, tissue interfaces and fine vessels while
// keeping interior shading completely untouched.
vec4 edgeAA(sampler2D tex, ivec2 pixel, ivec2 edge, bool checkGeo) {
  vec4 cM = texelFetch(tex, pixel, 0);
  ivec2 pN = clamp(pixel + ivec2(0, 1), ivec2(0), edge);
  ivec2 pS = clamp(pixel + ivec2(0, -1), ivec2(0), edge);
  ivec2 pE = clamp(pixel + ivec2(1, 0), ivec2(0), edge);
  ivec2 pW = clamp(pixel + ivec2(-1, 0), ivec2(0), edge);
  vec4 cN = texelFetch(tex, pN, 0);
  vec4 cS = texelFetch(tex, pS, 0);
  vec4 cE = texelFetch(tex, pE, 0);
  vec4 cW = texelFetch(tex, pW, 0);

  vec4 dN = cN - cM, dS = cS - cM, dE = cE - cM, dW = cW - cM;
  float lN = dot(dN, dN), lS = dot(dS, dS), lE = dot(dE, dE), lW = dot(dW, dW);
  float maxSq = max(max(lN, lS), max(lE, lW));
  if (maxSq < 0.000144) return cM; // < 0.012 difference: imperceptible

  bool isEdge = maxSq >= 0.0036; // >= 0.06 RGBA contrast
  if (!isEdge && checkGeo) {
    float idM = texelFetch(surface, pixel, 0).a;
    isEdge = (idM != texelFetch(surface, pN, 0).a ||
              idM != texelFetch(surface, pS, 0).a ||
              idM != texelFetch(surface, pE, 0).a ||
              idM != texelFetch(surface, pW, 0).a);
  }
  if (!isEdge) return cM;

  vec4 bestD = lN == maxSq ? dN : lS == maxSq ? dS : lE == maxSq ? dE : dW;
  vec4 axis = bestD * inversesqrt(maxSq);

  float vN = dot(dN, axis), vS = dot(dS, axis), vE = dot(dE, axis), vW = dot(dW, axis);
  float vNW = dot(texelFetch(tex, clamp(pixel + ivec2(-1, 1), ivec2(0), edge), 0) - cM, axis);
  float vNE = dot(texelFetch(tex, clamp(pixel + ivec2(1, 1), ivec2(0), edge), 0) - cM, axis);
  float vSW = dot(texelFetch(tex, clamp(pixel + ivec2(-1, -1), ivec2(0), edge), 0) - cM, axis);
  float vSE = dot(texelFetch(tex, clamp(pixel + ivec2(1, -1), ivec2(0), edge), 0) - cM, axis);

  float edgeHorz = abs(vNW + vSW - 2.0 * vW) + 2.0 * abs(vN + vS) + abs(vNE + vSE - 2.0 * vE);
  float edgeVert = abs(vNW + vNE - 2.0 * vN) + 2.0 * abs(vW + vE) + abs(vSW + vSE - 2.0 * vS);
  bool isHorz = edgeHorz >= edgeVert;

  float v1 = isHorz ? vS : vW;
  float v2 = isHorz ? vN : vE;
  float g1 = abs(v1), g2 = abs(v2);
  bool is1Steeper = g1 >= g2;
  float gradScaled = 0.25 * max(g1, g2);
  if (gradScaled < 0.004) return cM;

  float stepLen = isHorz ? invSize.y : invSize.x;
  float vAvg;
  if (is1Steeper) {
    stepLen = -stepLen;
    vAvg = 0.5 * v1;
  } else {
    vAvg = 0.5 * v2;
  }

  vec2 baseUV = (vec2(pixel) + 0.5) * invSize;
  vec2 curUV = baseUV;
  if (isHorz) curUV.y += stepLen * 0.5;
  else curUV.x += stepLen * 0.5;
  vec2 off = isHorz ? vec2(invSize.x, 0.0) : vec2(0.0, invSize.y);

  vec2 uv1 = curUV - off;
  vec2 uv2 = curUV + off;
  float end1 = dot(texture(tex, uv1) - cM, axis) - vAvg;
  float end2 = dot(texture(tex, uv2) - cM, axis) - vAvg;
  bool done1 = abs(end1) >= gradScaled;
  bool done2 = abs(end2) >= gradScaled;

  const float stride[8] = float[8](1.0, 1.0, 1.5, 2.0, 2.0, 2.0, 4.0, 8.0);
  for (int i = 0; i < 8; i++) {
    if (done1 && done2) break;
    if (!done1) {
      uv1 -= off * stride[i];
      end1 = dot(texture(tex, uv1) - cM, axis) - vAvg;
      done1 = abs(end1) >= gradScaled;
    }
    if (!done2) {
      uv2 += off * stride[i];
      end2 = dot(texture(tex, uv2) - cM, axis) - vAvg;
      done2 = abs(end2) >= gradScaled;
    }
  }

  float dist1 = isHorz ? (baseUV.x - uv1.x) : (baseUV.y - uv1.y);
  float dist2 = isHorz ? (uv2.x - baseUV.x) : (uv2.y - baseUV.y);
  bool isDir1 = dist1 < dist2;
  float distMin = min(dist1, dist2);
  float spanLen = dist1 + dist2;
  bool goodSpan = ((isDir1 ? end1 : end2) < 0.0) != (0.0 < vAvg);
  float pxOff = goodSpan ? (0.5 - distMin / spanLen) : 0.0;
  if (pxOff <= 0.0) return cM;

  vec2 finalUV = baseUV;
  if (isHorz) finalUV.y += pxOff * stepLen;
  else finalUV.x += pxOff * stepLen;
  return texture(tex, finalUV);
}

void main(){
  ivec2 edge = textureSize(paint, 0) - ivec2(1);
  // A touch preview is linearly reconstructed at native canvas resolution.
  // Depth and selection remain nearest-neighbour samples of the same ray.
  vec2 sampleUV = motionCrop.xy + uv * motionCrop.z;
  ivec2 pixel = moving ? min(ivec2(sampleUV * vec2(edge + 1)), edge) : ivec2(gl_FragCoord.xy);
  vec4 color = moving ? texture(paint, sampleUV) : edgeAA(paint, pixel, edge, true);
  if (darkBacking > 0.5 && color.a > 0.0 && color.a < 0.999) {
    float a = color.a;
    color.rgb += vec3(0.835, 0.925, 1.0) * a * (1.0 - a);
    color.a = a * (2.0 - a);
  }
  gl_FragDepth = texelFetch(depthMap, pixel, 0).r;
  // No tint, exposure or outline is applied to any other tissue.
  if (selected < 0 || matches(pixel) < .5) {
    frag = color;
    return;
  }
  if (windowOpen) color = edgeAA(windowPaint, pixel, edge, false);
  // A warm inner keyline and a softer pearl reflection. Keep the centre
  // of even a very thin vein, nerve or artery in its own anatomical colour.
  bool fine = selected >= 4 && selected <= 6;
  float rim = border(pixel, (fine ? .65 : 1.1)*ratio);
  float shine = border(pixel, (fine ? 1.35 : 3.2)*ratio);
  vec3 pearl = vec3(1.,.982,.82)*color.a;
  vec3 honey = vec3(.965,.494,.165)*color.a;
  color.rgb += max(vec3(0.), vec3(1.,.88,.66)*color.a - color.rgb) * (fine ? .18 : .14);
  color.rgb = mix(color.rgb, pearl, shine*(fine ? .6 : .8));
  color.rgb = mix(color.rgb, fine ? pearl : honey, rim*(fine ? .35 : .87));
  frag = color;
}
