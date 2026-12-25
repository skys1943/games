// 著色器共用的安全運算。4x MSAA 會把 varying 外插到三角形外面，底數一變負 pow 就是 NaN，
// 進了浮點後製就成一塊黑。規定：src/view 的著色器不准直接寫 pow／sqrt／log／normalize／atan，
// smoothstep 只准用「小、大」兩個常數；其他情況一律走這裡（test/shader.test.mjs 會擋）。
export const SAFE = /* glsl */ `
float spow(float b, float e){ return pow(max(b, 1e-5), e); }
vec3 spow3(vec3 b, vec3 e){ return pow(max(b, vec3(1e-5)), e); }
float ssqrt(float v){ return sqrt(max(v, 0.0)); }
float ss(float a, float b, float x){ float q = clamp((x - a) / max(b - a, 1e-5), 0.0, 1.0); return q * q * (3.0 - 2.0 * q); }
float fall(float a, float b, float x){ return 1.0 - ss(a, b, x); }
vec3 nrm(vec3 v){ float l = dot(v, v); return l > 1e-10 ? v * inversesqrt(l) : vec3(0.0, 1.0, 0.0); }
vec2 nrm2(vec2 v){ float l = dot(v, v); return l > 1e-10 ? v * inversesqrt(l) : vec2(0.0, 1.0); }
float ang(vec2 v){ return abs(v.x) + abs(v.y) < 1e-6 ? 0.0 : atan(v.x, v.y); }
float ok1(float v){ return (v >= 0.0 && v < 1e4) ? v : 0.0; }
vec3 okc(vec3 c){ return vec3(ok1(c.r), ok1(c.g), ok1(c.b)); }
float oka(float a){ return (a >= 0.0) ? min(a, 1.0) : 0.0; }
`;
