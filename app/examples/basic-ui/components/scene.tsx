"use client";

import { ContactShadows, Float, OrbitControls, Stage } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import { HTMLTexture, Mesh, type ShaderMaterial, type Texture } from "three";
import { InteractionManager } from "three/addons/interaction/InteractionManager.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { screenMaterial } from "./crt-effect";
import { createLiveScreen } from "./live-screen";

type ScreenMaterial = ShaderMaterial & { map: Texture | null };
const material = screenMaterial as ScreenMaterial;

const Mac = () => {
  const gltf = useLoader(GLTFLoader, "/mac.glb");
  const { gl, camera } = useThree();
  const screenRef = useRef<Mesh>(null);

  const interactions = useRef<{ update(): void } | null>(null);

  useEffect(() => {
    const element = document.getElementById("computer_screen");
    const screen = screenRef.current;
    if (!element || !screen) return;

    const modern = createLiveScreen(gl, element, screen, camera);
    let texture: Texture;
    let dispose: () => void;

    if (modern) {
      texture = modern.texture;
      interactions.current = modern;
      dispose = modern.dispose;
    } else if ("texElementImage2D" in gl.getContext()) {
      const legacy = new InteractionManager();
      const originalParent = element.parentNode;
      const originalNext = element.nextSibling;
      const originalStyle = element.getAttribute("style");
      texture = new HTMLTexture(element);
      legacy.connect(gl, camera);
      legacy.add(screen);
      interactions.current = legacy;
      dispose = () => {
        legacy.disconnect();
        texture.dispose();
        if (element.parentNode === gl.domElement && originalParent) {
          originalParent.insertBefore(
            element,
            originalNext?.parentNode === originalParent ? originalNext : null,
          );
        }
        if (originalStyle === null) element.removeAttribute("style");
        else element.setAttribute("style", originalStyle);
      };
    } else {
      // No HTML-in-Canvas support: keep the plain DOM demo above the 3D scene.
      element.classList.add("mac-screen-fallback");
      return () => element.classList.remove("mac-screen-fallback");
    }

    material.uniforms.map.value = texture;
    material.map = texture;
    window.dispatchEvent(new Event("mac-canvas-ready"));

    return () => {
      interactions.current = null;
      material.uniforms.map.value = null;
      material.map = null;
      dispose();
    };
  }, [gl, camera]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    interactions.current?.update();
  });

  return (
    <Float speed={2} rotationIntensity={0.1} floatIntensity={0.05}>
      <primitive object={gltf.scene} />
      <mesh
        ref={screenRef}
        position={[0, 0.102, 0.183]}
        rotation={[(-Math.PI / 180) * 6.5, 0, 0]}
        material={material}
      >
        <planeGeometry args={[562 * 0.00062, 408 * 0.00062]} />
      </mesh>
    </Float>
  );
};

export const Scene = () => (
  <main className="fixed inset-0 h-svh">
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true }}
      camera={{ position: [0.02, 0.01, 0.05], fov: 24, near: 0.1, far: 100 }}
    >
      <Suspense fallback={null}>
        <Stage
          intensity={0.5}
          environment="forest"
          shadows={false}
          adjustCamera={false}
        >
          <Mac />
        </Stage>
      </Suspense>

      <ContactShadows
        position={[0, -0.35, 0]}
        opacity={0.5}
        blur={2}
        far={4}
        resolution={128}
      />

      <OrbitControls
        enableDamping
        enablePan={false}
        minDistance={2}
        maxDistance={8}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 2}
      />
    </Canvas>
  </main>
);
