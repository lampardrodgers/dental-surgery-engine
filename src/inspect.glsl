precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
uniform sampler2D paint, surface, depthMap, windowPaint;
uniform bool windowOpen;
uniform int selected;
uniform float ratio;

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

void main(){
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec4 color = texelFetch(paint, pixel, 0);
  gl_FragDepth = texelFetch(depthMap, pixel, 0).r;
  // No tint, exposure or outline is applied to any other tissue.
  if (selected < 0 || matches(pixel) < .5) {
    frag = color;
    return;
  }
  if (windowOpen) color = texelFetch(windowPaint, pixel, 0);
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
