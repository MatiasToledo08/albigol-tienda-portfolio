import React, { useState, useMemo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

function CamisetaModeloReal({ configuracion }) {
  const { scene } = useGLTF('/models/camiseta.glb');

  // Textura generada dinámicamente según colores y diseño seleccionado
  const canvasTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d');

    // Color Base
    ctx.fillStyle = configuracion.colorPrincipal;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Patrón / Bastones / Banda / Horizontal
    ctx.fillStyle = configuracion.colorSecundario;
    if (configuracion.patron === 'bastones') {
      const lineas = 8;
      const ancho = canvas.width / lineas;
      for (let i = 1; i < lineas; i += 2) {
        ctx.fillRect(i * ancho, 0, ancho, canvas.height);
      }
    } else if (configuracion.patron === 'banda') {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(600, 0);
      ctx.lineTo(2048, 1448);
      ctx.lineTo(2048, 2048);
      ctx.fill();
    } else if (configuracion.patron === 'horizontal') {
      ctx.fillRect(0, 900, canvas.width, 350);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    return texture;
  }, [configuracion.colorPrincipal, configuracion.colorSecundario, configuracion.patron]);

  // Aplicar la textura y asegurar brillo adecuado para que no se vea negro
  useMemo(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.material.map = canvasTexture;
        child.material.roughness = 0.4;
        child.material.metalness = 0.1;
        child.material.needsUpdate = true;
      }
    });
  }, [scene, canvasTexture]);

  return (
    <group position={[0, -0.2, 0]}>
      <primitive object={scene} scale={1.2} />
    </group>
  );
}

useGLTF.preload('/models/camiseta.glb');

export default function PersonalizadorCamiseta3D() {
  const [configuracion, setConfiguracion] = useState({
    colorPrincipal: '#75aadb',
    colorSecundario: '#ffffff',
    colorTexto: '#000000',
    patron: 'bastones',
    cuello: 'v',
    sponsor: 'ninguno',
    escudo: true,
    nombre: 'MESSI',
    numero: '10',
    incluirNumeroFrente: true,
  });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', height: 'calc(100vh - 80px)', background: '#020617', color: '#fff', fontFamily: 'system-ui' }}>
      
      {/* VISOR 3D */}
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div style={{ position: 'absolute', top: 15, left: 15, zIndex: 10, background: 'rgba(15, 23, 42, 0.85)', padding: '8px 14px', borderRadius: '8px', border: '1px solid #334155', fontSize: '0.85rem' }}>
          🖱️ Arrastrá con el mouse para rotar 360°
        </div>

        <Canvas shadows camera={{ position: [0, 0.5, 3], fov: 50 }}>
          <ambientLight intensity={1.5} />
          <directionalLight position={[10, 20, 15]} intensity={2} castShadow />
          <pointLight position={[0, 0, 3]} intensity={1.5} />

          <Environment preset="studio" />

          <Suspense fallback={null}>
            <CamisetaModeloReal configuracion={configuracion} />
            <ContactShadows position={[0, -1.2, 0]} opacity={0.5} scale={5} blur={1} far={4} />
          </Suspense>

          <OrbitControls enablePan={false} minDistance={1.5} maxDistance={4} />
        </Canvas>
      </div>

      {/* PANEL DE CONTROLES COMPLETO */}
      <div style={{ padding: '1.5rem', background: '#0f172a', borderLeft: '1px solid #1e293b', overflowY: 'auto' }}>
        <h3 style={{ marginTop: 0, color: '#38bdf8' }}>Personalizador ALBIGOL 3D</h3>

        {/* Sección Colores */}
        <section style={{ marginBottom: '1.2rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Colores</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginTop: '6px' }}>
            <label style={{ fontSize: '0.75rem' }}>
              Base:
              <input type="color" value={configuracion.colorPrincipal} onChange={(e) => setConfiguracion({ ...configuracion, colorPrincipal: e.target.value })} style={{ width: '100%', display: 'block' }} />
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Detalles:
              <input type="color" value={configuracion.colorSecundario} onChange={(e) => setConfiguracion({ ...configuracion, colorSecundario: e.target.value })} style={{ width: '100%', display: 'block' }} />
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Estampado:
              <input type="color" value={configuracion.colorTexto} onChange={(e) => setConfiguracion({ ...configuracion, colorTexto: e.target.value })} style={{ width: '100%', display: 'block' }} />
            </label>
          </div>
        </section>

        {/* Sección Diseño */}
        <section style={{ marginBottom: '1.2rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Diseño</label>
          <select
            value={configuracion.patron}
            onChange={(e) => setConfiguracion({ ...configuracion, patron: e.target.value })}
            style={{ width: '100%', padding: '8px', marginTop: '6px', background: '#1e293b', color: '#fff', border: '1px solid #334155', borderRadius: '4px' }}
          >
            <option value="bastones">Bastones Verticales</option>
            <option value="banda">Banda Diagonal</option>
            <option value="horizontal">Franja Horizontal</option>
            <option value="liso">Liso / Sin Patrón</option>
          </select>
        </section>

        {/* Sección Cuello y Estilos Extra */}
        <section style={{ marginBottom: '1.2rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Tipo de Cuello</label>
          <select
            value={configuracion.cuello}
            onChange={(e) => setConfiguracion({ ...configuracion, cuello: e.target.value })}
            style={{ width: '100%', padding: '8px', marginTop: '6px', background: '#1e293b', color: '#fff', border: '1px solid #334155', borderRadius: '4px' }}
          >
            <option value="v">Cuello en V</option>
            <option value="redondo">Cuello Redondo</option>
            <option value="polo">Cuello Polo</option>
          </select>
        </section>

        {/* Sección Sponsors y Escudo */}
        <section style={{ marginBottom: '1.2rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Sponsor y Escudo</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
            <select
              value={configuracion.sponsor}
              onChange={(e) => setConfiguracion({ ...configuracion, sponsor: e.target.value })}
              style={{ width: '100%', padding: '8px', background: '#1e293b', color: '#fff', border: '1px solid #334155', borderRadius: '4px' }}
            >
              <option value="ninguno">Sin Sponsor</option>
              <option value="principal">Sponsor Principal Pecho</option>
              <option value="mangas">Sponsor en Mangas</option>
            </select>

            <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', marginTop: '4px' }}>
              <input
                type="checkbox"
                checked={configuracion.escudo}
                onChange={(e) => setConfiguracion({ ...configuracion, escudo: e.target.checked })}
              />
              Incluir Escudo del Club
            </label>
          </div>
        </section>

        {/* Sección Estampado Personalizado (Nombre y Número) */}
        <section style={{ marginBottom: '1.2rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Estampado Personalizado</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
            <input
              type="text"
              placeholder="NOMBRE"
              value={configuracion.nombre}
              onChange={(e) => setConfiguracion({ ...configuracion, nombre: e.target.value })}
              style={{ padding: '8px', background: '#1e293b', color: '#fff', border: '1px solid #334155', borderRadius: '4px' }}
            />
            <input
              type="text"
              placeholder="NÚMERO"
              maxLength={2}
              value={configuracion.numero}
              onChange={(e) => setConfiguracion({ ...configuracion, numero: e.target.value.replace(/\D/g, '') })}
              style={{ padding: '8px', background: '#1e293b', color: '#fff', border: '1px solid #334155', borderRadius: '4px' }}
            />
            <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={configuracion.incluirNumeroFrente}
                onChange={(e) => setConfiguracion({ ...configuracion, incluirNumeroFrente: e.target.checked })}
              />
              Número en el frente
            </label>
          </div>
        </section>

      </div>

    </div>
  );
}