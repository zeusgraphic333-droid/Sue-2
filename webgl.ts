import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// ==========================================
// SHADER 1: THE LIQUID SILK 3D TUNNEL (Act 1)
// ==========================================
const tunnelVertexShader = `
uniform float u_time;
varying vec2 vUv;
varying vec3 vPosition;
varying float vNoise;

// --- fBm & Noise Math ---
float random (in vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
}
float noise (in vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    vec2 u = f*f*(3.0-2.0*f);
    return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float fbm(in vec2 st) {
    float value = 0.0;
    float amplitude = 0.5;
    vec2 shift = vec2(100.0);
    mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.50));
    for (int i = 0; i < 5; ++i) {
        value += amplitude * noise(st);
        st = rot * st * 2.0 + shift;
        amplitude *= 0.5;
    }
    return value;
}

void main() {
    vUv = uv;
    vec3 pos = position;
    
    // Cylindrical Coordinate Mapping: angle around Z axis
    float angle = atan(pos.y, pos.x);
    
    // Generate organic undulating ridges moving down the tunnel
    // Mix angle and z-axis depth with u_time
    float n = fbm(vec2(angle * 8.0, pos.z * 0.02 - u_time * 0.4));
    vNoise = n;
    
    // Displace vertices along the tunnel's radial normals
    vec2 normalDir = normalize(pos.xy);
    pos.xy += normalDir.xy * n * 6.0; // Push ridges inward/outward
    
    vPosition = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPosition, 1.0);
}
`;

const tunnelFragmentShader = `
uniform float u_scrollProgress;
varying vec2 vUv;
varying vec3 vPosition;
varying float vNoise;

void main() {
    // Cinematic Chiaroscuro Palette
    vec3 cyan = vec3(0.0, 1.0, 1.0); // Vivid Aqua-blue
    vec3 darkBlue = vec3(0.0, 0.15, 0.4);
    vec3 black = vec3(0.01, 0.01, 0.02);
    
    // Map the noise displacement to colors (peaks are bright cyan, valleys are black)
    float mixVal = smoothstep(-0.2, 1.2, vNoise);
    vec3 color = mix(black, darkBlue, mixVal);
    color = mix(color, cyan, smoothstep(0.6, 1.0, vNoise) * 1.5);
    
    // Introduce harsh black veins along the ridges
    float veins = smoothstep(0.5, 0.55, vNoise) - smoothstep(0.55, 0.6, vNoise);
    color = mix(color, vec3(0.0), veins * 0.9);

    // Fade properties
    // The tunnel fades into the distance of the eye
    float distFade = smoothstep(500.0, 2000.0, -vPosition.z);
    distFade = 1.0 - distFade;
    
    // The Event Horizon Transition: Tunnel walls dissolve into pure black
    // as scroll progress approaches 0.55
    float eventHorizonFade = 1.0 - smoothstep(0.40, 0.55, u_scrollProgress);
    
    gl_FragColor = vec4(color * distFade * eventHorizonFade, 1.0);
}
`;

// ==========================================
// SHADER 2: THE NEBULA (Act 2)
// ==========================================
const particleVertexShader = `
uniform float u_time;
uniform float u_audioPulse;
uniform float u_scrollProgress;
attribute float a_random;

varying float vAlpha;
varying vec3 vColor;

void main() {
    vec3 pos = position;

    // The whole universe flies slowly past the camera
    pos.z += u_time * 150.0;
    
    // Loop the particles boundlessly over the huge 4000.0 z-volume
    pos.z = fract((pos.z + 4000.0) / 4000.0) * -4000.0;

    // --- Audio-Reactive Synesthesia ---
    // Burst particles outwards on bass hits
    vec2 dir = normalize(pos.xy);
    pos.xy += dir * u_audioPulse * a_random * 120.0;

    vec4 mvPosition = viewMatrix * modelMatrix * vec4(pos, 1.0);
    
    // Size attenuation (scale particles based on pulse and distance)
    float zDist = max(-mvPosition.z, 0.1);
    gl_PointSize = (3.0 + u_audioPulse * 40.0) * (500.0 / zDist) * a_random;
    gl_Position = projectionMatrix * mvPosition;

    // --- Colors & Alpha ---
    vec3 aqua = vec3(0.0, 1.0, 1.0); // #00FFFF
    vec3 indigo = vec3(0.1, 0.0, 0.4);
    
    // Closer items are aqua, further shift to indigo
    float zMix = smoothstep(-500.0, -3500.0, pos.z);
    vColor = mix(aqua, indigo, zMix + a_random * 0.3 - u_audioPulse * 0.2);

    // Scrollytelling Visibility: Invisible before the dive phase (0.55)
    float scrollFade = smoothstep(0.55, 0.70, u_scrollProgress);
    
    // Fade out near the camera clip planes to avoid popping
    float cameraNearFade = smoothstep(10.0, 100.0, zDist);

    // Final glow alpha driven heavily by the bass pulse
    vAlpha = scrollFade * cameraNearFade * (0.1 + u_audioPulse * 2.0);
}
`;

const particleFragmentShader = `
varying float vAlpha;
varying vec3 vColor;

void main() {
    if (vAlpha <= 0.01) discard;

    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;
    
    // Ethereal circular soft glow
    float glow = smoothstep(0.5, 0.1, dist);

    vec3 finalColor = vColor;
    
    // We do not clamp here; UnrealBloomPass will pick up values > 1.0 for massive glows
    gl_FragColor = vec4(finalColor, glow * vAlpha);
}
`;

// ==========================================
// SHADER 3: CUSTOM CINEMATIC POST-PROCESSING
// ==========================================
const cinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    u_time: { value: 0.0 },
    amount: { value: 0.008 } // Intensity of Chromatic Aberration
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float u_time;
    uniform float amount;
    varying vec2 vUv;

    // Fast PRNG for film grain
    float rand(vec2 co) {
        return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
    }

    void main() {
        vec2 center = vUv - 0.5;
        float distSq = dot(center, center); 
        
        // Chromatic Aberration becomes stronger at the edges (lens distortion)
        float caShift = amount * distSq * 2.0;

        float r = texture2D(tDiffuse, vUv + center * caShift).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - center * caShift).b;
        vec3 col = vec3(r, g, b);

        // Subtle Film Grain noise
        col += (rand(vUv * (u_time + 1.0)) - 0.5) * 0.05;

        // Cinematic Vignette (darken edges)
        col *= 1.0 - distSq * 1.5;

        gl_FragColor = vec4(col, 1.0);
    }
  `
};

// ==========================================
// MAIN WEBGL EXPORT
// ==========================================
export function initWebGL(canvas: HTMLCanvasElement) {
  // 1. Renderer Setup (No Anti-aliasing required as we post-process, but allowed)
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 1.0); // Absolute Pitch Black Void

  // 2. Camera & Scene Setup
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.0008); // Add deep atmospheric fade
  
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 5000);
  camera.position.set(0, 0, 0);

  // 3. Act 1: The Liquid Silk Tunnel 
  const tunnelGeo = new THREE.CylinderGeometry(15, 15, 3000, 64, 150, true);
  tunnelGeo.rotateX(Math.PI / 2); // Lay it flat along the Z-axis
  tunnelGeo.translate(0, 0, -1500); // Start at Z=0, end at Z=-3000
  
  const tunnelUniforms = {
    u_time: { value: 0.0 },
    u_scrollProgress: { value: 0.0 },
  };
  const tunnelMat = new THREE.ShaderMaterial({
    vertexShader: tunnelVertexShader,
    fragmentShader: tunnelFragmentShader,
    uniforms: tunnelUniforms,
    side: THREE.BackSide, // We are flying *inside* the tube
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  scene.add(tunnelMesh);

  // 4. Act 2: The Ethereal Nebula
  const count = 150000;
  const positions = new Float32Array(count * 3);
  const randoms = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Fill the deep cosmic volume (radius 10 to 1000, Z spans the whole 4000 units)
    const radius = 5.0 + Math.pow(Math.random(), 2.5) * 1000.0;
    const theta = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(theta) * radius;
    positions[i * 3 + 1] = Math.sin(theta) * radius;
    positions[i * 3 + 2] = -Math.random() * 4000.0; // Extends infinitely forward in looped math
    randoms[i] = Math.random();
  }

  const nebulaGeo = new THREE.BufferGeometry();
  nebulaGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  nebulaGeo.setAttribute('a_random', new THREE.BufferAttribute(randoms, 1));

  const nebulaUniforms = {
    u_time: { value: 0.0 },
    u_audioPulse: { value: 0.0 },
    u_scrollProgress: { value: 0.0 },
  };
  const nebulaMat = new THREE.ShaderMaterial({
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    uniforms: nebulaUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nebulaParticles = new THREE.Points(nebulaGeo, nebulaMat);
  scene.add(nebulaParticles);

  // 5. High-End Post-Processing
  const composer = new EffectComposer(renderer);
  
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Unreal Bloom for that intense bio-luminescent glow
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
  bloomPass.threshold = 0.15; // Only bright peaks glow
  bloomPass.strength = 1.3;
  bloomPass.radius = 0.6;
  composer.addPass(bloomPass);

  // Final Cinematic Shader (Chromatic Aberration + Grain + Vignette)
  const cinematicPass = new ShaderPass(cinematicShader);
  composer.addPass(cinematicPass);

  // 6. Audio Interface (WebAudio API)
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let dataArray: Uint8Array | null = null;
  let isAudioReady = false;

  const initAudio = async () => {
    if (isAudioReady) return;
    
    // Bypasses browser autoplay limits via exact user interaction gesture
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256; 
    dataArray = new Uint8Array(analyser.frequencyBinCount);

    try {
      const res = await fetch('/iris.mp3');
      if (!res.ok) throw new Error("Track not found");
      const arrayBuffer = await res.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      
      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      source.start();
    } catch (err) {
      console.warn("Could not find '/iris.mp3'. Initializing Procedural Drone Generator instead.");
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 55; 
      const lfo = audioCtx.createOscillator();
      lfo.frequency.value = 1.2; 
      const lfoGain = audioCtx.createGain();
      lfoGain.gain.value = 25;
      lfo.connect(osc.frequency);
      lfo.start();

      const gain = audioCtx.createGain();
      gain.gain.value = 0.5;
      osc.connect(gain);
      gain.connect(analyser);
      analyser.connect(audioCtx.destination); 
      osc.start();
    }

    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioReady = true;
  };

  // Bind to click/touch once
  window.addEventListener('click', initAudio, { once: true });
  window.addEventListener('touchstart', initAudio, { once: true });

  // 7. Input / Mouse Damping
  const targetMouse = new THREE.Vector2(0.0, 0.0);
  const currentMouse = new THREE.Vector2(0.0, 0.0);
  const onMouseMove = (event: MouseEvent) => {
    targetMouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    targetMouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  };
  window.addEventListener('mousemove', onMouseMove);

  // 8. Resize Management
  const onResize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    composer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // 9. Main Render Loop
  const clock = new THREE.Clock();
  let animationFrameId: number;
  let targetCamZ = 0;

  const render = () => {
    const time = clock.getElapsedTime();
    const scrollVal = window.customScrollProgress || 0;

    // A. Update Uniforms
    tunnelUniforms.u_time.value = time;
    tunnelUniforms.u_scrollProgress.value = scrollVal;
    
    nebulaUniforms.u_time.value = time;
    nebulaUniforms.u_scrollProgress.value = scrollVal;
    
    cinematicPass.uniforms.u_time.value = time;

    // B. Calculate Audio Pulse (Focus on Low End for massive bursts)
    if (isAudioReady && analyser && dataArray) {
      analyser.getByteFrequencyData(dataArray);
      let bassSum = 0;
      for (let i = 0; i < 10; i++) bassSum += dataArray[i];
      
      const pulse = (bassSum / 10) / 255.0;
      // Exponential curve for dramatic visual spikes
      nebulaUniforms.u_audioPulse.value = Math.pow(pulse, 2.0); 
    }

    // C. Damped Mouse Parallax 
    currentMouse.lerp(targetMouse, 0.05);

    // D. Cinematic Scrollytelling Camera Math
    // Between scroll 0.0 and 0.55, dive physically through the Z-axis of the tunnel
    if (scrollVal <= 0.55) {
      // Map 0 -> 0.55 to camera Z positions 0 -> -2800 (nearing tunnel end)
      targetCamZ = THREE.MathUtils.lerp(0, -2800, scrollVal / 0.55);
    } else {
      // After 0.55 (the transition/Event Horizon), keep coasting forward into the nebula
      const progression = (scrollVal - 0.55) / 0.45;
      targetCamZ = -2800 - progression * 800; // Drift deeper slowly
    }

    // Smoothly interpolate the camera's Z movement
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 0.08);

    // Add mouse influence for parallax head orientation inside the tunnel
    const panX = currentMouse.x * 2.5;
    const panY = currentMouse.y * 2.5;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, panX, 0.05);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, panY, 0.05);
    
    // Look gently ahead towards the vanishing point center
    camera.lookAt(0, 0, camera.position.z - 50);

    // E. Composite and Render
    composer.render();
    
    animationFrameId = requestAnimationFrame(render);
  };

  render();

  return () => {
    cancelAnimationFrame(animationFrameId);
    window.removeEventListener('click', initAudio);
    window.removeEventListener('touchstart', initAudio);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('resize', onResize);
    
    tunnelGeo.dispose();
    tunnelMat.dispose();
    nebulaGeo.dispose();
    nebulaMat.dispose();
    composer.dispose();
    renderer.dispose();
    if (audioCtx) audioCtx.close();
  };
}

