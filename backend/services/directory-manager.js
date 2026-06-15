const fs = require('fs');
const path = require('path');

const DATA_ROOT = path.join(__dirname, '..', 'data', 'clientes');

const SUBDIRS = [
  'cert',
  'xml/enviados',
  'xml/recibidos',
  'xml/borradores',
  'pdf',
  'config',
  'config/logos',
  'config/formatos',
];

function getClientDir(nit) {
  return path.join(DATA_ROOT, nit);
}

function createClientDirectories(nit) {
  const baseDir = getClientDir(nit);

  for (const sub of SUBDIRS) {
    const fullPath = path.join(baseDir, sub);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
    }
  }

  return {
    base: baseDir,
    cert: path.join(baseDir, 'cert'),
    xmlEnviados: path.join(baseDir, 'xml', 'enviados'),
    xmlRecibidos: path.join(baseDir, 'xml', 'recibidos'),
    xmlBorradores: path.join(baseDir, 'xml', 'borradores'),
    pdf: path.join(baseDir, 'pdf'),
    config: path.join(baseDir, 'config'),
    logos: path.join(baseDir, 'config', 'logos'),
    formatos: path.join(baseDir, 'config', 'formatos'),
  };
}

function listFormatos(nit) {
  const formatosDir = path.join(getClientDir(nit), 'config', 'formatos');
  if (!fs.existsSync(formatosDir)) return [];

  return fs.readdirSync(formatosDir)
    .filter(f => /\.(html|htm|pdf)$/i.test(f))
    .map(f => {
      const filePath = path.join(formatosDir, f);
      const stats = fs.statSync(filePath);
      return { nombre: f, tamano: stats.size, modificado: stats.mtime };
    });
}

function verifyClientDirectories(nit) {
  const baseDir = getClientDir(nit);
  const status = { exists: fs.existsSync(baseDir), dirs: {} };

  for (const sub of SUBDIRS) {
    const fullPath = path.join(baseDir, sub);
    status.dirs[sub] = fs.existsSync(fullPath);
  }

  return status;
}

function listCertificates(nit) {
  const certDir = path.join(getClientDir(nit), 'cert');
  if (!fs.existsSync(certDir)) return [];

  return fs.readdirSync(certDir)
    .filter(f => /\.(p12|pfx|pem|cer)$/i.test(f))
    .map(f => {
      const filePath = path.join(certDir, f);
      const stats = fs.statSync(filePath);
      return {
        nombre: f,
        tamano: stats.size,
        modificado: stats.mtime,
      };
    });
}

function deleteClientDirectories(nit) {
  const baseDir = getClientDir(nit);
  if (fs.existsSync(baseDir)) {
    fs.rmSync(baseDir, { recursive: true, force: true });
    return true;
  }
  return false;
}

module.exports = {
  DATA_ROOT,
  getClientDir,
  createClientDirectories,
  verifyClientDirectories,
  listCertificates,
  listFormatos,
  deleteClientDirectories,
};
