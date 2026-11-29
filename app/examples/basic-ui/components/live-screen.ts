import {
  type Camera,
  HTMLTexture,
  LinearFilter,
  Matrix4,
  type Mesh,
  type WebGLRenderer,
} from "three";

type ElementImage = { close(): void };

type DrawableCanvas = HTMLCanvasElement & {
  requestPaint(): void;
  captureElementImage(element: HTMLElement): ElementImage;
  getElementImageDefaultSize(image: ElementImage): {
    width: number;
    height: number;
  };
  updateElementGeometry(
    element: HTMLElement,
    options: { canvasTransform: DOMMatrix },
  ): void;
  clearElementGeometry(element: HTMLElement): void;
};

type DrawableGL = WebGL2RenderingContext & {
  texElementSubImage2D(
    target: number,
    level: number,
    x: number,
    y: number,
    image: ElementImage,
  ): void;
};

export function createLiveScreen(
  renderer: WebGLRenderer,
  element: HTMLElement,
  screen: Mesh,
  camera: Camera,
) {
  const canvas = renderer.domElement as DrawableCanvas;
  const gl = renderer.getContext() as DrawableGL;
  if (
    typeof canvas.captureElementImage !== "function" ||
    typeof canvas.getElementImageDefaultSize !== "function" ||
    typeof canvas.updateElementGeometry !== "function" ||
    typeof gl.texElementSubImage2D !== "function"
  ) {
    return null;
  }

  const parent = element.parentNode;
  const next = element.nextSibling;
  if (!parent) return null;
  const originalStyle = element.getAttribute("style");
  canvas.setAttribute("content", "drawable");
  element.setAttribute("drawable", "");
  Object.assign(element.style, { position: "absolute", left: "0", top: "0" });

  // Three r184 owns the texture's lifetime, but its HTMLTexture uploader
  // only understands the old API. Upload from the same canvas on paint.
  const texture = new HTMLTexture(element);
  texture.minFilter = LinearFilter;
  canvas.appendChild(element);
  renderer.initTexture(texture);
  let textureHandle: WebGLTexture | null = null;
  let textureWidth = 0;
  let textureHeight = 0;

  const paint = () => {
    // Three r184 stores the native handle in its renderer-local properties.
    const { __webglTexture: handle } = renderer.properties.get(texture) as {
      __webglTexture?: WebGLTexture;
    };
    if (!handle) return;
    const image = canvas.captureElementImage(element);
    const previousTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const previousFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    try {
      const size = canvas.getElementImageDefaultSize(image);
      const width = Math.ceil(size.width);
      const height = Math.ceil(size.height);
      if (!width || !height) return;
      gl.bindTexture(gl.TEXTURE_2D, handle);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      if (
        handle !== textureHandle ||
        width !== textureWidth ||
        height !== textureHeight
      ) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          width,
          height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
        textureHandle = handle;
        textureWidth = width;
        textureHeight = height;
      }
      gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, image);
    } finally {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, previousFlip);
      gl.bindTexture(gl.TEXTURE_2D, previousTexture);
      image.close();
    }
  };
  canvas.addEventListener("paint", paint);
  canvas.requestPaint();

  const viewport = new Matrix4();
  const pixelsToScreen = new Matrix4();
  const projected = new Matrix4();
  screen.geometry.computeBoundingBox();
  const bounds = screen.geometry.boundingBox!;

  return {
    texture,
    update() {
      const { clientWidth, clientHeight } = canvas;
      const { offsetWidth, offsetHeight } = element;
      if (!clientWidth || !clientHeight || !offsetWidth || !offsetHeight)
        return;
      screen.updateWorldMatrix(true, false);
      camera.updateWorldMatrix(true, false);
      // Map CSS pixels to the screen plane, then project to canvas CSS pixels.
      pixelsToScreen.set(
        (bounds.max.x - bounds.min.x) / offsetWidth,
        0,
        0,
        bounds.min.x,
        0,
        (bounds.min.y - bounds.max.y) / offsetHeight,
        0,
        bounds.max.y,
        0,
        0,
        1,
        bounds.max.z,
        0,
        0,
        0,
        1,
      );
      viewport.set(
        clientWidth / 2,
        0,
        0,
        clientWidth / 2,
        0,
        -clientHeight / 2,
        0,
        clientHeight / 2,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      );
      projected
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(screen.matrixWorld)
        .multiply(pixelsToScreen)
        .premultiply(viewport);
      canvas.updateElementGeometry(element, {
        canvasTransform: new DOMMatrix(projected.elements),
      });
    },
    dispose() {
      canvas.removeEventListener("paint", paint);
      if (element.parentNode === canvas) {
        canvas.clearElementGeometry(element);
        parent.insertBefore(element, next?.parentNode === parent ? next : null);
      }
      canvas.removeAttribute("content");
      element.removeAttribute("drawable");
      if (originalStyle === null) element.removeAttribute("style");
      else element.setAttribute("style", originalStyle);
      texture.dispose();
    },
  };
}
