const path = require('path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const Camiseta = require('../models/Camiseta');

const productosDemo = [
  {
    nombre: 'Camiseta celeste y blanca · Demo',
    categoriaProducto: 'camiseta-futbol',
    tipoCamiseta: 'Selección',
    novedad: true,
    categorias: ['edicion-especial'],
    temporada: '2026',
    marca: 'ALBIGOL Demo',
    equipo: 'Selección de muestra',
    precio: 35000,
    imagen: '/images/demo/camiseta-celeste.svg',
    descripcion: 'Artículo ficticio para recorrer el catálogo de muestra. No corresponde a una venta real.',
    stock: 16,
    talles: ['S', 'M', 'L', 'XL'],
    colores: ['Celeste y blanco'],
    stockPorTalle: ['S', 'M', 'L', 'XL'].map((talle) => ({ talle, color: 'Celeste y blanco', sku: `DEMO-CEL-${talle}`, stock: 4 })),
  },
  {
    nombre: 'Camiseta azul · Demo',
    categoriaProducto: 'camiseta-futbol',
    tipoCamiseta: 'Club',
    novedad: true,
    temporada: '2025',
    marca: 'ALBIGOL Demo',
    equipo: 'Club de muestra',
    precio: 32000,
    imagen: '/images/demo/camiseta-azul.svg',
    descripcion: 'Artículo ficticio para recorrer el catálogo de muestra. No corresponde a una venta real.',
    stock: 16,
    talles: ['S', 'M', 'L', 'XL'],
    colores: ['Azul marino'],
    stockPorTalle: ['S', 'M', 'L', 'XL'].map((talle) => ({ talle, color: 'Azul marino', sku: `DEMO-AZU-${talle}`, stock: 4 })),
  },
  {
    nombre: 'Camiseta retro · Demo',
    categoriaProducto: 'camiseta-futbol',
    tipoCamiseta: 'Retro',
    novedad: false,
    categorias: ['retro'],
    temporada: '1986',
    marca: 'ALBIGOL Demo',
    equipo: 'Club de muestra',
    precio: 38000,
    imagen: '/images/demo/camiseta-retro.svg',
    descripcion: 'Artículo ficticio para recorrer el catálogo de muestra. No corresponde a una venta real.',
    stock: 16,
    talles: ['S', 'M', 'L', 'XL'],
    colores: ['Marfil', 'Celeste'],
    stockPorTalle: ['S', 'M', 'L', 'XL'].map((talle) => ({ talle, color: 'Marfil', sku: `DEMO-RET-${talle}`, stock: 4 })),
  },
];

async function asegurarCatalogoDemo() {
  const cantidad = await Camiseta.countDocuments();
  if (cantidad === 0) {
    await Camiseta.insertMany(productosDemo);
    console.log('Catálogo de demostración cargado: 3 productos ficticios.');
  } else {
    console.log(`Se encontraron ${cantidad} productos; se conserva el catálogo existente.`);
  }
}

async function cargarCatalogoDemo() {
  const conexionYaAbierta = mongoose.connection.readyState === 1;
  if (!conexionYaAbierta) {
    if (!process.env.MONGO_URI) throw new Error('Falta configurar MONGO_URI.');
    await mongoose.connect(process.env.MONGO_URI);
  }

  try {
    await asegurarCatalogoDemo();
  } finally {
    if (!conexionYaAbierta && mongoose.connection.readyState !== 0) await mongoose.disconnect();
  }
}

if (require.main === module) {
  cargarCatalogoDemo().catch((error) => {
    console.error('No se pudo cargar el catálogo de demostración:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { asegurarCatalogoDemo, cargarCatalogoDemo };
