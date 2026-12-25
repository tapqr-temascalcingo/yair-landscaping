/* Builds js/scene.js. Uses only the parts of three.js this site needs: no VR, shadow maps, environment maps or built-in materials */
import { build } from 'esbuild';
import { readFileSync } from 'fs';
const KEEP = ['common', 'logdepthbuf_pars_vertex', 'logdepthbuf_vertex', 'logdepthbuf_pars_fragment', 'logdepthbuf_fragment', 'tonemapping_pars_fragment', 'tonemapping_fragment', 'colorspace_pars_fragment', 'colorspace_fragment'];
const STUB = {
  'WebXRManager.js': 'export class WebXRManager{constructor(){this.enabled=false;this.isPresenting=false;this.cameraAutoUpdate=true}addEventListener(){}removeEventListener(){}dispose(){}setAnimationLoop(){}hasDepthSensing(){return false}getReferenceSpace(){return null}getEnvironmentBlendMode(){}getCamera(){}updateCamera(){}}',
  'WebGLShadowMap.js': 'export function WebGLShadowMap(){this.enabled=false;this.autoUpdate=false;this.needsUpdate=false;this.type=1;this.render=function(){}}',
  'WebGLCubeUVMaps.js': 'export function WebGLCubeUVMaps(){return{get:t=>t,dispose(){}}}',
  'WebGLCubeMaps.js': 'export function WebGLCubeMaps(){return{get:t=>t,dispose(){}}}',
};
const lean = { name: 'lean-three', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: new URL('./node_modules/three/src/Three.js', import.meta.url).pathname, sideEffects: false }));
  b.onLoad({ filter: /three\/src\/.*(WebXRManager|WebGLShadowMap|WebGLCubeUVMaps|WebGLCubeMaps)\.js$/ }, a => ({ contents: STUB[a.path.split('/').pop()] }));
  b.onLoad({ filter: /shaders\/Shader(Chunk|Lib)\/.*\.glsl\.js$/ }, a => { const n = a.path.split('/').pop().replace('.glsl.js', ''); if (KEEP.includes(n)) return; const src = readFileSync(a.path, 'utf8'); return { contents: [...src.matchAll(/export (default|const (\w+))/g)].map(m => m[2] ? `export const ${m[2]}='';` : `export default '';`).join('') }; });
} };
const r = await build({ entryPoints: ['src/scene.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', legalComments: 'none', banner: { js: 'window.early&&early();' }, /* first photo: ask for it before anything else runs */
  outfile: process.env.OUT || 'js/scene.js', plugins: [lean], metafile: true });
if (process.env.LIST) console.log(Object.entries(Object.values(r.metafile.outputs)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 26).map(([k, v]) => v.bytesInOutput + ' ' + k.split('/').slice(-2).join('/')).join('\n'));
