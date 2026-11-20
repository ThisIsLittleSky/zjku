import {chromium} from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage();
await page.goto('about:blank');
const info = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  if (!gl) return {ok: false};
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const sh = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(sh, 'attribute vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }');
  gl.compileShader(sh);
  const t0 = performance.now();
  const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS) || gl.getShaderInfoLog(sh);
  return {
    ok: true,
    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    parallel: !!gl.getExtension('KHR_parallel_shader_compile'),
    compileMs: Math.round(performance.now() - t0),
    status: String(ok).slice(0, 120),
  };
});
console.log(JSON.stringify(info));
await browser.close();
