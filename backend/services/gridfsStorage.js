const crypto = require('crypto');

const GRIDFS_BUCKET_NAME = 'albigolMedia';
const bucketsPorConexion = new WeakMap();

function obtenerBucketGridFS(mongoose) {
  const conexion = mongoose.connection;
  if (conexion.readyState !== 1 || !conexion.db) {
    throw new Error('MongoDB debe estar conectado para guardar o leer imágenes.');
  }

  let bucket = bucketsPorConexion.get(conexion);
  if (!bucket) {
    bucket = new mongoose.mongo.GridFSBucket(conexion.db, { bucketName: GRIDFS_BUCKET_NAME });
    bucketsPorConexion.set(conexion, bucket);
  }
  return bucket;
}

function crearAlmacenamientoGridFS(mongoose) {
  return {
    _handleFile(req, file, callback) {
      let uploadStream;
      let callbackLlamado = false;
      const terminar = (error, resultado) => {
        if (callbackLlamado) return;
        callbackLlamado = true;
        callback(error, resultado);
      };

      try {
        const extensiones = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
        const nombre = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extensiones[file.mimetype] || ''}`;
        uploadStream = obtenerBucketGridFS(mongoose).openUploadStream(nombre, {
          metadata: { contentType: file.mimetype, source: 'upload' },
        });

        const errorDeLectura = (error) => {
          uploadStream.destroy(error);
          terminar(error);
        };
        file.stream.once('error', errorDeLectura);
        uploadStream.once('error', (error) => terminar(error));
        uploadStream.once('finish', () => {
          file.stream.removeListener('error', errorDeLectura);
          terminar(null, {
            id: uploadStream.id,
            filename: uploadStream.filename,
            size: uploadStream.length,
          });
        });
        file.stream.pipe(uploadStream);
      } catch (error) {
        if (uploadStream) uploadStream.destroy();
        terminar(error);
      }
    },

    _removeFile(req, file, callback) {
      if (!file.id) return callback(null);
      try {
        obtenerBucketGridFS(mongoose).delete(file.id).then(() => callback(null)).catch(callback);
      } catch (error) {
        callback(error);
      }
    },
  };
}

module.exports = { GRIDFS_BUCKET_NAME, obtenerBucketGridFS, crearAlmacenamientoGridFS };
