/**
 * Manuales de ayuda por proceso.
 * body: HTML seguro generado por la aplicación.
 */

const SECCION_EXCEL = {
  id: 'excel',
  title: 'Importar desde Excel',
  body: `
    <p>Carga masiva con plantilla de <strong>dos hojas</strong>: <code>Cliente</code> y <code>Detalle</code>.</p>
    <h4>Hoja Cliente</h4>
    <table class="help-table">
      <tr><th>Columna</th><th>Descripción</th></tr>
      <tr><td><code>n_factura</code></td><td>Número de factura. Vacío = consecutivo automático (una factura).</td></tr>
      <tr><td><code>nit</code></td><td>Documento del cliente (debe existir en Terceros).</td></tr>
      <tr><td><code>tipo_doc</code></td><td>Tipo documento DIAN (ej. <code>31</code> NIT). Opcional, default 31.</td></tr>
    </table>
    <h4>Hoja Detalle</h4>
    <table class="help-table">
      <tr><th>Columna</th><th>Descripción</th></tr>
      <tr><td><code>n_factura</code></td><td>Mismo criterio que en Cliente. Debe coincidir en ambas hojas si se usa.</td></tr>
      <tr><td><code>codigo</code></td><td>Código del servicio en catálogo.</td></tr>
      <tr><td><code>cantidad</code></td><td>Cantidad a facturar (&gt; 0).</td></tr>
    </table>
    <h4>Modos de importación</h4>
    <ul>
      <li><strong>n_factura vacío:</strong> crea una factura con el siguiente consecutivo disponible.</li>
      <li><strong>n_factura con número:</strong> importa varias facturas; los números deben ser consecutivos desde el siguiente disponible (ej. 100, 101, 102).</li>
      <li>No mezcle filas con y sin <code>n_factura</code>.</li>
      <li>Precio e IVA siempre se toman del catálogo de servicios.</li>
    </ul>
    <h4>Pasos</h4>
    <ol>
      <li>Seleccione la sede en el formulario.</li>
      <li>Pulse <strong>Importar Excel</strong> y descargue la plantilla si es necesario.</li>
      <li>Complete las hojas y suba el archivo.</li>
      <li>Revise la vista previa y confirme.</li>
    </ol>
  `,
};

const SECCION_API = {
  id: 'api',
  title: 'API externa (integración JSON)',
  body: `
    <p>Permite que un sistema externo cree facturas enviando JSON. Requiere <strong>API Key</strong> por empresa.</p>
    <h4>Autenticación</h4>
    <pre class="help-pre">POST /api/integracion/facturas
Header: X-API-Key: sion_&lt;clave&gt;
Content-Type: application/json</pre>
    <p>La clave se genera una sola vez (superadmin o script <code>generar-api-key.js</code>).</p>
    <h4>Una factura (consecutivo automático)</h4>
    <pre class="help-pre">{
  "sede_id": 1,
  "tipo_documento": "01",
  "forma_pago": "1",
  "medio_pago": "10",
  "cliente": { "nit": "900123456", "tipo_doc": "31" },
  "detalle": [
    { "codigo": "SERV-001", "cantidad": 2 }
  ]
}</pre>
    <h4>Varias facturas con n_factura</h4>
    <pre class="help-pre">{
  "sede_id": 1,
  "facturas": [
    {
      "n_factura": 100,
      "cliente": { "nit": "900123456" },
      "detalle": [{ "codigo": "SERV-001", "cantidad": 1 }]
    },
    {
      "n_factura": 101,
      "cliente": { "nit": "800111222" },
      "detalle": [{ "codigo": "PROD-015", "cantidad": 3 }]
    }
  ]
}</pre>
    <h4>Reglas</h4>
    <ul>
      <li>Cliente (<code>nit</code>) debe existir en Terceros activos.</li>
      <li>Detalle por <code>codigo</code> de servicio activo; precio e IVA del catálogo.</li>
      <li>Alternativa a <code>sede_id</code>: <code>sede_codigo</code>.</li>
      <li>Con <code>n_factura</code> los números deben ser consecutivos; sin él, el sistema asigna consecutivos en orden.</li>
      <li>Respuesta 201 incluye <code>numero_completo</code>, total y estado <code>borrador</code>.</li>
    </ul>
    <p>Health check: <code>GET /api/integracion/health</code> con la misma API Key.</p>
  `,
};

export const MANUALES = {
  dashboard: {
    title: 'Dashboard',
    icon: 'dashboard',
    sections: [
      {
        id: 'general',
        title: 'Panel principal',
        body: `
          <p>Desde el dashboard accede a los módulos de la empresa seleccionada. Si eres <strong>superadmin</strong>, primero elige una empresa para operar.</p>
          <ul>
            <li>Las tarjetas muestran resumen de facturas y estado DIAN.</li>
            <li>El menú lateral concentra sedes, catálogos, facturación y notas.</li>
            <li>Los badges indican ambiente DIAN (habilitación / producción) y modo demostración.</li>
          </ul>
        `,
      },
    ],
  },

  sedes: {
    title: 'Sedes',
    icon: 'store',
    sections: [
      {
        id: 'general',
        title: 'Puntos de emisión',
        body: `
          <p>Las <strong>sedes</strong> son los puntos desde los cuales se emiten facturas. Cada sede tiene código, nombre y ubicación geográfica.</p>
          <ul>
            <li>Una sede activa es requerida para crear facturas.</li>
            <li>Cada sede se asocia a una resolución DIAN de facturación.</li>
            <li>Solo <strong>superadmin</strong> puede crear, editar o eliminar sedes.</li>
            <li>Admin y usuario consultan las sedes en solo lectura.</li>
          </ul>
        `,
      },
      {
        id: 'pasos',
        title: 'Configuración recomendada',
        body: `
          <ol>
            <li>Cree la sede con código único (ej. <code>PRIN</code>).</li>
            <li>Complete departamento y municipio desde las listas.</li>
            <li>Asigne una resolución DIAN activa para esa sede.</li>
          </ol>
        `,
      },
    ],
  },

  resoluciones: {
    title: 'Resoluciones DIAN',
    icon: 'verified',
    sections: [
      {
        id: 'general',
        title: 'Autorización de numeración',
        body: `
          <p>La resolución define el prefijo y rango de consecutivos autorizados por la DIAN para facturas de venta.</p>
          <ul>
            <li>Debe estar <strong>activa</strong> y <strong>vigente</strong> para facturar.</li>
            <li>Incluya la <strong>clave técnica</strong> DIAN; es obligatoria al enviar documentos.</li>
            <li>El sistema muestra cuántos consecutivos quedan disponibles.</li>
            <li>Las notas crédito/débito usan numeración propia por sede, independiente de esta resolución.</li>
          </ul>
        `,
      },
      {
        id: 'pasos',
        title: 'Antes de facturar',
        body: `
          <ol>
            <li>Verifique prefijo, rango inicial/final y fecha de vencimiento.</li>
            <li>Asocie la resolución a la sede correcta y tipo de documento <code>01</code>.</li>
            <li>Confirme que el consecutivo actual no haya agotado el rango.</li>
          </ol>
        `,
      },
    ],
  },

  terceros: {
    title: 'Terceros (clientes)',
    icon: 'contacts',
    sections: [
      {
        id: 'general',
        title: 'Catálogo de clientes',
        body: `
          <p>Registre aquí los clientes que aparecerán en facturas, importaciones Excel y API externa.</p>
          <ul>
            <li>Tipo documento, NIT/CC, razón social y datos de contacto son obligatorios para facturar.</li>
            <li>El DV del NIT se calcula automáticamente cuando aplica.</li>
            <li>Solo terceros <strong>activos</strong> pueden usarse en facturación.</li>
            <li>Admin y superadmin gestionan el catálogo; el usuario de facturación solo consume clientes existentes.</li>
          </ul>
        `,
      },
      {
        id: 'pasos',
        title: 'Crear un cliente',
        body: `
          <ol>
            <li>Pulse <strong>Nuevo Tercero</strong>.</li>
            <li>Seleccione tipo <em>cliente</em> y complete documento y razón social.</li>
            <li>Indique departamento y municipio desde las listas (códigos DIVIPOLA).</li>
            <li>Guarde. El cliente quedará disponible al emitir facturas.</li>
          </ol>
        `,
      },
    ],
  },

  servicios: {
    title: 'Servicios y productos',
    icon: 'sell',
    sections: [
      {
        id: 'general',
        title: 'Catálogo de ítems',
        body: `
          <p>Define los productos o servicios facturables con código, precio e IVA.</p>
          <ul>
            <li>El <strong>código</strong> es la referencia usada en Excel, API externa y al armar facturas.</li>
            <li>Precio e IVA se toman del catálogo; el usuario de facturación no puede alterarlos.</li>
            <li>Servicios inactivos no aparecen en nuevas facturas ni importaciones.</li>
          </ul>
        `,
      },
      {
        id: 'pasos',
        title: 'Alta de servicio',
        body: `
          <ol>
            <li>Pulse <strong>Nuevo Servicio</strong>.</li>
            <li>Asigne un código único (ej. <code>SERV-001</code>).</li>
            <li>Defina precio unitario y porcentaje de IVA.</li>
            <li>Guarde. El ítem estará listo para facturar o importar.</li>
          </ol>
        `,
      },
    ],
  },

  facturas: {
    title: 'Facturación',
    icon: 'receipt_long',
    sections: [
      {
        id: 'general',
        title: 'Listado de facturas',
        body: `
          <p>Consulte todas las facturas emitidas, su estado DIAN y acciones disponibles.</p>
          <ul>
            <li><strong>Borrador:</strong> creada, pendiente de envío a DIAN.</li>
            <li><strong>Enviada / Aprobada / Rechazada:</strong> según respuesta DIAN.</li>
            <li>Desde aquí puede enviar a DIAN, consultar estado, descargar PDF y enviar correo (cuando esté aprobada).</li>
            <li>El rol <strong>usuario</strong> crea facturas; admin y superadmin ven el listado en solo lectura.</li>
          </ul>
        `,
      },
      {
        id: 'nueva',
        title: 'Nueva factura manual',
        body: `
          <ol>
            <li>Pulse <strong>Nueva Factura</strong> (requiere resolución activa y consecutivos disponibles).</li>
            <li>Seleccione sede, fecha y forma de pago.</li>
            <li>Elija el cliente del catálogo o complete datos manualmente.</li>
            <li>Agregue líneas buscando servicios; ajuste cantidades.</li>
            <li>Revise totales y pulse <strong>Crear Factura</strong>.</li>
            <li>Desde el listado, envíe la factura a la DIAN.</li>
          </ol>
        `,
      },
      SECCION_EXCEL,
      SECCION_API,
    ],
  },

  notas: {
    title: 'Notas crédito / débito',
    icon: 'note_alt',
    sections: [
      {
        id: 'general',
        title: 'Notas electrónicas',
        body: `
          <p>Las notas modifican o complementan facturas ya emitidas.</p>
          <ul>
            <li><strong>Nota crédito (91):</strong> descuentos, devoluciones o anulaciones parciales.</li>
            <li>Debe referenciar una factura aprobada o enviada.</li>
            <li>El IVA se calcula automáticamente según la factura de referencia cuando aplica.</li>
            <li>Flujo similar a facturas: crear → enviar DIAN → PDF / correo.</li>
          </ul>
        `,
      },
      {
        id: 'pasos',
        title: 'Crear nota crédito',
        body: `
          <ol>
            <li>Pulse <strong>Nueva Nota</strong>.</li>
            <li>Busque la factura de referencia por número.</li>
            <li>Seleccione concepto de corrección DIAN.</li>
            <li>Indique el total a descontar; subtotal e IVA se calculan solos si la factura tenía IVA.</li>
            <li>Guarde y envíe a DIAN desde el listado.</li>
          </ol>
        `,
      },
    ],
  },

  usuarios: {
    title: 'Usuarios',
    icon: 'people',
    sections: [
      {
        id: 'general',
        title: 'Accesos al sistema',
        body: `
          <ul>
            <li><strong>Superadmin:</strong> todas las empresas y configuración global.</li>
            <li><strong>Admin:</strong> catálogos y consulta de documentos; no crea facturas.</li>
            <li><strong>Usuario:</strong> emite facturas y notas; solo modifica cantidades en detalle.</li>
          </ul>
          <p>El admin principal de la empresa puede gestionar usuarios si fue habilitado por superadmin.</p>
        `,
      },
    ],
  },

  cias: {
    title: 'Empresas',
    icon: 'business',
    sections: [
      {
        id: 'general',
        title: 'Gestión multi-empresa',
        body: `
          <p>Panel superadmin para crear y administrar empresas (CIAs) del sistema.</p>
          <ul>
            <li>Cada empresa tiene NIT, ambiente DIAN y configuración independiente.</li>
            <li>Tras seleccionar una empresa en el dashboard, opera en su contexto.</li>
          </ul>
        `,
      },
    ],
  },

  'admin-config': {
    title: 'Configuración de empresa',
    icon: 'settings',
    sections: [
      {
        id: 'general',
        title: 'Administración',
        body: `
          <p>Configure certificado digital, DIAN, correo, logos y plantillas PDF por empresa.</p>
          <ul>
            <li><strong>Certificado .pfx:</strong> necesario para firmar XML.</li>
            <li><strong>DIAN:</strong> software ID, ambiente, rutas XML.</li>
            <li><strong>Integración API:</strong> genere la API Key desde administración para conectar sistemas externos.</li>
          </ul>
        `,
      },
      SECCION_API,
    ],
  },

  'admin-licencias': {
    title: 'Licencias',
    icon: 'vpn_key',
    sections: [
      {
        id: 'general',
        title: 'Control de licencias',
        body: `
          <p>Gestione vigencia y límites de uso por empresa.</p>
          <ul>
            <li>Defina fechas de inicio y fin del plan.</li>
            <li>Configure tope mensual de facturas si aplica.</li>
            <li>Estados: activa, vencida o suspendida.</li>
          </ul>
        `,
      },
    ],
  },

  'admin-dian-log': {
    title: 'Log DIAN',
    icon: 'history',
    sections: [
      {
        id: 'general',
        title: 'Historial de envíos',
        body: `
          <p>Consulte el registro de comunicaciones con la DIAN: XML enviados, respuestas y errores.</p>
          <p>Útil para diagnosticar rechazos o validar aprobaciones en ambiente de habilitación o producción.</p>
        `,
      },
    ],
  },

  'admin-geo': {
    title: 'Geografía DIVIPOLA',
    icon: 'map',
    sections: [
      {
        id: 'general',
        title: 'Departamentos y municipios',
        body: `
          <p>Catálogo geográfico usado en sedes, terceros y facturas.</p>
          <ul>
            <li>Sincronice desde fuente DIVIPOLA cuando haya actualizaciones.</li>
            <li>Los usuarios seleccionan departamento y municipio desde listas; no digiten códigos manualmente.</li>
          </ul>
        `,
      },
    ],
  },
};

export function getManual(id) {
  if (id === 'factura-nueva') {
    return {
      title: 'Nueva factura',
      icon: 'receipt_long',
      sections: [
        {
          id: 'general',
          title: 'Formulario de emisión',
          body: `
            <p>Complete los datos para crear una factura en estado <strong>borrador</strong>. El consecutivo se asigna al guardar según la resolución de la sede.</p>
            <ul>
              <li><strong>Datos generales:</strong> sede, tipo documento, fecha, forma y medio de pago.</li>
              <li><strong>Cliente:</strong> búsqueda en catálogo o captura manual.</li>
              <li><strong>Detalle:</strong> servicios con cantidades; totales calculados automáticamente.</li>
              <li>Use <strong>Importar Excel</strong> para cargar cliente y líneas desde plantilla.</li>
            </ul>
          `,
        },
        SECCION_EXCEL,
        SECCION_API,
      ],
    };
  }
  return MANUALES[id] || null;
}
