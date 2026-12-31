precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
uniform sampler2D paint, surface, depthMap;
uniform int selected;
uniform float ratio;

float matches(ivec2 pixel) {
  ivec2 edge = textureSize(surface, 0) - ivec2(1);
  int id = int(round(texelFetch(surface, clamp(pixel, ivec2(0), edge), 0).a * 255.)) - 1;
  return id == selected ? 1. : 0.;
}

void main(){
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec4 color = texelFetch(paint, pixel, 0);
  gl_FragDepth = texelFetch(depthMap, pixel, 0).r;
  if (selected < 0) {
    frag = color;
    return;
  }
  // Contour the visible tissue after volume compositing. Work in device pixels
  // so the outline has a consistent visual thickness while zooming.
  int r = max(1, int(round(1.25 * ratio)));
  int s = max(1, int(round(.9 * ratio)));
  ivec2 a = ivec2(r,0), b = ivec2(s,s), c = ivec2(-s,s);
  float center = matches(pixel);
  float neighbors = (matches(pixel+a) + matches(pixel-a) + matches(pixel+a.yx) + matches(pixel-a.yx)
                     + matches(pixel+b) + matches(pixel-b) + matches(pixel+c) + matches(pixel-c)) * .125;
  float edge = smoothstep(.03,.42,abs(neighbors-center));
  vec3 accent = vec3(.12,.48,1.);
  if (center > 0.) {
    // Keep the small arteries, veins and nerves red, blue and yellow.
    float fine = selected >= 4 ? 1. : 0.;
    color.rgb = mix(color.rgb, vec3(.36,.83,1.) * color.a, .22*(1.-fine));
    color.rgb = min(vec3(color.a), color.rgb*(1.06+.13*fine)+.035*color.a);
    color.rgb = mix(color.rgb, vec3(.81,.97,1.)*color.a, edge*(.67-.57*fine));
  } else {
    float lum = dot(color.rgb,vec3(.22,.7,.08));
    color.rgb = mix(color.rgb, vec3(lum)*vec3(.87,.92,1.),.31);
    color = mix(color,vec4(accent,1.),edge*.93);
  }
  frag = color;
}
