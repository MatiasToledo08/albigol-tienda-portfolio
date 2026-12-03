const PRECIOS_PERSONALIZACION_DEFAULT = Object.freeze({
  camiseta: 18000,
  patrocinadores: 2000,
  escudo: 0,
  numeroFrente: 0,
  nombreEspalda: 0,
  numeroEspalda: 0,
  pantalones: 0,
  medias: 0,
});

function calcularPrecioPersonalizado({ detallesCustom = [], incluyeSponsors = false, personalizacion = {}, prendasPersonalizadas = [], precios = {} }) {
  const cantidad = detallesCustom.length;
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 30) {
    throw new Error('El diseño debe incluir entre 1 y 30 camisetas');
  }
  const descuento = cantidad >= 20 ? 0.2 : cantidad >= 10 ? 0.15 : cantidad >= 5 ? 0.1 : 0;
  const tarifa = Object.fromEntries(Object.keys(PRECIOS_PERSONALIZACION_DEFAULT).map((clave) => {
    const valor = Number(precios?.[clave]);
    return [clave, Number.isFinite(valor) && valor >= 0 ? valor : PRECIOS_PERSONALIZACION_DEFAULT[clave]];
  }));
  const estampadoEspalda = personalizacion?.espalda || {};
  const estampadoFrente = personalizacion?.frente || {};
  const patrocinadores = personalizacion?.patrocinadores || {};
  const cantidadConNombre = detallesCustom.length
    ? detallesCustom.filter((jugador) => String(jugador?.nombre || '').trim()).length
    : (String(estampadoEspalda.nombre || '').trim() ? 1 : 0);
  const cantidadConNumeroEspalda = detallesCustom.length
    ? detallesCustom.filter((jugador) => String(jugador?.numero || '').trim()).length
    : (String(estampadoEspalda.numero || '').trim() ? 1 : 0);
  const cantidadConNumeroFrente = Boolean(estampadoFrente.tieneNumero)
    ? (detallesCustom.length
      ? detallesCustom.filter((jugador) => String(jugador?.numero || '').trim()).length
      : (String(estampadoFrente.numero || estampadoEspalda.numero || '').trim() ? 1 : 0))
    : 0;
  const tieneEscudo = Boolean(String(personalizacion?.escudoUrl || '').trim());
  const haySponsors = Boolean(incluyeSponsors) || Object.entries(patrocinadores).some(([clave, valor]) => (
    !clave.toLocaleLowerCase('es').startsWith('tamano') && typeof valor === 'string' && valor.trim()
  ));
  const adicionalesUnitarios = {
    patrocinadores: haySponsors ? tarifa.patrocinadores : 0,
    escudo: tieneEscudo ? tarifa.escudo : 0,
    numeroFrente: tarifa.numeroFrente,
    nombreEspalda: tarifa.nombreEspalda,
    numeroEspalda: tarifa.numeroEspalda,
  };
  const totalAdicionalesAntesDescuento = ((haySponsors ? tarifa.patrocinadores : 0) + (tieneEscudo ? tarifa.escudo : 0)) * cantidad
    + tarifa.numeroFrente * cantidadConNumeroFrente
    + tarifa.nombreEspalda * cantidadConNombre
    + tarifa.numeroEspalda * cantidadConNumeroEspalda;
  const precioTotalCamisetasBase = tarifa.camiseta * cantidad + totalAdicionalesAntesDescuento;
  const precioTotalCamisetas = Math.round(precioTotalCamisetasBase * (1 - descuento) * 100) / 100;
  const precioUnitarioBase = Math.round(precioTotalCamisetasBase / cantidad * 100) / 100;
  const precioUnitario = Math.round(precioTotalCamisetas / cantidad * 100) / 100;
  const precioUnitarioPrendas = prendasPersonalizadas.reduce((total, prenda) => {
    const precio = Number(prenda?.precioUnitario || 0);
    if (!Number.isFinite(precio) || precio < 0) throw new Error('El precio de una prenda personalizada no es válido.');
    return total + precio;
  }, 0);
  const totalPrendas = Math.round(precioUnitarioPrendas * cantidad * 100) / 100;
  const totalCamisetas = precioTotalCamisetas;
  return {
    cantidad,
    descuentoPorVolumen: descuento * 100,
    preciosAplicados: tarifa,
    adicionalesUnitarios,
    totalAdicionalesPersonalizacion: Math.round(totalAdicionalesAntesDescuento * (1 - descuento) * 100) / 100,
    cantidadConNombre,
    cantidadConNumeroEspalda,
    cantidadConNumeroFrente,
    precioCamisetaUnitario: tarifa.camiseta,
    precioUnitarioBase,
    precioUnitario,
    precioUnitarioConjunto: Math.round((precioUnitario + precioUnitarioPrendas) * 100) / 100,
    totalCamisetas,
    totalPrendas,
    total: Math.round((totalCamisetas + totalPrendas) * 100) / 100,
  };
}

module.exports = { calcularPrecioPersonalizado, PRECIOS_PERSONALIZACION_DEFAULT };
