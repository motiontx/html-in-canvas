"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Content } from "./components/content";
import { ShaderCanvas } from "./components/shader";

const subscribe = () => () => {};
const supportsDrawing = () =>
  "requestPaint" in HTMLCanvasElement.prototype &&
  "drawElementImage" in CanvasRenderingContext2D.prototype;

const GettingStarted = () => {
  const [effectMode, setEffectMode] = useState("Default");

  const supported = useSyncExternalStore(
    subscribe,
    supportsDrawing,
    () => false,
  );
  const canvasRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !content) return;

    canvas.onpaint = () => {
      ctx.reset();
      ctx.drawElementImage(content, 0, 0);
    };

    const observer = new ResizeObserver(([entry]) => {
      const size = entry.devicePixelContentBoxSize?.[0];
      canvas.width =
        size?.inlineSize ??
        Math.round(entry.contentRect.width * devicePixelRatio);
      canvas.height =
        size?.blockSize ??
        Math.round(entry.contentRect.height * devicePixelRatio);
      canvas.requestPaint();
    });
    observer.observe(canvas, { box: "device-pixel-content-box" });
    return () => {
      observer.disconnect();
      canvas.onpaint = null;
    };
  }, [supported]);

  if (!supported) {
    return <Content activeEffect={effectMode} onEffectChange={setEffectMode} />;
  }

  return (
    <>
      <canvas
        layoutsubtree="true"
        content="drawable"
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        id="source"
      >
        <div
          drawable=""
          ref={contentRef}
          id="content"
          className="relative flex h-svh w-full flex-col overflow-scroll"
        >
          <Content activeEffect={effectMode} onEffectChange={setEffectMode} />
        </div>
      </canvas>

      <ShaderCanvas mode={effectMode} />
    </>
  );
};

export default GettingStarted;
