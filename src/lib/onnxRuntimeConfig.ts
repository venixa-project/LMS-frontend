const ORT_WASM_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
const ORT_SCRIPT_SRC = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.min.js';

let isConfigured = false;
let ortLoadPromise: Promise<boolean> | null = null;

/**
 * Dynamically loads ONNX Runtime Web only when proctoring/vision pages need it,
 * avoiding a render-blocking <script> in index.html on every route.
 */
export async function ensureOnnxRuntimeWeb(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if ((window as any).ort) return true;
  if (ortLoadPromise) return ortLoadPromise;

  ortLoadPromise = new Promise<boolean>((resolve) => {
    const scriptId = 'onnxruntime-web-script';
    const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (existingScript) {
      let checks = 0;
      const interval = setInterval(() => {
        checks++;
        if ((window as any).ort) {
          clearInterval(interval);
          resolve(true);
        } else if (checks > 80) {
          clearInterval(interval);
          resolve(false);
        }
      }, 50);
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = ORT_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).ort));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  }).finally(() => {
    ortLoadPromise = null;
  });

  return ortLoadPromise;
}

/**
 * Configures ONNX Runtime Web to run WASM compilation and inference in a
 * background Web Worker (`proxy = true`) so neural models never block the
 * browser's main UI thread.
 */
export function configureOnnxRuntime(ort: any): void {
  if (!ort?.env?.wasm || isConfigured) return;

  if (!ort.env.wasm.wasmPaths) {
    ort.env.wasm.wasmPaths = ORT_WASM_CDN_BASE;
  }

  // Run InferenceSession.create() and session.run() in a Web Worker proxy
  // to prevent "Page Unresponsive" freezes on the main thread.
  ort.env.wasm.proxy = true;

  // Multi-threaded WASM requires SharedArrayBuffer (COOP/COEP headers).
  // Clamp to 1 thread when not crossOriginIsolated to avoid worker spawn errors.
  if (typeof self !== 'undefined' && !self.crossOriginIsolated) {
    ort.env.wasm.numThreads = 1;
  }

  isConfigured = true;
}
