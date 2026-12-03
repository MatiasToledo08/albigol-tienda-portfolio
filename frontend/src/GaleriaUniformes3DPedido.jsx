import React from 'react';
import ImagenAmpliable from './ImagenAmpliable';
import { obtenerConfiguracion3DPedido } from './configuracion3DPedido';

export default function GaleriaUniformes3DPedido({ item }) {
  const jugadores = Array.isArray(item?.detallesCustom) ? item.detallesCustom : [];
  if (!item?.esPersonalizada || jugadores.length < 2) return null;

  return <div className="pedido-uniformes-3d">
    <div className="pedido-uniformes-3d-heading"><span className="pedido-uniformes-3d-titulo">Uniforme de cada integrante</span><small>{jugadores.length} diseños · Seleccioná una vista para ampliar</small></div>
    <div className="pedido-uniformes-3d-lista">
      {jugadores.map((jugador, indice) => {
        const imagen = jugador.imagenUniforme3D || jugador.imagenFrente || jugador.imagenEspalda;
        if (!imagen) return null;
        const etiqueta = `${jugador.nombre || `Integrante ${indice + 1}`}${jugador.numero ? ` · #${jugador.numero}` : ''}${jugador.talle ? ` · Talle ${jugador.talle}` : ''}${jugador.esArquero ? ' · Arquero' : ''}`;
        return <figure key={jugador.id || indice}>
          <ImagenAmpliable
            src={imagen}
            alt={`${etiqueta} · uniforme personalizado`}
            className="pedido-uniforme-3d-trigger"
            configuracion3D={obtenerConfiguracion3DPedido(item, jugador)}
          />
          <figcaption>{etiqueta}</figcaption>
        </figure>;
      })}
    </div>
  </div>;
}
