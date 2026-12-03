const valor = (actual, alternativo) => actual !== undefined && actual !== null ? actual : alternativo;

export function obtenerConfiguracion3DPedido(item, jugador) {
  if (!item?.esPersonalizada) return null;
  const personalizacion = item.personalizacion || {};
  const compartida = personalizacion.configuracion3D || {};
  const individual = jugador?.configuracion3D || {};
  const color = personalizacion.colores || {};
  const espalda = personalizacion.espalda || {};
  const frente = personalizacion.frente || {};
  const pantalon = personalizacion.pantalon || {};
  const pantalones = personalizacion.equipacion?.prendasPersonalizadas?.find((prenda) => prenda.tipo === 'pantalones');
  const medias = personalizacion.equipacion?.prendasPersonalizadas?.find((prenda) => prenda.tipo === 'medias');
  const configuracionLegacy = {
    colorPrincipal: valor(color.principal, '#0b3c85'),
    colorSecundario: valor(color.secundario, '#ffffff'),
    colorTexto: valor(color.colorNombre, '#ffffff'),
    colorNumero: valor(color.colorNumero, '#ffffff'),
    patron: valor(personalizacion.modeloBase, 'liso'),
    nombre: valor(jugador?.nombre, espalda.nombre || ''),
    numero: valor(jugador?.numero, espalda.numero || ''),
    fuenteNombre: espalda.tipografiaNombre || espalda.tipografia || "'Bebas Neue', sans-serif",
    fuenteNumero: espalda.tipografiaNumero || "'Anton', sans-serif",
    numeroFrente: frente.tieneNumero !== false,
    numeroFrenteUbicacion: frente.ubicacion || 'centro',
    numeroTamano: 85,
    tonoPiel: personalizacion.tonoPiel || '#ad765d',
    escudoTamano: 42,
    escudoLadoCamiseta: personalizacion.escudoLadoCamiseta || 'izquierdo',
    colorPantalon: pantalones?.colorPrincipal || '#263449',
    colorPantalonSecundario: pantalones?.colorSecundario || '#ffffff',
    patronPantalon: pantalones?.patron || 'liso',
    colorMedias: medias?.colorPrincipal || '#f2f4f7',
    colorMediasSecundario: medias?.colorSecundario || '#263449',
    patronMedias: medias?.patron || 'liso',
    tienePantalon: Boolean(pantalones),
    tieneMedias: Boolean(medias),
    numeroPantalon: pantalon.numeroFrente ? valor(jugador?.numero, '') : '',
    numeroPantalonLado: pantalon.numeroLado || 'izquierdo',
    numeroPantalonTamano: pantalon.numeroTamano || 100,
    escudoPantalonUrl: pantalon.incluirEscudo ? (pantalon.escudoUrl || personalizacion.escudoUrl || null) : null,
    escudoPantalonLado: pantalon.escudoLado || 'derecho',
    escudoPantalonTamano: pantalon.escudoTamano || 100,
    patrocinadoresPantalon: {
      izquierdo: pantalon.patrocinadorIzquierdo || null,
      derecho: pantalon.patrocinadorDerecho || null,
      tamanoIzquierdo: pantalon.tamanoPatrocinadorIzquierdo || 100,
      tamanoDerecho: pantalon.tamanoPatrocinadorDerecho || 100,
    },
    esArquero: Boolean(jugador?.esArquero),
  };

  return {
    ...configuracionLegacy,
    ...compartida,
    ...individual,
    nombre: valor(individual.nombre, valor(jugador?.nombre, configuracionLegacy.nombre)),
    numero: valor(individual.numero, valor(jugador?.numero, configuracionLegacy.numero)),
    escudoUrl: personalizacion.escudoUrl || compartida.escudoUrl || null,
    escudoLadoCamiseta: personalizacion.escudoLadoCamiseta || compartida.escudoLadoCamiseta || 'izquierdo',
    patrocinadores: personalizacion.patrocinadores || compartida.patrocinadores || {},
    numeroPantalon: valor(individual.numeroPantalon, compartida.mostrarNumeroPantalon ? valor(individual.numero, jugador?.numero || '') : configuracionLegacy.numeroPantalon),
    escudoPantalonUrl: pantalon.incluirEscudo
      ? (pantalon.escudoUrl || personalizacion.escudoUrl || compartida.escudoPantalonUrl || null)
      : compartida.escudoPantalonUrl || null,
    patrocinadoresPantalon: compartida.patrocinadoresPantalon || configuracionLegacy.patrocinadoresPantalon,
    esArquero: Boolean(valor(individual.esArquero, jugador?.esArquero)),
  };
}
