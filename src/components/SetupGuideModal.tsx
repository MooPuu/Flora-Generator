import React, { useState } from 'react';
import { BookOpenText, X, Cube, GameController, Code, Sparkle } from '@phosphor-icons/react';

type EngineTab = 'blender' | 'unity' | 'unreal' | 'godot' | 'threejs';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const SetupGuideModal: React.FC<SetupGuideModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<EngineTab>('blender');

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Asset Setup Guide">
      <div className="modal-card liquid-glass" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="brand-icon">
              <BookOpenText size={16} weight="duotone" />
            </div>
            <div>
              <div className="modal-title">Asset Integration &amp; Engine Setup Guide</div>
              <div className="modal-sub">How to use Flora Generator .GLB / .OBJ exports in 3D apps &amp; game engines</div>
            </div>
          </div>
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="Close guide">
            <X size={15} weight="duotone" />
          </button>
        </div>

        <div className="modal-tabs">
          <div className="glass-segmented">
            <button type="button" className={`glass-seg-btn ${tab === 'blender' ? 'active' : ''}`} onClick={() => setTab('blender')}>
              <Cube size={13} weight="duotone" /> Blender
            </button>
            <button type="button" className={`glass-seg-btn ${tab === 'unity' ? 'active' : ''}`} onClick={() => setTab('unity')}>
              <GameController size={13} weight="duotone" /> Unity
            </button>
            <button type="button" className={`glass-seg-btn ${tab === 'unreal' ? 'active' : ''}`} onClick={() => setTab('unreal')}>
              <Sparkle size={13} weight="duotone" /> Unreal 5
            </button>
            <button type="button" className={`glass-seg-btn ${tab === 'godot' ? 'active' : ''}`} onClick={() => setTab('godot')}>
              <GameController size={13} weight="duotone" /> Godot 4
            </button>
            <button type="button" className={`glass-seg-btn ${tab === 'threejs' ? 'active' : ''}`} onClick={() => setTab('threejs')}>
              <Code size={13} weight="duotone" /> Three.js
            </button>
          </div>
        </div>

        <div className="modal-body">
          {tab === 'blender' && (
            <>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">1</span> Export &amp; Import GLB</div>
                <p>Export as <strong>.GLB</strong> (recommended) from the Export tab. In Blender, go to <strong>File → Import → glTF 2.0 (.glb/.gltf)</strong>. Flora Generator exports Y-up meshes centered at the ground origin (0, 0, 0) with embedded vertex colors and procedural detail textures.</p>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">2</span> Verify Vertex Colors &amp; Translucency</div>
                <ul>
                  <li>Open the <strong>Shader Editor</strong> for the <code>Foliage_Mat</code> material — Blender automatically wires the <strong>Color Attribute (COLOR_0)</strong> into Base Color.</li>
                  <li>For realistic backlit grass &amp; leaves in Cycles/EEVEE, mix a <strong>Translucent BSDF</strong> (factor <code>0.2–0.35</code>) using the same Color Attribute.</li>
                  <li>Ensure <strong>Backface Culling</strong> is unchecked so both sides of blades render.</li>
                </ul>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">3</span> Scatter Fields with Geometry Nodes</div>
                <p>Generate 3–4 seed variations at <strong>LOD1</strong> or <strong>LOD2</strong>, put them in a Collection, and scatter across terrain using <strong>Distribute Points on Faces → Instance on Points</strong> with random Z-rotation and scale (0.8–1.25).</p>
              </div>
            </>
          )}

          {tab === 'unity' && (
            <>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">1</span> Import GLB via glTFast (or OBJ)</div>
                <p>Install Unity&apos;s official <strong>com.unity.cloud.gltfast</strong> package via Package Manager (Add package by name), then drag your <code>.glb</code> file directly into <code>Assets/</code>. Alternatively, export <code>.obj</code> for raw geometry.</p>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">2</span> Enable Vertex Colors &amp; Double-Sided Rendering</div>
                <ul>
                  <li>In URP/HDRP, create a quick <strong>Lit Shader Graph</strong>: multiply the <strong>Vertex Color</strong> node with the leaf <strong>Sample Texture 2D</strong> and connect to Base Color.</li>
                  <li>In Graph Settings, set <strong>Render Face → Both</strong> (Double-Sided) and enable <strong>GPU Instancing</strong> on the material.</li>
                </ul>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">3</span> LOD Group &amp; Wind Sway</div>
                <p>Export the same seed at <strong>Full</strong>, <strong>LOD1</strong>, and <strong>LOD2</strong>, then assign them to a Unity <code>LODGroup</code>. For wind sway in Shader Graph, displace Vertex Position X/Z using <code>sin(_Time.y * Speed + WorldPos.x) * pow(ObjectPos.y, 1.4)</code> so roots stay locked to the ground.</p>
              </div>
            </>
          )}

          {tab === 'unreal' && (
            <>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">1</span> Import GLB into Unreal Engine 5</div>
                <p>Drag and drop your <code>.glb</code> into the Content Browser (UE 5.1+ supports glTF/GLB natively via Interchange). Check <strong>Import Vertex Colors → Replace</strong> in the import dialog.</p>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">2</span> Two-Sided Foliage Material Setup</div>
                <ul>
                  <li>Open the imported foliage material and set <strong>Shading Model → Two Sided Foliage</strong> and check <strong>Two Sided</strong>.</li>
                  <li>Connect a <strong>Vertex Color</strong> node (multiplied by the leaf texture) to <strong>Base Color</strong>, and multiply it by <code>0.35</code> into <strong>Subsurface Color</strong> for lush sunlight transmission.</li>
                </ul>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">3</span> Foliage Paint &amp; SimpleGrassWind</div>
                <p>Drop a <strong>SimpleGrassWind</strong> node multiplied by <code>VertexPosition.Z</code> (local height mask) into <strong>World Position Offset</strong>, then paint dense meadows using UE5&apos;s <strong>Foliage Mode</strong> (Shift+3) with LOD1/LOD2 exports.</p>
              </div>
            </>
          )}

          {tab === 'godot' && (
            <>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">1</span> Direct GLB Drop-In</div>
                <p>Godot 4 has first-class glTF 2.0 support. Drop your exported <code>.glb</code> straight into <code>res://assets/plants/</code> — meshes, UVs, textures, and vertex colors import automatically.</p>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">2</span> Material &amp; Double-Sided Check</div>
                <ul>
                  <li>In the <code>StandardMaterial3D</code> inspector, confirm <strong>Vertex Color → Use As Albedo</strong> is enabled and <strong>Transparency / Cull Mode → Disabled</strong>.</li>
                  <li>Optional: enable <strong>Backlight</strong> with a soft green tint for natural backlit foliage.</li>
                </ul>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">3</span> Fast Fields with MultiMeshInstance3D &amp; Wind</div>
                <p>Use <strong>MultiMeshInstance3D</strong> to render thousands of clumps in 1 draw call. Add a quick spatial wind shader:</p>
                <pre className="guide-code">{`shader_type spatial;
render_mode cull_disabled;
uniform float wind_strength = 0.12;
void vertex() {
  float w = pow(max(VERTEX.y, 0.0), 1.4);
  VERTEX.x += sin(TIME * 2.0 + NODE_POSITION_WORLD.x) * wind_strength * w;
}
void fragment() {
  ALBEDO = COLOR.rgb;
  ROUGHNESS = 0.55;
}`}</pre>
              </div>
            </>
          )}

          {tab === 'threejs' && (
            <>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">1</span> Load GLB with GLTFLoader</div>
                <p>Flora Generator exports clean, spec-compliant binary glTF 2.0 files with vertex colors and baked detail maps — zero external texture dependencies.</p>
                <pre className="guide-code">{`import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
loader.load('/assets/meadow-grass.glb', (gltf) => {
  gltf.scene.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.material.side = THREE.DoubleSide;
    }
  });
  scene.add(gltf.scene);
});`}</pre>
              </div>
              <div className="guide-step">
                <div className="guide-step-head"><span className="guide-badge">2</span> Instanced Meadows &amp; LODs</div>
                <p>Extract the merged <code>Foliage</code> geometry and feed it into a <code>THREE.InstancedMesh</code> to render 10,000+ grass clumps at 60 FPS. Export at <strong>LOD2</strong> for background instancing and <strong>Full</strong> for hero foreground plants.</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
