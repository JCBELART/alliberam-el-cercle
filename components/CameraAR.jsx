'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * ExperiÃ¨ncia AR "instant tracking" com MyWebAR:
 * - Obre la cÃ mera real del mÃ²bil (getUserMedia, no WebXR).
 * - Superposa un canvas 3D transparent amb l'ampolla.
 * - En tocar qualsevol punt del terra, l'ampolla apareix allÃ  i gira.
 * - Arrossegar = moure l'ampolla pel terra Â· pinch = escalar.
 *
 * El model que es carrega Ã©s el GLB netejat de /public/models/ampolla_cercle.glb
 * (nomÃ©s ampolla, sense animaciÃ³): aquÃ­ l'escalem a 1,725 m i li donem el gir.
 */
export default function CameraAR({
  modelUrl = '/models/ampolla_cercle.glb',
  initialStream = null,
  onCameraError,
  onFirstPlace,
  isAudioPlaying = false,
}) {
  const videoRef = useRef(null);
  const mountRef = useRef(null);
  const retryRef = useRef(null);
  const audioPlayingRef = useRef(isAudioPlaying);
  const [cameraError, setCameraError] = useState(null);
  const [orientationReady, setOrientationReady] = useState(false);
  const [showOrientationPrompt, setShowOrientationPrompt] = useState(false);

  useEffect(() => {
    audioPlayingRef.current = isAudioPlaying;
  }, [isAudioPlaying]);

  // iOS no dona accÃ©s al giroscopi sense un toc de l'usuari: aquest botÃ³ el demana.
  const enableMotion = async () => {
    try {
      const DOE = typeof window !== 'undefined' ? window.DeviceOrientationEvent : null;
      if (DOE && typeof DOE.requestPermission === 'function') {
        const result = await DOE.requestPermission();
        if (result !== 'granted') {
          setShowOrientationPrompt(false);
          return;
        }
      }
      setShowOrientationPrompt(false);
    } catch {
      setShowOrientationPrompt(false);
    }
  };

  useEffect(() => {
    let disposed = false;
    let renderer = null;
    let scene = null;
    let camera = null;
    let placed = null;
    let light = null;
    let stream = null;
    let raf = null;

    const pointers = new Map();
    let down = null;
    let pinchStart = null;
    let userScale = 1;
    let appearT = 1;
    let spin = 0;
    let placedAnnounced = false;

    async function init() {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        if (disposed || !mountRef.current) return;

        const mount = mountRef.current;
        const width = mount.clientWidth || window.innerWidth;
        const height = mount.clientHeight || window.innerHeight;

        // ---------- renderer 3D transparent sobre el vÃ­deo ----------
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        // 2x de marge: prou resoluciÃ³ perquÃ¨ l'ampolla quedi nÃ­tida a la foto
        // sense carregar el rendiment (2,5x congelava equips amb WebGL per
        // programari i anava just en mÃ²bils modestos).
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.setClearColor(0x000000, 0);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.domElement.id = 'ar-canvas';
        renderer.domElement.style.cssText =
          'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
        mount.appendChild(renderer.domElement);

        // ---------- escena i cÃ mera ----------
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(58, width / height, 0.05, 80);
        camera.position.set(0, 1.45, 0);
        camera.lookAt(0, 0.55, -2.4);

        // ---------- orientaciÃ³ del mÃ²bil (giroscopi) ----------
        // Sense aixÃ² la botella "segueix" el mÃ²bil. Amb el giroscopi la cÃ mera
        // virtual gira igual que el telÃ¨fon i l'ampolla queda clavada a
        // l'habitaciÃ³ tot i que moguis el mÃ²bil.
        const quatTarget = new THREE.Quaternion();
        let hasOrientation = false;
        const zee = new THREE.Vector3(0, 0, 1);
        const euler = new THREE.Euler();
        const q0 = new THREE.Quaternion();
        const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

        const screenAngle = () => {
          if (
            typeof screen !== 'undefined' &&
            screen.orientation &&
            typeof screen.orientation.angle === 'number'
          ) {
            return THREE.MathUtils.degToRad(screen.orientation.angle);
          }
          if (typeof window.orientation === 'number') {
            return THREE.MathUtils.degToRad(window.orientation);
          }
          return 0;
        };

        const onDeviceOrientation = (event) => {
          if (event.alpha == null && event.beta == null && event.gamma == null) return;
          euler.set(
            THREE.MathUtils.degToRad(event.beta || 0),
            THREE.MathUtils.degToRad(event.alpha || 0),
            -THREE.MathUtils.degToRad(event.gamma || 0),
            'YXZ'
          );
          quatTarget.setFromEuler(euler);
          quatTarget.multiply(q1);
          quatTarget.multiply(q0.setFromAxisAngle(zee, -screenAngle()));
          hasOrientation = true;
          setOrientationReady(true);
        };

        const isAndroidDevice = /Android/i.test(navigator.userAgent || '');
        let gotAbsolute = false;
        const onDeviceOrientationWrapped = (event) => {
          if (isAndroidDevice) {
            // Android: preferir evento absoluto (menos deriva). Ignorar no-absoluto si ya hay absoluto.
            if (event.type === 'deviceorientationabsolute' || event.absolute === true) {
              gotAbsolute = true;
            } else if (gotAbsolute) {
              return;
            }
          }
          onDeviceOrientation(event);
        };
        window.addEventListener('deviceorientation', onDeviceOrientationWrapped, true);
        window.addEventListener('deviceorientationabsolute', onDeviceOrientationWrapped, true);

        // Si al cap d'una estona no arriba cap dada (iOS sense permÃ­s), oferim
        // un botÃ³ per activar el moviment amb un toc real de l'usuari.
        const orientationTimer = window.setTimeout(() => {
          if (disposed || hasOrientation) return;
          const isTouchDevice =
            typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
          if (
            isTouchDevice &&
            typeof window !== 'undefined' &&
            typeof window.DeviceOrientationEvent?.requestPermission === 'function'
          ) {
            setShowOrientationPrompt(true);
          }
        }, 1600);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.25));
        light = new THREE.DirectionalLight(0xfff2dd, 2.4);
        light.position.set(2.2, 4.6, 1.6);
        light.castShadow = true;
        light.shadow.mapSize.set(1024, 1024);
        light.shadow.camera.near = 0.5;
        light.shadow.camera.far = 14;
        light.shadow.camera.left = -3.5;
        light.shadow.camera.right = 3.5;
        light.shadow.camera.top = 3.5;
        light.shadow.camera.bottom = -3.5;
        light.shadow.bias = -0.0005;
        scene.add(light);
        scene.add(light.target);

        // ombra sobre el terra (transparent: nomÃ©s es veu l'ombra)
        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(40, 40),
          new THREE.ShadowMaterial({ opacity: 0.32 })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // ---------- cÃ rrega del GLB netejat ----------
        const loader = new GLTFLoader();
        const gltf = await new Promise((resolve, reject) =>
          loader.load(modelUrl, resolve, undefined, reject)
        );
        if (disposed) return;

        const root = gltf.scene;

        // Escalar a 1,725 m d'alÃ§ada real (1,5 m + 15%) i recolzar la base a y=0.
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const s = 1.725 / (size.y || 1);
        root.scale.setScalar(s);

        const box2 = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        box2.getCenter(center);
        root.position.x -= center.x;
        root.position.z -= center.z;
        root.position.y -= box2.min.y;

        root.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = false;
            if (o.material) o.material.side = THREE.FrontSide;
          }
        });

        placed = new THREE.Group();
        placed.add(root);
        placed.position.set(0, 0, -2.3);
        placed.visible = false;
        placed.scale.setScalar(0.001);
        scene.add(placed);

        const target = new THREE.Vector3();

        // ---------- cÃ mera real ----------
        const attachStream = async (s) => {
          stream = s;
          const v = videoRef.current;
          if (v) {
            v.srcObject = s;
            v.muted = true;
            v.playsInline = true;
            v.setAttribute('playsinline', '');
            await v.play().catch(() => {});
          }
          setCameraError(null);
        };

        const startCamera = async () => {
          try {
            if (
              stream &&
              stream.getVideoTracks().some((t) => t.readyState === 'live')
            ) {
              await attachStream(stream);
              return;
            }
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('getUserMedia no disponible');
            // IMPORTANT: deixem exactament la resoluciÃ³ de sempre (1920x1080).
            // Demanar el flux en vertical feia que molts mÃ²bils retallessin el
            // sensor i la cÃ mera es veiÃ©s amb zoom. La nitidesa de la foto es
            // millora al moment de capturar-la, no canviant el visor.
            const s = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: 'environment' },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
            });
            if (disposed) {
              s.getTracks().forEach((t) => t.stop());
              return;
            }
            await attachStream(s);
          } catch (err) {
            console.warn('CÃ mera no disponible:', err);
            const msg =
              "No s'ha pogut obrir la cÃ mera. Dona permÃ­s de cÃ mera al navegador (Chrome/Safari) i torna-ho a provar.";
            setCameraError(msg);
            if (onCameraError) onCameraError(msg);
          }
        };
        retryRef.current = startCamera;

        // Si la pÃ gina ja ha demanat la cÃ mera dins del clic (iOS ho exigeix),
        // reutilitzem aquest stream en lloc de tornar a demanar permÃ­s.
        if (
          initialStream &&
          initialStream.getVideoTracks().some((t) => t.readyState === 'live')
        ) {
          await attachStream(initialStream);
        } else {
          await startCamera();
        }

        // ---------- interacciÃ³: tocar el terra ----------
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const ray = new THREE.Raycaster();
        const ndc = new THREE.Vector2();

        function floorPoint(clientX, clientY, out) {
          const rect = renderer.domElement.getBoundingClientRect();
          ndc.set(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
          );
          camera.updateMatrixWorld();
          ray.setFromCamera(ndc, camera);
          return ray.ray.intersectPlane(plane, out);
        }

        function moveTo(x, z) {
          placed.position.set(x, 0, z);
          if (light) {
            light.target.position.copy(placed.position);
            light.target.updateMatrixWorld();
            light.position.set(x + 2.2, 4.6, z + 1.6);
          }
        }

        function placeAt(clientX, clientY) {
          if (!placed) return;
          let placedOk = false;

          if (floorPoint(clientX, clientY, target)) {
            // no deixar l'ampolla ni darrere la cÃ mera ni massa lluny
            const dist = Math.hypot(
              target.x - camera.position.x,
              target.z - camera.position.z
            );
            if (dist > 0.25 && dist < 8) {
              moveTo(target.x, target.z);
              placedOk = true;
            }
          }

          if (!placedOk) {
            // Si el raig no toca el terra (mÃ²bil apuntant a l'horitzÃ³),
            // la posem a 2 m cap endavant perquÃ¨ no quedi penjada.
            const dir = new THREE.Vector3();
            camera.getWorldDirection(dir);
            dir.y = 0;
            if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
            dir.normalize().multiplyScalar(2);
            moveTo(dir.x, dir.z);
          }

          if (!placed.visible) {
            placed.visible = true;
            appearT = 0;
            // Primer toc: aquÃ­ arrenquen la veu en off i la mÃºsica.
            if (!placedAnnounced && onFirstPlace) {
              placedAnnounced = true;
              onFirstPlace();
            }
          }
        }

        const onPointerDown = (e) => {
          renderer.domElement.setPointerCapture?.(e.pointerId);
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.size === 1) down = { x: e.clientX, y: e.clientY, moved: false };
          if (pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: userScale };
          }
        };

        const onPointerMove = (e) => {
          if (!pointers.has(e.pointerId)) return;
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

          if (pointers.size === 2 && pinchStart) {
            const [a, b] = [...pointers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            userScale = Math.min(2.5, Math.max(0.4, pinchStart.s * (d / pinchStart.d)));
            return;
          }
          if (pointers.size === 1 && down) {
            if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
            if (down.moved) placeAt(e.clientX, e.clientY);
          }
        };

        const onPointerUp = (e) => {
          const wasSingle = pointers.size === 1;
          pointers.delete(e.pointerId);
          if (pointers.size < 2) pinchStart = null;
          if (wasSingle && down && !down.moved) {
            placeAt(e.clientX, e.clientY);
          }
          if (pointers.size === 0) down = null;
        };

        renderer.domElement.addEventListener('pointerdown', onPointerDown);
        renderer.domElement.addEventListener('pointermove', onPointerMove);
        renderer.domElement.addEventListener('pointerup', onPointerUp);
        renderer.domElement.addEventListener('pointercancel', onPointerUp);

        // ---------- bucle ----------
        let lastTime = performance.now();
        const loop = () => {
          if (disposed) return;
          const now = performance.now();
          const dt = Math.min((now - lastTime) / 1000, 0.05);
          lastTime = now;
          // Ancla la escena a la orientacion del movil (la botella se queda en el sitio).
          if (hasOrientation) {
            const follow = 1 - Math.exp(-dt * 12);
            camera.quaternion.slerp(quatTarget, follow);
          }



          if (placed && placed.visible) {
            // Rotacion desactivada: la botella se queda quieta.
            if (isAndroidDevice) {
              // Android: etiqueta siempre de frente a la camara.
              const dx = camera.position.x - placed.position.x;
              const dz = camera.position.z - placed.position.z;
              placed.rotation.y = Math.atan2(dx, dz);
            } else {
              placed.rotation.y = spin;
            }

            if (appearT < 1) {
              appearT = Math.min(1, appearT + dt / 0.45);
              const ease = 1 - Math.pow(1 - appearT, 3);
              placed.scale.setScalar(userScale * Math.max(0.001, ease));
            } else {
              placed.scale.setScalar(userScale);
            }
          }

          renderer.render(scene, camera);
        };
        renderer.setAnimationLoop(loop);

        // ---------- resize ----------
        const onResize = () => {
          if (!mount || !renderer || !camera) return;
          const w = mount.clientWidth || window.innerWidth;
          const h = mount.clientHeight || window.innerHeight;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);

        return () => {
          window.clearTimeout(orientationTimer);
          window.removeEventListener('deviceorientation', onDeviceOrientationWrapped, true);
          window.removeEventListener('deviceorientationabsolute', onDeviceOrientationWrapped, true);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('orientationchange', onResize);
        };
      } catch (err) {
        console.error('Error inicialitzant CameraAR:', err);
        setCameraError(
          "No s'ha pogut inicialitzar la vista AR. Comprova la connexiÃ³ i torna-ho a provar."
        );
      }
    }

    const cleanupPromise = init();

    return () => {
      disposed = true;
      if (cleanupPromise && typeof cleanupPromise.then === 'function') {
        cleanupPromise.then((fn) => {
          if (typeof fn === 'function') fn();
        });
      }
      try {
        if (stream) stream.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      try {
        if (renderer) {
          renderer.setAnimationLoop(null);
          renderer.dispose();
          if (renderer.domElement?.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
        }
      } catch {
        /* ignore */
      }
    };
  }, [modelUrl, initialStream, onCameraError, onFirstPlace]);

  return (
    <div ref={mountRef} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {/* CÃ mera real del mÃ²bil */}
      <video
        id="cam-video"
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          background: '#000000',
        }}
      />

      {showOrientationPrompt && !orientationReady ? (
        <button
          type="button"
          onClick={enableMotion}
          style={{
            position: 'absolute',
            top: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 30,
            padding: '10px 18px',
            borderRadius: 999,
            border: '1px solid rgba(212, 175, 55, 0.6)',
            background: 'rgba(0, 0, 0, 0.72)',
            color: '#f5d98b',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 1,
            textTransform: 'uppercase',
            cursor: 'pointer',
          }}
        >
          Activar moviment
        </button>
      ) : null}

      {cameraError ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 28px',
            textAlign: 'center',
            color: '#f5f5f5',
            fontSize: 14,
            lineHeight: 1.6,
            background: 'rgba(0,0,0,0.55)',
          }}
        >
          <p style={{ margin: 0, maxWidth: 340 }}>{cameraError}</p>
          <button
            type="button"
            onClick={() => retryRef.current?.()}
            style={{
              minHeight: 48,
              padding: '12px 26px',
              borderRadius: 999,
              border: 'none',
              background: 'linear-gradient(135deg, #d4af37, #b8860b)',
              color: '#111111',
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: 1,
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            Tornar a provar la cÃ mera
          </button>
        </div>
      ) : null}
    </div>
  );
}
