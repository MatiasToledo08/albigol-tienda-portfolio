import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Html, OrbitControls, useGLTF } from '@react-three/drei';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import * as THREE from 'three';

const PATRONES = { liso: 0, bastones: 1, franja: 2, banda: 3, mitad: 4, cuadros: 5, zigzag: 6, degradado: 7 };

function colorValido(valor, respaldo) {
  return /^#[0-9a-f]{6}$/i.test(String(valor || '')) ? valor : respaldo;
}

function escalaControl(valor, minimo, maximo, escalaMinima = 0.7, escalaMaxima = 1.15) {
  const numero = Number(valor);
  const limitado = Math.max(minimo, Math.min(maximo, Number.isFinite(numero) ? numero : minimo));
  return escalaMinima + ((limitado - minimo) / (maximo - minimo)) * (escalaMaxima - escalaMinima);
}

function crearTexturaEstampado({ nombre, numero, colorNombre, colorNumero, fuenteNombre, fuenteNumero, numeroFrente, numeroTamano = 85, nombreTamano = 100, escudoUrl, escudoTamano, patrocinadores }) {
  const crearArte = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 8;
    return { canvas, ctx, textura };
  };
  const dibujarTexto = (arte, texto, tamano, fuente, color, anchoMaximo = 450) => {
    if (!texto) return;
    const { ctx } = arte;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${tamano}px ${fuente || 'Arial, sans-serif'}`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.48)';
    ctx.lineWidth = Math.max(4, tamano * 0.035);
    ctx.strokeText(texto, 256, 256, anchoMaximo);
    ctx.fillStyle = colorValido(color, '#ffffff');
    ctx.fillText(texto, 256, 256, anchoMaximo);
  };
  const arteNumeroFrente = crearArte();
  const arteEscudo = crearArte();
  const arteSponsorFrente = crearArte();
  const arteNombreEspalda = crearArte();
  const arteNumeroEspalda = crearArte();
  const arteSponsorEspalda = crearArte();
  const arteMangaIzquierda = crearArte();
  const arteMangaDerecha = crearArte();
  const escalaNumero = Math.max(0.65, Math.min(1.2, Number(numeroTamano || 100) / 100));
  const escalaNombre = Math.max(0.7, Math.min(1.25, Number(nombreTamano || 100) / 100));
  if (numeroFrente && numero) dibujarTexto(arteNumeroFrente, String(numero).slice(0, 2), 450, fuenteNumero, colorNumero, 470);
  if (numero) dibujarTexto(arteNumeroEspalda, String(numero).slice(0, 2), 440, fuenteNumero, colorNumero, 470);
  if (nombre) dibujarTexto(arteNombreEspalda, String(nombre).slice(0, 14).toLocaleUpperCase('es'), 250, fuenteNombre, colorNombre, 470);
  const dibujarLogo = (arte, url, ancho, alto, escala = 1) => {
    if (!url) return;
    const imagen = new Image();
    imagen.onload = () => {
      const proporcion = Math.min((ancho * escala) / imagen.naturalWidth, (alto * escala) / imagen.naturalHeight);
      const w = imagen.naturalWidth * proporcion;
      const h = imagen.naturalHeight * proporcion;
      arte.ctx.drawImage(imagen, 256 - w / 2, 256 - h / 2, w, h);
      arte.textura.needsUpdate = true;
    };
    imagen.src = url;
  };
  dibujarLogo(arteEscudo, escudoUrl, 400, 400);
  dibujarLogo(arteSponsorFrente, patrocinadores?.frente, 460, 190);
  dibujarLogo(arteMangaIzquierda, patrocinadores?.mangaIzquierda, 430, 250);
  dibujarLogo(arteMangaDerecha, patrocinadores?.mangaDerecha, 430, 250);
  dibujarLogo(arteSponsorEspalda, patrocinadores?.espaldaBaja, 460, 180);
  const artes = {
    numeroFrente: arteNumeroFrente,
    escudo: arteEscudo,
    sponsorFrente: arteSponsorFrente,
    nombreEspalda: arteNombreEspalda,
    numeroEspalda: arteNumeroEspalda,
    sponsorEspalda: arteSponsorEspalda,
    mangaIzquierda: arteMangaIzquierda,
    mangaDerecha: arteMangaDerecha,
  };
  return {
    texturas: Object.values(artes).map((arte) => arte.textura),
    artes,
    hayNumeroFrente: Boolean(numeroFrente && numero),
    hayEscudo: Boolean(escudoUrl),
    haySponsorFrente: Boolean(patrocinadores?.frente),
    hayNombreEspalda: Boolean(nombre),
    hayNumeroEspalda: Boolean(numero),
    haySponsorEspalda: Boolean(patrocinadores?.espaldaBaja),
    hayMangaIzquierda: Boolean(patrocinadores?.mangaIzquierda),
    hayMangaDerecha: Boolean(patrocinadores?.mangaDerecha),
    escalaNumero,
    escalaNombre,
    escalas: {
      escudo: escalaControl(escudoTamano ?? 42, 25, 60, 0.72, 1.2),
      sponsorFrente: escalaControl(patrocinadores?.tamanoFrente ?? 120, 60, 180, 0.7, 1.15),
      mangaIzquierda: escalaControl(patrocinadores?.tamanoMangaIzquierda ?? 36, 20, 55, 0.72, 1.15),
      mangaDerecha: escalaControl(patrocinadores?.tamanoMangaDerecha ?? 36, 20, 55, 0.72, 1.15),
      sponsorEspalda: escalaControl(patrocinadores?.tamanoEspaldaBaja ?? 100, 60, 160, 0.7, 1.15),
    },
  };
}

function crearTexturaPantalon({ numero, color, fuente, ladoNumero, tamanoNumero, escudoUrl, ladoEscudo, tamanoEscudo, patrocinadores = {} }) {
  const crearCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    return canvas;
  };
  const frenteCanvas = crearCanvas();
  const espaldaCanvas = crearCanvas();
  const ctx = frenteCanvas.getContext('2d');
  const xLado = (lado) => lado === 'izquierdo' ? 397 : 115;
  if (numero) {
    const escalaNumero = Math.max(0.6, Math.min(1.6, Number(tamanoNumero || 100) / 100));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${120 * escalaNumero}px ${fuente || 'Arial, sans-serif'}`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.48)';
    ctx.lineWidth = 5 * escalaNumero;
    ctx.strokeText(String(numero).slice(0, 2), xLado(ladoNumero), 315, 180 * escalaNumero);
    ctx.fillStyle = colorValido(color, '#ffffff');
    ctx.fillText(String(numero).slice(0, 2), xLado(ladoNumero), 315, 180 * escalaNumero);
  }
  const texturaFrente = new THREE.CanvasTexture(frenteCanvas);
  const texturaEspalda = new THREE.CanvasTexture(espaldaCanvas);
  [texturaFrente, texturaEspalda].forEach((textura) => {
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 8;
  });
  const dibujarLogo = (canvas, textura, url, x, y, anchoMaximo, altoMaximo, escalaLogo = 1) => {
    if (!url) return;
    const imagen = new Image();
    imagen.onload = () => {
      const ctxImagen = canvas.getContext('2d');
      const proporcion = Math.min((anchoMaximo * escalaLogo) / imagen.naturalWidth, (altoMaximo * escalaLogo) / imagen.naturalHeight);
      const ancho = imagen.naturalWidth * proporcion;
      const alto = imagen.naturalHeight * proporcion;
      ctxImagen.drawImage(imagen, x - ancho / 2, y - alto / 2, ancho, alto);
      textura.needsUpdate = true;
    };
    imagen.src = url;
  };
  const escalaEscudo = Math.max(0.5, Math.min(1.6, Number(tamanoEscudo || 100) / 100));
  dibujarLogo(frenteCanvas, texturaFrente, escudoUrl, xLado(ladoEscudo), 330, 76, 76, escalaEscudo);
  const escalaPatrocinadorIzquierdo = Math.max(0.6, Math.min(1.5, Number(patrocinadores.tamanoIzquierdo || 100) / 100));
  const escalaPatrocinadorDerecho = Math.max(0.6, Math.min(1.5, Number(patrocinadores.tamanoDerecho || 100) / 100));
  dibujarLogo(espaldaCanvas, texturaEspalda, patrocinadores.izquierdo, 128, 340, 130, 82, escalaPatrocinadorIzquierdo);
  dibujarLogo(espaldaCanvas, texturaEspalda, patrocinadores.derecho, 384, 340, 130, 82, escalaPatrocinadorDerecho);
  return { frente: texturaFrente, espalda: texturaEspalda };
}

function configurarMaterialPrenda(material, bounds, usarTexturaOriginal = false) {
  if (material.userData.kitUniforms) return material.userData.kitUniforms;
  const uniforms = {
    uKitPrimary: { value: new THREE.Color('#ffffff') },
    uKitSecondary: { value: new THREE.Color('#183b63') },
    uKitPattern: { value: PATRONES.liso },
    uKitBounds: { value: new THREE.Vector4(bounds.min.x, bounds.max.x, bounds.min.y, bounds.max.y) },
    uKitFabric: { value: usarTexturaOriginal ? 1 : 0 },
    uKitBackNameMap: { value: null },
    uKitBackNameRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitBackNumberMap: { value: null },
    uKitBackNumberRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitBackSponsorMap: { value: null },
    uKitBackSponsorRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitPantsBackSponsorMap: { value: null },
    uKitPantsBackSponsorRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitLeftSleeveMap: { value: null },
    uKitLeftSleeveRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitRightSleeveMap: { value: null },
    uKitRightSleeveRect: { value: new THREE.Vector4(0, 0, 0, 0) },
    uKitSleeveXCenter: { value: 0.22 },
  };
  material.userData.kitUniforms = uniforms;
  if (!usarTexturaOriginal) material.map = null;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKitLocalPosition;\nvarying vec3 vKitLocalNormal;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvKitLocalNormal = objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitLocalPosition = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vKitLocalPosition;
        varying vec3 vKitLocalNormal;
        uniform vec3 uKitPrimary;
        uniform vec3 uKitSecondary;
        uniform float uKitPattern;
        uniform vec4 uKitBounds;
        uniform float uKitFabric;
        uniform sampler2D uKitBackNameMap;
        uniform vec4 uKitBackNameRect;
        uniform sampler2D uKitBackNumberMap;
        uniform vec4 uKitBackNumberRect;
        uniform sampler2D uKitBackSponsorMap;
        uniform vec4 uKitBackSponsorRect;
        uniform sampler2D uKitPantsBackSponsorMap;
        uniform vec4 uKitPantsBackSponsorRect;
        uniform sampler2D uKitLeftSleeveMap;
        uniform vec4 uKitLeftSleeveRect;
        uniform sampler2D uKitRightSleeveMap;
        uniform vec4 uKitRightSleeveRect;
        uniform float uKitSleeveXCenter;
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 kitUv = vec2(
          clamp((vKitLocalPosition.x - uKitBounds.x) / max(uKitBounds.y - uKitBounds.x, 0.001), 0.0, 0.999),
          clamp((vKitLocalPosition.y - uKitBounds.z) / max(uKitBounds.w - uKitBounds.z, 0.001), 0.0, 0.999)
        );
        float kitMask = 0.0;
        if (uKitPattern > 0.5 && uKitPattern < 1.5) kitMask = step(0.48, fract(kitUv.x * 6.0));
        else if (uKitPattern > 1.5 && uKitPattern < 2.5) kitMask = 1.0 - step(0.39, abs(kitUv.y - 0.5));
        else if (uKitPattern > 2.5 && uKitPattern < 3.5) kitMask = 1.0 - step(0.30, abs(fract(kitUv.x + kitUv.y * 0.72) - 0.5));
        else if (uKitPattern > 3.5 && uKitPattern < 4.5) kitMask = step(0.5, kitUv.x);
        else if (uKitPattern > 4.5 && uKitPattern < 5.5) kitMask = mod(floor(kitUv.x * 4.0) + floor(kitUv.y * 6.0), 2.0);
        else if (uKitPattern > 5.5 && uKitPattern < 6.5) {
          float zig = abs(fract(kitUv.x * 5.0 + kitUv.y * 3.0) - 0.5);
          kitMask = 1.0 - smoothstep(0.10, 0.23, zig);
        } else if (uKitPattern > 6.5) kitMask = 1.0 - kitUv.y;
        vec3 kitColor = mix(uKitPrimary, uKitSecondary, kitMask);
        float fabricLight = mix(1.0, clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 1.55, 0.78, 1.15), uKitFabric);
        diffuseColor.rgb = kitColor * fabricLight;
        float kitBackFacing = 1.0 - smoothstep(-0.55, -0.12, normalize(vKitLocalNormal).z);
        if (kitBackFacing > 0.0 && uKitBackNameRect.z > 0.0 && uKitBackNameRect.w > 0.0) {
          vec2 nameUv = (vKitLocalPosition.xy - uKitBackNameRect.xy) / uKitBackNameRect.zw;
          if (nameUv.x >= 0.0 && nameUv.x <= 1.0 && nameUv.y >= 0.0 && nameUv.y <= 1.0) {
            vec4 nameInk = texture2D(uKitBackNameMap, vec2(1.0 - nameUv.x, nameUv.y));
            float nameCoverage = smoothstep(0.03, 0.2, nameInk.a) * nameInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, nameInk.rgb, nameCoverage * kitBackFacing);
          }
        }
        if (kitBackFacing > 0.0 && uKitBackNumberRect.z > 0.0 && uKitBackNumberRect.w > 0.0) {
          vec2 numberUv = (vKitLocalPosition.xy - uKitBackNumberRect.xy) / uKitBackNumberRect.zw;
          if (numberUv.x >= 0.0 && numberUv.x <= 1.0 && numberUv.y >= 0.0 && numberUv.y <= 1.0) {
            vec4 numberInk = texture2D(uKitBackNumberMap, vec2(1.0 - numberUv.x, numberUv.y));
            float numberCoverage = smoothstep(0.03, 0.2, numberInk.a) * numberInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, numberInk.rgb, numberCoverage * kitBackFacing);
          }
        }
        if (kitBackFacing > 0.0 && uKitBackSponsorRect.z > 0.0 && uKitBackSponsorRect.w > 0.0) {
          vec2 sponsorUv = (vKitLocalPosition.xy - uKitBackSponsorRect.xy) / uKitBackSponsorRect.zw;
          if (sponsorUv.x >= 0.0 && sponsorUv.x <= 1.0 && sponsorUv.y >= 0.0 && sponsorUv.y <= 1.0) {
            vec4 sponsorInk = texture2D(uKitBackSponsorMap, vec2(1.0 - sponsorUv.x, sponsorUv.y));
            float sponsorCoverage = smoothstep(0.03, 0.2, sponsorInk.a) * sponsorInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, sponsorInk.rgb, sponsorCoverage * kitBackFacing);
          }
        }
        if (kitBackFacing > 0.0 && uKitPantsBackSponsorRect.z > 0.0 && uKitPantsBackSponsorRect.w > 0.0) {
          vec2 pantsUv = (vKitLocalPosition.xy - uKitPantsBackSponsorRect.xy) / uKitPantsBackSponsorRect.zw;
          if (pantsUv.x >= 0.0 && pantsUv.x <= 1.0 && pantsUv.y >= 0.0 && pantsUv.y <= 1.0) {
            vec4 pantsSponsorInk = texture2D(uKitPantsBackSponsorMap, vec2(1.0 - pantsUv.x, pantsUv.y));
            float pantsSponsorCoverage = smoothstep(0.03, 0.2, pantsSponsorInk.a) * pantsSponsorInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, pantsSponsorInk.rgb, pantsSponsorCoverage * kitBackFacing);
          }
        }
        vec3 kitLocalNormal = normalize(vKitLocalNormal);
        float sleeveXCoverage = 1.0 - smoothstep(0.035, 0.065, abs(abs(vKitLocalPosition.x) - uKitSleeveXCenter));
        float sleeveLeftFacing = (1.0 - smoothstep(-0.75, -0.35, kitLocalNormal.x)) * sleeveXCoverage;
        float sleeveRightFacing = smoothstep(0.35, 0.75, kitLocalNormal.x) * sleeveXCoverage;
        if (uKitLeftSleeveRect.z > 0.0 && uKitLeftSleeveRect.w > 0.0 && sleeveLeftFacing > 0.0) {
          vec2 leftSleeveUv = vec2(
            (vKitLocalPosition.z - uKitLeftSleeveRect.x) / uKitLeftSleeveRect.z,
            (vKitLocalPosition.y - uKitLeftSleeveRect.y) / uKitLeftSleeveRect.w
          );
          if (leftSleeveUv.x >= 0.0 && leftSleeveUv.x <= 1.0 && leftSleeveUv.y >= 0.0 && leftSleeveUv.y <= 1.0) {
            vec4 leftSleeveInk = texture2D(uKitLeftSleeveMap, leftSleeveUv);
            float leftSleeveCoverage = smoothstep(0.03, 0.2, leftSleeveInk.a) * leftSleeveInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, leftSleeveInk.rgb, leftSleeveCoverage * sleeveLeftFacing);
          }
        }
        if (uKitRightSleeveRect.z > 0.0 && uKitRightSleeveRect.w > 0.0 && sleeveRightFacing > 0.0) {
          vec2 rightSleeveUv = vec2(
            1.0 - (vKitLocalPosition.z - uKitRightSleeveRect.x) / uKitRightSleeveRect.z,
            (vKitLocalPosition.y - uKitRightSleeveRect.y) / uKitRightSleeveRect.w
          );
          if (rightSleeveUv.x >= 0.0 && rightSleeveUv.x <= 1.0 && rightSleeveUv.y >= 0.0 && rightSleeveUv.y <= 1.0) {
            vec4 rightSleeveInk = texture2D(uKitRightSleeveMap, rightSleeveUv);
            float rightSleeveCoverage = smoothstep(0.03, 0.2, rightSleeveInk.a) * rightSleeveInk.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, rightSleeveInk.rgb, rightSleeveCoverage * sleeveRightFacing);
          }
        }
        `);
  };
  material.customProgramCacheKey = () => 'albigol-kit-fabric-v14';
  material.needsUpdate = true;
  return uniforms;
}

function configurarMaterialPiel(material) {
  if (material.userData.skinUniforms) return material.userData.skinUniforms;
  const uniforms = {
    uSkinTone: { value: new THREE.Color('#ad765d') },
  };
  material.userData.skinUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSkinTone;
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 skinTextureColor = diffuseColor.rgb;
        float skinLuminance = dot(skinTextureColor, vec3(0.299, 0.587, 0.114));
        float skinShade = 0.78 + clamp(skinLuminance, 0.0, 1.0) * 0.34;
        diffuseColor.rgb = mix(skinTextureColor, uSkinTone * skinShade, 0.86);`);
  };
  material.customProgramCacheKey = () => 'albigol-skin-tone-v2';
  material.needsUpdate = true;
  return uniforms;
}

function patronNumero(valor) {
  return PATRONES[String(valor || 'liso').toLocaleLowerCase('es')] ?? PATRONES.liso;
}

function materialDecal(texture) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.025,
    roughness: 0.82,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
}

function crearDecalPrenda(modelo, target, texture, position, rotation, size, nombre) {
  // Los decals son hermanos del modelo; pasamos la malla al espacio local del modelo
  // para que la escala/posición del visor no se aplique dos veces.
  const matrizModeloInversa = modelo.matrixWorld.clone().invert();
  const matrizObjetivo = matrizModeloInversa.multiply(target.matrixWorld.clone());
  const posicionModelo = new THREE.Vector3(...position).applyMatrix4(matrizObjetivo);
  const rotacionObjetivo = new THREE.Quaternion();
  const escalaObjetivo = new THREE.Vector3();
  matrizObjetivo.decompose(new THREE.Vector3(), rotacionObjetivo, escalaObjetivo);
  const orientacionModelo = rotacionObjetivo.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
  const objetivoEnModelo = new THREE.Mesh(target.geometry, target.material);
  objetivoEnModelo.matrixWorld.copy(matrizObjetivo);
  const geometry = new DecalGeometry(
    objetivoEnModelo,
    posicionModelo,
    new THREE.Euler().setFromQuaternion(orientacionModelo),
    new THREE.Vector3(size[0] * escalaObjetivo.x, size[1] * escalaObjetivo.y, size[2] * escalaObjetivo.z),
  );
  return { geometry, material: materialDecal(texture), nombre };
}

function ModeloJugador({ configuracion, onModeloListo }) {
  const {
    colorPrincipal, colorSecundario, colorPantalon, colorPantalonSecundario,
    patronPantalon, colorMedias, colorMediasSecundario, patronMedias, colorTexto, colorNumero,
    patron, nombre, numero, fuenteNombre, fuenteNumero, numeroFrente, numeroFrenteUbicacion = 'centro',
    tonoPiel, escudoUrl, escudoTamano = 42, escudoLadoCamiseta = 'izquierdo', patrocinadores = {}, numeroTamano = 85, nombreTamano = 100, numeroPantalon = '',
    numeroPantalonLado = 'izquierdo', numeroPantalonTamano = 100,
    escudoPantalonUrl, escudoPantalonLado = 'derecho', escudoPantalonTamano = 100,
    patrocinadoresPantalon = {}, tienePantalon,
  } = configuracion;
  const { scene } = useGLTF('/models/player-soccer-personalizable.glb');
  const modelo = useMemo(() => {
    const clon = scene.clone(true);
    const numerosDeFabrica = [];
    clon.traverse((objeto) => {
      if (/jersey number/i.test(objeto.name || '')) numerosDeFabrica.push(objeto);
    });
    numerosDeFabrica.forEach((objeto) => {
      objeto.visible = false;
      objeto.parent?.remove(objeto);
    });
    clon.traverse((objeto) => {
      if (!objeto.isMesh) return;
      objeto.castShadow = true;
      objeto.receiveShadow = true;
      objeto.material = Array.isArray(objeto.material) ? objeto.material.map((material) => material.clone()) : objeto.material.clone();
      if (!objeto.geometry.boundingBox) objeto.geometry.computeBoundingBox();
      const caja = objeto.geometry.boundingBox;
      const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
      materiales.forEach((material) => {
        if (material.name === 'Micah | top') {
          objeto.userData.topUniforms = configurarMaterialPrenda(material, {
            min: { x: -0.2508, y: 0.8117 }, max: { x: 0.2512, y: 1.3194 },
          });
          material.roughness = 0.78;
          material.metalness = 0;
        } else if (material.name === 'Micah | bottom') {
          objeto.userData.bottomUniforms = configurarMaterialPrenda(material, {
            min: { x: -0.1742, y: 0.5565 }, max: { x: 0.1763, y: 0.8774 },
          });
          material.roughness = 0.84;
        } else if (material.name === 'Athletic socks | ribbed white knit') {
          objeto.userData.sockUniforms = configurarMaterialPrenda(material, { min: caja.min, max: caja.max }, true);
          material.roughness = 0.9;
        } else if (material.name === 'Micah | anatomical body.body') {
          objeto.userData.skinUniforms = configurarMaterialPiel(material);
        }
      });
    });
    return clon;
  }, [scene]);

  const ajuste = useMemo(() => {
    modelo.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(modelo);
    const centro = caja.getCenter(new THREE.Vector3());
    const tamano = caja.getSize(new THREE.Vector3());
    const escala = 2.45 / Math.max(tamano.y, 0.1);
    return { escala, posicion: [-centro.x * escala, -centro.y * escala, -centro.z * escala] };
  }, [modelo]);
  useEffect(() => {
    modelo.traverse((objeto) => {
      if (!objeto.isMesh) return;
      const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
      materiales.forEach((material) => {
        const top = objeto.userData.topUniforms;
        const bottom = objeto.userData.bottomUniforms;
        const socks = objeto.userData.sockUniforms;
        if (top && material.userData.kitUniforms === top) {
          top.uKitPrimary.value.set(colorValido(colorPrincipal, '#ffffff'));
          top.uKitSecondary.value.set(colorValido(colorSecundario, '#183b63'));
          top.uKitPattern.value = patronNumero(patron);
        }
        if (bottom && material.userData.kitUniforms === bottom) {
          bottom.uKitPrimary.value.set(colorValido(colorPantalon, '#263449'));
          bottom.uKitSecondary.value.set(colorValido(colorPantalonSecundario, '#ffffff'));
          bottom.uKitPattern.value = patronNumero(patronPantalon);
        }
        if (socks && material.userData.kitUniforms === socks) {
          socks.uKitPrimary.value.set(colorValido(colorMedias, '#f2f4f7'));
          socks.uKitSecondary.value.set(colorValido(colorMediasSecundario, '#263449'));
          socks.uKitPattern.value = patronNumero(patronMedias);
        }
        const skin = objeto.userData.skinUniforms;
        if (skin && material.userData.skinUniforms === skin) {
          skin.uSkinTone.value.set(colorValido(tonoPiel, '#ad765d'));
        }
      });
    });
  }, [modelo, colorPrincipal, colorSecundario, patron, colorPantalon, colorPantalonSecundario, patronPantalon, colorMedias, colorMediasSecundario, patronMedias, tonoPiel]);

  const texturasEstampado = useMemo(() => crearTexturaEstampado({
    nombre, numero, colorNombre: colorTexto, colorNumero,
    fuenteNombre,
    fuenteNumero,
    numeroFrente,
    numeroTamano, nombreTamano, escudoUrl, escudoTamano, patrocinadores,
  }), [
    nombre, numero, colorTexto, colorNumero, fuenteNombre, fuenteNumero, numeroFrente,
    numeroTamano, nombreTamano, escudoUrl, escudoTamano, patrocinadores,
  ]);
  useEffect(() => () => texturasEstampado.texturas.forEach((textura) => textura.dispose()), [texturasEstampado]);
  useEffect(() => {
    const tamanoNombre = 0.20 * texturasEstampado.escalaNombre;
    const tamanoNumero = 0.23 * texturasEstampado.escalaNumero;
    const tamanoPatrocinador = 0.2 * texturasEstampado.escalas.sponsorEspalda;
    modelo.traverse((objeto) => {
      const uniforme = objeto.userData.topUniforms;
      if (!uniforme) return;
      uniforme.uKitBackNameMap.value = texturasEstampado.artes.nombreEspalda.textura;
      uniforme.uKitBackNameRect.value.set(
        texturasEstampado.hayNombreEspalda ? -tamanoNombre / 2 : 0,
        texturasEstampado.hayNombreEspalda ? 1.17 - tamanoNombre / 2 : 0,
        texturasEstampado.hayNombreEspalda ? tamanoNombre : 0,
        texturasEstampado.hayNombreEspalda ? tamanoNombre : 0,
      );
      uniforme.uKitBackNumberMap.value = texturasEstampado.artes.numeroEspalda.textura;
      uniforme.uKitBackNumberRect.value.set(
        texturasEstampado.hayNumeroEspalda ? -tamanoNumero / 2 : 0,
        texturasEstampado.hayNumeroEspalda ? 1.005 - tamanoNumero / 2 : 0,
        texturasEstampado.hayNumeroEspalda ? tamanoNumero : 0,
        texturasEstampado.hayNumeroEspalda ? tamanoNumero : 0,
      );
      uniforme.uKitBackSponsorMap.value = texturasEstampado.artes.sponsorEspalda.textura;
      uniforme.uKitBackSponsorRect.value.set(
        texturasEstampado.haySponsorEspalda ? -tamanoPatrocinador / 2 : 0,
        texturasEstampado.haySponsorEspalda ? 0.89 - tamanoPatrocinador / 2 : 0,
        texturasEstampado.haySponsorEspalda ? tamanoPatrocinador : 0,
        texturasEstampado.haySponsorEspalda ? tamanoPatrocinador : 0,
      );
      // La cara externa de la manga queda parcialmente tapada por el brazo
      // cuando se mira de costado. Subimos el arte al paño superior sin reducir
      // su tamaño para que el logo conserve su escala y quede visible completo.
      const centroMangaY = 1.22;
      const anchoMangaIzquierda = 0.09 * texturasEstampado.escalas.mangaIzquierda;
      const altoMangaIzquierda = 0.085 * texturasEstampado.escalas.mangaIzquierda;
      uniforme.uKitLeftSleeveMap.value = texturasEstampado.artes.mangaIzquierda.textura;
      uniforme.uKitLeftSleeveRect.value.set(
        texturasEstampado.hayMangaIzquierda ? -anchoMangaIzquierda / 2 : 0,
        texturasEstampado.hayMangaIzquierda ? centroMangaY - altoMangaIzquierda / 2 : 0,
        texturasEstampado.hayMangaIzquierda ? anchoMangaIzquierda : 0,
        texturasEstampado.hayMangaIzquierda ? altoMangaIzquierda : 0,
      );
      const anchoMangaDerecha = 0.09 * texturasEstampado.escalas.mangaDerecha;
      const altoMangaDerecha = 0.085 * texturasEstampado.escalas.mangaDerecha;
      uniforme.uKitRightSleeveMap.value = texturasEstampado.artes.mangaDerecha.textura;
      uniforme.uKitRightSleeveRect.value.set(
        texturasEstampado.hayMangaDerecha ? -anchoMangaDerecha / 2 : 0,
        texturasEstampado.hayMangaDerecha ? centroMangaY - altoMangaDerecha / 2 : 0,
        texturasEstampado.hayMangaDerecha ? anchoMangaDerecha : 0,
        texturasEstampado.hayMangaDerecha ? altoMangaDerecha : 0,
      );
      uniforme.uKitSleeveXCenter.value = 0.235;
    });
  }, [modelo, texturasEstampado]);
  const patrocinadorPantalonIzquierdo = patrocinadoresPantalon.izquierdo;
  const patrocinadorPantalonDerecho = patrocinadoresPantalon.derecho;
  const tamanoPatrocinadorPantalonIzquierdo = patrocinadoresPantalon.tamanoIzquierdo;
  const tamanoPatrocinadorPantalonDerecho = patrocinadoresPantalon.tamanoDerecho;
  const texturaPantalon = useMemo(() => crearTexturaPantalon({
    numero: tienePantalon ? numeroPantalon : '', color: colorNumero, fuente: fuenteNumero,
    ladoNumero: numeroPantalonLado, tamanoNumero: numeroPantalonTamano,
    escudoUrl: tienePantalon ? escudoPantalonUrl : null,
    ladoEscudo: escudoPantalonLado, tamanoEscudo: escudoPantalonTamano,
    patrocinadores: tienePantalon ? {
      izquierdo: patrocinadorPantalonIzquierdo,
      derecho: patrocinadorPantalonDerecho,
      tamanoIzquierdo: tamanoPatrocinadorPantalonIzquierdo,
      tamanoDerecho: tamanoPatrocinadorPantalonDerecho,
    } : {},
  }), [numeroPantalon, colorNumero, fuenteNumero, numeroPantalonLado, numeroPantalonTamano, escudoPantalonUrl, escudoPantalonLado, escudoPantalonTamano, patrocinadorPantalonIzquierdo, patrocinadorPantalonDerecho, tamanoPatrocinadorPantalonIzquierdo, tamanoPatrocinadorPantalonDerecho, tienePantalon]);
  useEffect(() => () => {
    texturaPantalon.frente.dispose();
    texturaPantalon.espalda.dispose();
  }, [texturaPantalon]);
  useEffect(() => {
    const mostrarPatrocinadores = tienePantalon && Boolean(patrocinadorPantalonIzquierdo || patrocinadorPantalonDerecho);
    modelo.traverse((objeto) => {
      const uniforme = objeto.userData.bottomUniforms;
      if (!uniforme) return;
      uniforme.uKitPantsBackSponsorMap.value = texturaPantalon.espalda;
      uniforme.uKitPantsBackSponsorRect.value.set(
        mostrarPatrocinadores ? -0.17 : 0,
        mostrarPatrocinadores ? 0.572 : 0,
        mostrarPatrocinadores ? 0.34 : 0,
        mostrarPatrocinadores ? 0.29 : 0,
      );
    });
  }, [modelo, texturaPantalon, tienePantalon, patrocinadorPantalonIzquierdo, patrocinadorPantalonDerecho]);
  const decals = useMemo(() => {
    let camiseta = null;
    let pantalon = null;
    modelo.traverse((objeto) => {
      if (!objeto.isMesh || !objeto.geometry) return;
      if (objeto.userData.topUniforms) camiseta = objeto;
      if (objeto.userData.bottomUniforms) pantalon = objeto;
    });
    if (!camiseta?.geometry?.attributes?.position || !pantalon?.geometry?.attributes?.position) return [];
    modelo.updateMatrixWorld(true);
    const resultado = [];
    if (texturasEstampado.hayNumeroFrente) {
      const xNumero = numeroFrenteUbicacion === 'izquierdo' ? 0.06 : numeroFrenteUbicacion === 'derecho' ? -0.06 : 0;
      resultado.push(crearDecalPrenda(modelo, camiseta, texturasEstampado.artes.numeroFrente.textura, [xNumero, 1.105, 0.145], [0, 0, 0], [0.13 * texturasEstampado.escalaNumero, 0.13 * texturasEstampado.escalaNumero, 0.075], 'numero-camiseta-frente'));
    }
    if (texturasEstampado.hayEscudo) {
      const xEscudo = escudoLadoCamiseta === 'derecho' ? -0.09 : 0.09;
      const escala = texturasEstampado.escalas.escudo;
      resultado.push(crearDecalPrenda(modelo, camiseta, texturasEstampado.artes.escudo.textura, [xEscudo, 1.18, 0.12], [0, 0, 0], [0.06 * escala, 0.06 * escala, 0.1], 'escudo-camiseta'));
    }
    if (texturasEstampado.haySponsorFrente) {
      const escala = texturasEstampado.escalas.sponsorFrente;
      resultado.push(crearDecalPrenda(modelo, camiseta, texturasEstampado.artes.sponsorFrente.textura, [0, 0.975, 0.14], [0, 0, 0], [0.15 * escala, 0.15 * escala, 0.085], 'sponsor-frente'));
    }
    // Nombre, número y sponsor traseros se aplican en el shader de la tela para
    // evitar que la proyección 3D se corte al seguir la curvatura de la espalda.
    if (tienePantalon && (numeroPantalon || escudoPantalonUrl)) resultado.push(crearDecalPrenda(modelo, pantalon, texturaPantalon.frente, [0, 0.717, 0.145], [0, 0, 0], [0.34, 0.29, 0.08], 'pantalon-frente'));
    return resultado;
  }, [modelo, texturasEstampado, texturaPantalon, tienePantalon, numeroPantalon, escudoPantalonUrl, escudoLadoCamiseta, numeroFrenteUbicacion]);
  useEffect(() => () => decals.forEach(({ geometry, material }) => { geometry.dispose(); material.dispose(); }), [decals]);
  useEffect(() => { onModeloListo?.(); }, [onModeloListo, modelo]);

  return <group scale={ajuste.escala} position={ajuste.posicion}>
    <primitive object={modelo} dispose={null} />
    {decals.map(({ geometry, material, nombre: decalKey }) => <mesh key={decalKey} geometry={geometry} material={material} renderOrder={2} />)}
  </group>;
}

function CargandoModelo() {
  return <Html center><span className="personalizador-3d-loading">Preparando jugador…</span></Html>;
}

export default function PersonalizadorEquipacion3D({ configuracion, onCanvasReady, onModeloListo, mostrarEncabezado = true, mostrarInsignias = true, autoRotar = true }) {
  const [movimientoReducido, setMovimientoReducido] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ));
  const tieneConjunto = configuracion.tienePantalon || configuracion.tieneMedias;
  useEffect(() => {
    const preferencia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!preferencia) return undefined;
    const actualizarPreferencia = () => setMovimientoReducido(preferencia.matches);
    actualizarPreferencia();
    if (preferencia.addEventListener) preferencia.addEventListener('change', actualizarPreferencia);
    else preferencia.addListener?.(actualizarPreferencia);
    return () => {
      if (preferencia.removeEventListener) preferencia.removeEventListener('change', actualizarPreferencia);
      else preferencia.removeListener?.(actualizarPreferencia);
    };
  }, []);
  return <div className={`personalizador-equipacion-3d${mostrarEncabezado ? '' : ' personalizador-equipacion-3d-compacto'}`}>
    {mostrarEncabezado && <div className="personalizador-equipacion-3d-heading"><div><strong>Vista del uniforme</strong><span>Así se verá tu diseño</span></div><span>Arrastrá para girar · rueda para acercar</span></div>}
    <div className="personalizador-3d-stage">
      <Canvas shadows camera={{ position: [1.7, 1.25, 3.5], fov: 36 }} dpr={[1, 1.6]} gl={{ preserveDrawingBuffer: true }} onCreated={({ gl }) => onCanvasReady?.(gl.domElement)}>
        <color attach="background" args={['#0a1724']} />
        <fog attach="fog" args={['#0a1724', 4.5, 9]} />
        <ambientLight intensity={1.35} />
        <directionalLight position={[3, 5, 4]} intensity={2.4} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
        <directionalLight position={[-3, 2, -2]} intensity={0.9} color="#78bce8" />
        <Environment preset="studio" />
        <Suspense fallback={<CargandoModelo />}><ModeloJugador configuracion={configuracion} onModeloListo={onModeloListo} /></Suspense>
        <ContactShadows position={[0, -1.24, 0]} opacity={0.4} scale={3} blur={2.5} far={2.4} />
        <OrbitControls enablePan={false} minDistance={2.1} maxDistance={4.4} target={[0, 0, 0]} autoRotate={autoRotar && !movimientoReducido} autoRotateSpeed={0.6} />
      </Canvas>
      {mostrarInsignias && <div className="personalizador-3d-badges"><span>⚽ {tieneConjunto ? 'Conjunto personalizado' : 'Camiseta personalizada'}</span></div>}
    </div>
  </div>;
}

useGLTF.preload('/models/player-soccer-personalizable.glb');
