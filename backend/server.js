require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth.routes');
const ciaRoutes = require('./routes/cia.routes');
const sedesRoutes = require('./routes/sedes.routes');
const resolucionesRoutes = require('./routes/resoluciones.routes');
const facturasRoutes = require('./routes/facturas.routes');
const notasRoutes = require('./routes/notas.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const tercerosRoutes = require('./routes/terceros.routes');
const serviciosRoutes = require('./routes/servicios.routes');
const geoRoutes = require('./routes/geo.routes');
const adminRoutes = require('./routes/admin.routes');
const empresaRoutes = require('./routes/empresa.routes');
const integracionRoutes = require('./routes/integracion.routes');
const { authMiddleware, empresaContext, ensureCiaIdParam } = require('./middleware/auth');

process.on('uncaughtException', (err) => {
  console.error('[FATAL] Error no capturado:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Promesa rechazada no manejada:', reason);
});

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rutas API
app.use('/api/auth', authRoutes);
app.use('/api/cias', ciaRoutes);
app.use('/api/cias/:ciaId/sedes', sedesRoutes);
app.use('/api/cias/:ciaId/resoluciones', resolucionesRoutes);
app.use('/api/cias/:ciaId/facturas', facturasRoutes);
app.use('/api/cias/:ciaId/notas', notasRoutes);
app.use('/api/cias/:ciaId/usuarios', usuariosRoutes);
app.use('/api/cias/:ciaId/terceros', tercerosRoutes);
app.use('/api/cias/:ciaId/servicios', serviciosRoutes);
app.use('/api/empresa/sedes', authMiddleware, empresaContext, ensureCiaIdParam, sedesRoutes);
app.use('/api/empresa/resoluciones', authMiddleware, empresaContext, ensureCiaIdParam, resolucionesRoutes);
app.use('/api/empresa/facturas', authMiddleware, empresaContext, ensureCiaIdParam, facturasRoutes);
app.use('/api/empresa/notas', authMiddleware, empresaContext, ensureCiaIdParam, notasRoutes);
app.use('/api/empresa/usuarios', authMiddleware, empresaContext, ensureCiaIdParam, usuariosRoutes);
app.use('/api/empresa/terceros', authMiddleware, empresaContext, ensureCiaIdParam, tercerosRoutes);
app.use('/api/empresa/servicios', authMiddleware, empresaContext, ensureCiaIdParam, serviciosRoutes);
app.use('/api/empresa', empresaRoutes);
app.use('/api/integracion', integracionRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Servidor SION escuchando en puerto ${PORT}`);
  console.log(`API: http://localhost:${PORT}/api`);
});
