// Eight deliberately chosen three-color ramps, plus ink and paper.
// These are display-space (sRGB) colors; the final shader never leaves this palette.
export const SPRITE_PALETTE = [
  '#30303b', '#727174', '#b7b5b0', // neutral / beard
  '#ae915c', '#dfca88', '#f4e4b3', // cream / yellow
  '#b86d4b', '#e9a272', '#ffd3a1', // skin / peach
  '#722c38', '#b94040', '#ed7052', // red
  '#57362b', '#985d32', '#cd914d', // brown
  '#293e60', '#3c6d9f', '#80b0c9', // blue
  '#344d3c', '#69895d', '#b0c77d', // green
  '#483650', '#81628d', '#be9caf', // purple
  '#1b1c28', '#fff1d2',
] as const;

export interface PixelArtSettings {
  paletteSize: number;
  saturation: number;
  warmth: number;
  simplify: number;
  shadeBands: number;
  ink: number;
}

export const PIXEL_ART_DEFAULTS: PixelArtSettings = { paletteSize: 26, saturation: 1, warmth: 0, simplify: 0.75, shadeBands: 3, ink: 0.65 };

/** Deterministic palette reduction keeps ink and paper, then adds distinct colors. */
export function buildPalette(size = 26, saturation = 1, warmth = 0) {
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const adjusted = SPRITE_PALETTE.map(hex => {
    const c = rgb(hex), gray = c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    return '#' + c.map((v, i) => Math.round(Math.max(0, Math.min(255,
      gray + (v - gray) * saturation + warmth * [24, 4, -24][i]
    ))).toString(16).padStart(2, '0')).join('');
  });
  const candidates = [...new Set(adjusted)];
  const distance = (a: string, b: string) => {
    const x = rgb(a), y = rgb(b);
    return x.reduce((sum, v, i) => sum + (v - y[i]) ** 2 * [.2126, .7152, .0722][i], 0);
  };
  const chosen = [...new Set([adjusted[24], adjusted[25]])];
  const count = Math.max(2, Math.min(26, Math.round(size)));
  while (chosen.length < Math.min(count, candidates.length)) {
    const remaining = candidates.filter(c => !chosen.includes(c));
    remaining.sort((a, b) => Math.min(...chosen.map(c => distance(b, c))) - Math.min(...chosen.map(c => distance(a, c))));
    chosen.push(remaining[0]);
  }
  const palette = count >= candidates.length ? candidates : chosen;
  const mapped = adjusted.map(c => palette.reduce((best, next) => distance(c, next) < distance(c, best) ? next : best));
  return { palette, mapped };
}

/** Export invariant: every art pixel is fully transparent or an exact palette color. */
export function validateArtPixels(pixels: Uint8Array, palette: readonly string[] = SPRITE_PALETTE): void {
  const allowedColors = new Set(palette.map(hex => parseInt(hex.slice(1), 16)));
  if (pixels.length % 4 !== 0) throw new Error('Incomplete RGBA pixel buffer.');
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 0) continue;
    if (alpha !== 255) throw new Error('Sprite pixels must have binary transparency.');
    const color = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
    if (!allowedColors.has(color)) throw new Error('A rendered sprite pixel falls outside the selected palette.');
  }
}

export const pixelArtFragment = /* glsl */`
  precision highp float;
  uniform sampler2D source, geometry, depth;
  uniform vec3 colors[26], mappedColors[26];
  uniform float resolution, exposure, simplify, shadeBands, ink, depthScale;
  uniform bool outline;
  varying vec2 uv0;

  vec4 albedo(vec2 uv) {
    if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return vec4(0.);
    vec4 c=texture2D(source,uv);
    vec3 lin=clamp(c.rgb*exposure,0.,1.);
    c.rgb=mix(lin*12.92,1.055*pow(lin,vec3(1./2.4))-.055,step(vec3(.0031308),lin));
    return c;
  }

  // Oklab helps keep color-family boundaries perceptually meaningful.
  vec3 lab(vec3 c) {
    vec3 lin=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
    vec3 lms=pow(max(vec3(
      dot(lin,vec3(.4122214708,.5363325363,.0514459929)),
      dot(lin,vec3(.2119034982,.6806995451,.1073969566)),
      dot(lin,vec3(.0883024619,.2817188376,.6299787005))),vec3(0.)),vec3(1./3.));
    return vec3(dot(lms,vec3(.2104542553,.793617785,-.0040720468)),
                dot(lms,vec3(1.9779984951,-2.428592205,.4505937099)),
                dot(lms,vec3(.0259040371,.7827717662,-.808675766)));
  }
  float artLuminance(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }

  void main() {
    vec2 uv=(floor(uv0*resolution)+.5)/resolution;
    float stepSize=1./resolution;
    vec4 center=albedo(uv);
    if(center.a<.5) {
      float edge=0.;
      if(outline) {
        edge=max(max(albedo(uv+vec2(stepSize,0.)).a,albedo(uv-vec2(stepSize,0.)).a),
                 max(albedo(uv+vec2(0.,stepSize)).a,albedo(uv-vec2(0.,stepSize)).a));
      }
      gl_FragColor=edge>.5?vec4(mappedColors[24],1.):vec4(0.); return;
    }

    float z=texture2D(depth,uv).r;
    vec3 normal=normalize(texture2D(geometry,uv).rgb*2.-1.);
    vec3 sum=center.rgb*2.; float weightSum=2.;
    vec3 normalSum=normal*2.;
    // Edge-aware smoothing groups nearby texture colors without bleeding through
    // the silhouette or from a foreground hand into the body behind it.
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      if(x==0 && y==0) continue;
      vec2 q=uv+vec2(float(x),float(y))*stepSize;
      vec4 neighbor=albedo(q);
      float dz=abs(texture2D(depth,q).r-z)*depthScale;
      if(neighbor.a>.5 && dz<.08) {
        vec3 diff=neighbor.rgb-center.rgb;
        float weight=exp(-dot(diff,diff)*20.);
        sum+=neighbor.rgb*weight; weightSum+=weight;
        normalSum+=normalize(texture2D(geometry,q).rgb*2.-1.)*weight;
      }
    }
    vec3 col=mix(center.rgb,sum/weightSum,simplify);
    vec3 n=normalize(mix(normal,normalize(normalSum),simplify));
    float lum=artLuminance(col);
    vec3 sampleLab=lab(col);
    int family=0; float best=100.;
    for(int ramp=0;ramp<8;ramp++) {
      for(int shade=0;shade<3;shade++) {
        vec3 d=sampleLab-lab(colors[ramp*3+shade]);
        // Prioritize hue over baked brightness, retaining sensible dark colors.
        float distance=d.x*d.x*.38+d.y*d.y+d.z*d.z;
        if(distance<best) { best=distance; family=ramp; }
      }
    }
    // Keep neutral beards/metal gray, and distinguish peach skin from saturated
    // orange-brown leather. Pure nearest-color matching can swap those ramps.
    float high=max(col.r,max(col.g,col.b));
    float low=min(col.r,min(col.g,col.b));
    float saturation=(high-low)/max(high,.001);
    if(saturation<.19 || length(sampleLab.yz)<.025) family=0;
    else if(col.r>col.g && col.g>col.b && col.g/col.r>.42 && col.g/col.r<.86) {
      family=(lum>.48 && col.b/col.r>.42)?2:4;
    }

    // View-relative art light: a stable upper-left light as the camera moves.
    float light=dot(n,normalize(vec3(-.45,.7,.8)));
    float baked=lum-artLuminance(colors[family*3+1]);
    light+=baked*(1.-simplify)*1.8;
    int band=light<.22?0:1;
    if(shadeBands>2.5 && light>.78) band=2;
    vec3 result=mappedColors[family*3+band];
    // Retain near-black eyes and near-white highlights as meaningful small marks.
    if(lum<.105) result=mappedColors[24];
    if(lum>.91 && length(sampleLab.yz)<.04) result=mappedColors[25];

    // Selective internal lines on the farther side of a depth discontinuity.
    // Strong geometry creases also qualify; soft curvature does not.
    if(ink>0.) {
      float edge=0.;
      for(int i=0;i<4;i++) {
        vec2 d=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
        vec2 q=uv+d*stepSize;
        if(albedo(q).a>.5) {
          float gap=(z-texture2D(depth,q).r)*depthScale;
          vec3 other=normalize(texture2D(geometry,q).rgb*2.-1.);
          float threshold=mix(.11,.022,ink);
          if(gap>threshold || (dot(normal,other)<mix(-.25,.25,ink) && gap>0.002)) edge=1.;
        }
      }
      if(edge>.5) result=mappedColors[family*3];
    }
    gl_FragColor=vec4(result,1.);
  }
`;
