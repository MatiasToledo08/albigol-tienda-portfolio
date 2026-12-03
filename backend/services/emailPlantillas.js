const ESTADOS_POSTVENTA = {
  recibida: 'Recibida',
  en_revision: 'En revisión',
  esperando_cliente: 'Esperando tu respuesta',
  aprobada: 'Aprobada',
  rechazada: 'No aprobada',
  resuelta: 'Resuelta',
};

const TIPOS_POSTVENTA = {
  cambio: 'Cambio',
  devolucion: 'Devolución',
  problema: 'Problema con el pedido',
};

const MOTIVOS_POSTVENTA = {
  cambio_talle: 'Cambio de talle',
  producto_danado: 'Producto con falla o daño',
  pedido_incorrecto: 'Producto o pedido incorrecto',
  no_era_lo_esperado: 'No era lo esperado',
  otro: 'Otro motivo',
};

const RESOLUCIONES_POSTVENTA = {
  sin_definir: 'Aún sin definir',
  cambio: 'Cambio de producto',
  reembolso: 'Reembolso',
  otra: 'Otra solución',
};

function textoSeguro(valor, maximo = 2000) {
  return String(valor || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maximo);
}

function htmlSeguro(valor) {
  return textoSeguro(valor).replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[caracter]);
}

function dinero(valor) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(Number(valor) || 0);
}

function numeroOrden(orden) {
  return String(orden?._id || '').slice(-8).toUpperCase() || '—';
}

function fechaArgentina(valor) {
  const fecha = new Date(valor || Date.now());
  return Number.isNaN(fecha.getTime())
    ? '—'
    : fecha.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'medium', timeStyle: 'short' });
}

function marcoCorreo({ titulo, nombre, introduccion, contenido, textoPlano }) {
  const nombreSeguro = htmlSeguro(nombre || 'cliente');
  const tituloSeguro = htmlSeguro(titulo);
  const introduccionSegura = htmlSeguro(introduccion);
  return {
    html: `<!doctype html><html lang="es"><body style="margin:0;background:#edf3f8;font-family:Arial,sans-serif;color:#17283b">
      <div style="max-width:680px;margin:24px auto;padding:0 14px">
        <div style="overflow:hidden;border:1px solid #d6e2ec;border-radius:16px;background:#ffffff;box-shadow:0 10px 28px rgba(16,42,67,.08)">
          <header style="padding:24px 28px;background:linear-gradient(130deg,#0c4773,#147fb0);color:#ffffff">
            <div style="font-size:12px;letter-spacing:2px;font-weight:700;opacity:.82">ALBIGOL · ATENCIÓN AL CLIENTE</div>
            <h1 style="font-size:24px;line-height:1.25;margin:10px 0 0">${tituloSeguro}</h1>
          </header>
          <main style="padding:24px 28px">
            <p style="font-size:15px;margin:0 0 10px">Hola, <strong>${nombreSeguro}</strong>.</p>
            <p style="font-size:15px;line-height:1.6;color:#45596d;margin:0 0 22px">${introduccionSegura}</p>
            ${contenido}
            <p style="font-size:13px;line-height:1.55;color:#64788b;margin:24px 0 0">Gracias por elegir ALBIGOL. Conservá este correo como referencia de tu gestión.</p>
          </main>
          <footer style="padding:15px 28px;background:#f5f8fb;color:#718397;font-size:12px">ALBIGOL · Indumentaria y artículos deportivos</footer>
        </div>
      </div>
    </body></html>`,
    text: `Hola ${textoSeguro(nombre || 'cliente', 100)},\n\n${textoSeguro(introduccion)}\n\n${textoPlano}\n\nGracias por elegir ALBIGOL. Conservá este correo como referencia de tu gestión.`,
  };
}

function bloqueDatos(filas) {
  const visibles = filas.filter(([, valor]) => valor !== undefined && valor !== null && String(valor).trim() !== '');
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 18px">${visibles.map(([etiqueta, valor]) => `
    <tr><td style="width:36%;padding:9px 10px;border-bottom:1px solid #e7edf2;color:#617589;font-size:13px;vertical-align:top">${htmlSeguro(etiqueta)}</td>
    <td style="padding:9px 10px;border-bottom:1px solid #e7edf2;color:#17283b;font-size:13px;font-weight:600;vertical-align:top">${htmlSeguro(valor)}</td></tr>`).join('')}</table>`;
}

function datosDireccion(direccion = {}, envio = {}) {
  const retiro = String(envio?.deliveredType || envio?.deliveryType || '').toUpperCase() === 'S';
  if (retiro) return [`Retiro`, [envio.agencyName, envio.agency].filter(Boolean).join(' · ') || 'Sucursal seleccionada'];
  const calle = [direccion.calle, direccion.numero].filter(Boolean).join(' ');
  const detalle = [direccion.pisoDepartamento, direccion.departamento && `Dpto. ${direccion.departamento}`].filter(Boolean).join(' · ');
  const localidad = [direccion.localidad, direccion.provincia].filter(Boolean).join(', ');
  const codigoPostal = direccion.codigoPostal ? `CP ${direccion.codigoPostal}` : '';
  return ['Destino de envío', [calle, detalle, localidad, codigoPostal].filter(Boolean).join(' · ') || 'Dirección informada en el checkout'];
}

function detallePersonalizado(item) {
  const personalizacion = item.personalizacion || {};
  const colores = personalizacion.colores || {};
  const integrantes = Array.isArray(item.detallesCustom) ? item.detallesCustom : [];
  const resumenIntegrantes = integrantes.map((integrante, indice) => {
    const nombre = textoSeguro(integrante.nombre || `Integrante ${indice + 1}`, 80);
    const numero = textoSeguro(integrante.numero, 4);
    const talle = textoSeguro(integrante.talle, 20);
    const rol = integrante.esArquero ? ' · Arquero' : '';
    return `${nombre}${numero ? ` · #${numero}` : ''}${talle ? ` · Talle ${talle}` : ''}${rol}`;
  });
  const prendas = Array.isArray(item.personalizacion?.equipacion?.prendasPersonalizadas)
    ? item.personalizacion.equipacion.prendasPersonalizadas.map((prenda) => `${prenda.tipo === 'pantalones' ? 'Pantalón' : 'Medias'} personalizados`)
    : [];
  const detalleDiseno = [
    personalizacion.modeloBase && `Modelo: ${personalizacion.modeloBase}`,
    [colores.principal && `principal ${colores.principal}`, colores.secundario && `secundario ${colores.secundario}`, colores.cuello && `cuello ${colores.cuello}`].filter(Boolean).length
      ? `Colores: ${[colores.principal && `principal ${colores.principal}`, colores.secundario && `secundario ${colores.secundario}`, colores.cuello && `cuello ${colores.cuello}`].filter(Boolean).join(', ')}`
      : '',
    item.incluyeSponsors ? 'Incluye patrocinadores' : '',
    personalizacion.frente?.tieneNumero && personalizacion.frente?.numero
      ? `Número en el pecho: ${personalizacion.frente.numero}${personalizacion.frente.ubicacion ? ` (${personalizacion.frente.ubicacion})` : ''}`
      : '',
    personalizacion.espalda?.nombre || personalizacion.espalda?.numero
      ? `Espalda: ${[personalizacion.espalda.nombre, personalizacion.espalda.numero && `#${personalizacion.espalda.numero}`].filter(Boolean).join(' ')}${personalizacion.espalda.tipografiaNombre || personalizacion.espalda.tipografiaNumero ? ` · Tipografía ${personalizacion.espalda.tipografiaNombre || personalizacion.espalda.tipografiaNumero}` : ''}`
      : '',
  ].filter(Boolean);
  return [...detalleDiseno, ...resumenIntegrantes, ...prendas];
}

function tablaProductos(orden) {
  const items = Array.isArray(orden?.productos) ? orden.productos : [];
  const filasTexto = [];
  const filasHtml = items.map((item) => {
    const nombre = textoSeguro(item.nombreProducto || item.camiseta?.nombre || 'Producto', 160);
    const variante = [item.talle && `Talle ${item.talle}`, item.color && `Color ${item.color}`, item.sku && `SKU ${item.sku}`].filter(Boolean).join(' · ');
    const grupo = textoSeguro(item.nombrePedido || orden.nombrePedido, 80);
    const custom = detallePersonalizado(item);
    const cantidad = Math.max(1, Number(item.cantidad) || 1);
    const subtotal = Number.isFinite(Number(item.precioCalculado))
      ? Number(item.precioCalculado)
      : (Number(item.precioUnitario) || 0) * cantidad;
    const detalles = [variante, grupo && `Pedido: ${grupo}`, ...custom].filter(Boolean);
    filasTexto.push(`• ${nombre} × ${cantidad}${variante ? ` · ${variante}` : ''} — ${dinero(subtotal)}${grupo ? `\n  Pedido: ${grupo}` : ''}${custom.length ? `\n  Personalización: ${custom.join('; ')}` : ''}`);
    return `<tr><td style="padding:12px 10px;border-bottom:1px solid #e7edf2;vertical-align:top"><strong>${htmlSeguro(nombre)}</strong>${detalles.length ? `<div style="margin-top:5px;color:#617589;font-size:12px;line-height:1.5">${detalles.map(htmlSeguro).join('<br>')}</div>` : ''}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e7edf2;text-align:center;vertical-align:top">${cantidad}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e7edf2;text-align:right;white-space:nowrap;vertical-align:top">${dinero(subtotal)}</td></tr>`;
  });
  return {
    html: `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 18px"><thead><tr style="background:#f4f8fb;color:#52677c;text-align:left;font-size:12px"><th style="padding:9px 10px">Producto y detalle</th><th style="padding:9px 10px;text-align:center">Cant.</th><th style="padding:9px 10px;text-align:right">Importe</th></tr></thead><tbody>${filasHtml.join('') || '<tr><td colspan="3" style="padding:12px">Sin productos detallados</td></tr>'}</tbody></table>`,
    text: filasTexto.join('\n'),
  };
}

function subtotalOrden(orden) {
  const subtotalGuardado = Number(orden?.subtotal);
  if (orden?.subtotal !== undefined && orden?.subtotal !== null && Number.isFinite(subtotalGuardado)) {
    return subtotalGuardado;
  }
  const items = Array.isArray(orden?.productos) ? orden.productos : [];
  if (items.length) {
    return items.reduce((acumulado, item) => {
      const cantidad = Math.max(1, Number(item.cantidad) || 1);
      const importe = Number.isFinite(Number(item.precioCalculado))
        ? Number(item.precioCalculado)
        : (Number(item.precioUnitario) || 0) * cantidad;
      return acumulado + importe;
    }, 0);
  }
  return Math.max(0, (Number(orden?.total) || 0) - (Number(orden?.costoEnvio) || 0) + (Number(orden?.descuentoMonto) || 0));
}

function crearEmailConfirmacionCompra(usuario, orden) {
  const productos = tablaProductos(orden);
  const subtotal = subtotalOrden(orden);
  const resumen = bloqueDatos([
    ['Número de pedido', `#${numeroOrden(orden)}`],
    ['Fecha', fechaArgentina(orden.fecha)],
    ['Pago', orden.paymentStatus === 'approved' ? 'Aprobado · Mercado Pago' : 'Pendiente de confirmación'],
    ['Estado de preparación', orden.estado || 'Pendiente'],
    datosDireccion(orden.direccionEnvio || {}, orden.envio || orden.envioCorreoArgentino || {}),
  ]);
  const totales = bloqueDatos([
    ['Subtotal', dinero(subtotal)],
    ['Descuento', Number(orden.descuentoMonto || 0) > 0 ? `−${dinero(orden.descuentoMonto)}` : 'Sin descuento'],
    ['Envío', dinero(orden.costoEnvio)],
    ['Total pagado', dinero(orden.total)],
  ]);
  const seguimiento = orden.correoArgentino?.trackingNumber
    ? `<p style="padding:12px 14px;border-radius:10px;background:#edf7fc;color:#17476a;font-size:13px"><strong>Seguimiento:</strong> ${htmlSeguro(orden.correoArgentino.trackingNumber)}</p>`
    : '';
  const textoPlano = `Pedido #${numeroOrden(orden)} · ${fechaArgentina(orden.fecha)}\nPago: ${orden.paymentStatus === 'approved' ? 'Aprobado' : 'Pendiente'}\n\nPRODUCTOS\n${productos.text}\n\nSubtotal: ${dinero(subtotal)}\nDescuento: ${dinero(orden.descuentoMonto)}\nEnvío: ${dinero(orden.costoEnvio)}\nTotal: ${dinero(orden.total)}\n\nEstado: ${orden.estado || 'Pendiente'}\n${datosDireccion(orden.direccionEnvio || {}, orden.envio || orden.envioCorreoArgentino || {}).join(': ')}`;
  const contenido = `<h2 style="font-size:16px;margin:0 0 10px;color:#173b5b">Resumen de la compra</h2>${resumen}<h2 style="font-size:16px;margin:20px 0 10px;color:#173b5b">Productos</h2>${productos.html}<h2 style="font-size:16px;margin:20px 0 10px;color:#173b5b">Totales</h2>${totales}${seguimiento}<p style="font-size:13px;line-height:1.55;color:#52677c">Podés revisar el estado y el detalle desde <strong>Mis compras</strong> en tu cuenta.</p>`;
  return {
    subject: `Compra confirmada · Pedido #${numeroOrden(orden)} · ALBIGOL`,
    ...marcoCorreo({ titulo: 'Recibimos tu compra', nombre: usuario.nombre, introduccion: 'Tu pago fue registrado. Te dejamos el detalle del pedido, sus productos y el destino indicado para el envío.', contenido, textoPlano }),
  };
}

function crearEmailActualizacionEntrega(usuario, orden) {
  const productos = tablaProductos(orden);
  const seguimiento = orden.correoArgentino?.trackingNumber || orden.envio?.trackingNumber || '';
  const contenido = `${bloqueDatos([
    ['Número de pedido', `#${numeroOrden(orden)}`],
    ['Fecha de compra', fechaArgentina(orden.fecha)],
    ['Estado actual', orden.estado || 'Pendiente'],
    ['Pago', orden.paymentStatus === 'approved' ? 'Aprobado' : (orden.paymentStatus || 'A confirmar')],
    ['Seguimiento', seguimiento],
    ['Total', dinero(orden.total)],
  ])}<h2 style="font-size:16px;margin:18px 0 10px;color:#173b5b">Productos del pedido</h2>${productos.html}<p style="font-size:13px;line-height:1.55;color:#52677c">También podés consultar el detalle actualizado desde <strong>Mis compras</strong>.</p>`;
  const textoPlano = `Pedido #${numeroOrden(orden)}\nEstado actual: ${orden.estado || 'Pendiente'}\nPago: ${orden.paymentStatus || 'A confirmar'}\nSeguimiento: ${seguimiento || 'Aún no informado'}\nTotal: ${dinero(orden.total)}\n\nProductos:\n${productos.text}`;
  return {
    subject: `Pedido #${numeroOrden(orden)} · ${orden.estado || 'Actualización'} · ALBIGOL`,
    ...marcoCorreo({ titulo: 'Actualización de tu pedido', nombre: usuario.nombre, introduccion: `El estado del pedido #${numeroOrden(orden)} cambió a ${orden.estado || 'Pendiente'}.`, contenido, textoPlano }),
  };
}

function datosSolicitud(solicitud) {
  return [
    ['Solicitud', `#${String(solicitud._id || '').slice(-8).toUpperCase()}`],
    ['Pedido asociado', `#${String(solicitud.orden?._id || solicitud.orden || '').slice(-8).toUpperCase()}`],
    ['Estado', ESTADOS_POSTVENTA[solicitud.estado] || solicitud.estado],
    ['Tipo', TIPOS_POSTVENTA[solicitud.tipo] || solicitud.tipo],
    ['Motivo', MOTIVOS_POSTVENTA[solicitud.motivo] || solicitud.motivo],
    ['Producto', solicitud.producto?.nombre || 'Producto'],
    ['Cantidad solicitada', solicitud.cantidad],
    ['Variante', [solicitud.producto?.talle && `Talle ${solicitud.producto.talle}`, solicitud.producto?.color && `Color ${solicitud.producto.color}`, solicitud.producto?.sku && `SKU ${solicitud.producto.sku}`].filter(Boolean).join(' · ')],
    ['Diseño personalizado', solicitud.producto?.personalizada ? 'Sí' : 'No'],
    ['Detalle del diseño', solicitud.producto?.detalleDiseno],
    ['Integrantes', (solicitud.producto?.integrantes || []).map((integrante) => `${integrante.nombre || 'Integrante'}${integrante.numero ? ` #${integrante.numero}` : ''}${integrante.talle ? ` · Talle ${integrante.talle}` : ''}${integrante.esArquero ? ' · Arquero' : ''}`).join(' / ')],
  ];
}

function descripcionSolicitud(solicitud) {
  const descripcion = textoSeguro(solicitud.descripcion);
  const integrantes = (solicitud.producto?.integrantes || []).map((integrante) => `${textoSeguro(integrante.nombre || 'Integrante', 80)}${integrante.numero ? ` #${textoSeguro(integrante.numero, 4)}` : ''}${integrante.talle ? ` · Talle ${textoSeguro(integrante.talle, 20)}` : ''}`);
  return { descripcion, integrantes };
}

function crearEmailSolicitudRecibida(usuario, solicitud) {
  const detalle = descripcionSolicitud(solicitud);
  const contenido = `${bloqueDatos(datosSolicitud(solicitud))}<h2 style="font-size:15px;margin:18px 0 8px;color:#173b5b">Lo que nos contaste</h2><div style="padding:13px 15px;border-radius:10px;background:#f4f8fb;color:#334c62;font-size:13px;line-height:1.6;white-space:pre-wrap">${htmlSeguro(detalle.descripcion)}</div>${detalle.integrantes.length ? `<p style="font-size:13px;color:#52677c"><strong>Integrantes:</strong> ${detalle.integrantes.map(htmlSeguro).join(' · ')}</p>` : ''}<p style="font-size:13px;line-height:1.6;color:#52677c">La solicitud quedó registrada para revisión. Este correo confirma la recepción; no significa que el cambio o reembolso ya esté aprobado. Vas a poder consultar las novedades en <strong>Mis compras</strong>.</p>`;
  const textoPlano = `${datosSolicitud(solicitud).map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n')}\n\nDescripción: ${detalle.descripcion}${detalle.integrantes.length ? `\nIntegrantes: ${detalle.integrantes.join(' · ')}` : ''}\n\nLa solicitud quedó registrada para revisión. Este correo confirma la recepción; no significa que el cambio o reembolso ya esté aprobado. Consultá las novedades en Mis compras.`;
  return {
    subject: `Solicitud recibida #${String(solicitud._id || '').slice(-8).toUpperCase()} · ALBIGOL`,
    ...marcoCorreo({ titulo: 'Recibimos tu solicitud', nombre: usuario.nombre, introduccion: 'Guardamos los datos de tu consulta de postventa y el equipo de ALBIGOL podrá revisarlos.', contenido, textoPlano }),
  };
}

function crearEmailActualizacionPostventa(usuario, solicitud, mensaje = '') {
  const respuesta = textoSeguro(mensaje);
  const estado = ESTADOS_POSTVENTA[solicitud.estado] || solicitud.estado;
  const resolucion = RESOLUCIONES_POSTVENTA[solicitud.resolucion] || '';
  const detalle = descripcionSolicitud(solicitud);
  const contenido = `${bloqueDatos(datosSolicitud(solicitud))}<h2 style="font-size:15px;margin:18px 0 8px;color:#173b5b">Tu consulta</h2><div style="padding:13px 15px;border-radius:10px;background:#f4f8fb;color:#334c62;font-size:13px;line-height:1.6;white-space:pre-wrap">${htmlSeguro(detalle.descripcion)}</div>${resolucion !== 'Aún sin definir' ? `<p style="padding:12px 14px;border-radius:10px;background:#edf7fc;color:#17476a;font-size:13px"><strong>Resolución indicada:</strong> ${htmlSeguro(resolucion)}</p>` : ''}${respuesta ? `<h2 style="font-size:15px;margin:18px 0 8px;color:#173b5b">Mensaje del equipo</h2><div style="padding:13px 15px;border-radius:10px;background:#f4f8fb;color:#334c62;font-size:13px;line-height:1.6;white-space:pre-wrap">${htmlSeguro(respuesta)}</div>` : ''}<p style="font-size:13px;line-height:1.55;color:#52677c">Revisá el seguimiento de esta solicitud desde <strong>Mis compras</strong>. Si necesitamos información adicional, te lo indicaremos en una actualización.</p>`;
  const textoPlano = `${datosSolicitud(solicitud).map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n')}\nEstado: ${estado}${resolucion !== 'Aún sin definir' ? `\nResolución indicada: ${resolucion}` : ''}${respuesta ? `\n\nMensaje del equipo:\n${respuesta}` : ''}\n\nConsultá el seguimiento desde Mis compras.`;
  return {
    subject: `Novedades de tu solicitud #${String(solicitud._id || '').slice(-8).toUpperCase()} · ALBIGOL`,
    ...marcoCorreo({ titulo: `Solicitud ${estado.toLocaleLowerCase('es')}`, nombre: usuario.nombre, introduccion: `Hay una actualización para tu solicitud de postventa asociada al pedido #${String(solicitud.orden?._id || solicitud.orden || '').slice(-8).toUpperCase()}.`, contenido, textoPlano }),
  };
}

function crearEmailAvisoAdminPostventa(usuario, solicitud, mensaje = '') {
  const detalle = descripcionSolicitud(solicitud);
  const contenido = `${bloqueDatos([
    ...datosSolicitud(solicitud),
    ['Cliente', usuario.nombre || 'Cliente'],
    ['Correo', usuario.email || ''],
  ])}<h2 style="font-size:15px;margin:18px 0 8px;color:#173b5b">Descripción</h2><div style="padding:13px 15px;border-radius:10px;background:#f4f8fb;color:#334c62;font-size:13px;line-height:1.6;white-space:pre-wrap">${htmlSeguro(detalle.descripcion)}</div>${mensaje ? `<p style="font-size:13px"><strong>Mensaje:</strong> ${htmlSeguro(mensaje)}</p>` : ''}<p style="font-size:13px;color:#52677c">Ingresá a Administración → Postventa para responder y actualizar el seguimiento.</p>`;
  const textoPlano = `${datosSolicitud(solicitud).map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n')}\nCliente: ${usuario.nombre || 'Cliente'} · ${usuario.email || ''}\nDescripción: ${detalle.descripcion}${mensaje ? `\nMensaje: ${mensaje}` : ''}`;
  return {
    subject: `Postventa #${String(solicitud._id || '').slice(-8).toUpperCase()} · Pedido #${String(solicitud.orden?._id || solicitud.orden || '').slice(-8).toUpperCase()}`,
    ...marcoCorreo({ titulo: 'Solicitud de postventa', nombre: 'Equipo ALBIGOL', introduccion: 'Se registró una actividad nueva que requiere seguimiento del equipo.', contenido, textoPlano }),
  };
}

module.exports = {
  crearEmailConfirmacionCompra,
  crearEmailActualizacionEntrega,
  crearEmailSolicitudRecibida,
  crearEmailActualizacionPostventa,
  crearEmailAvisoAdminPostventa,
};
