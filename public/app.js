const API = ''; // Cambiar a 'https://tu-app.up.railway.app' cuando se despliegue
let ventaItems = [];
let charts = {};
let currentUser = null;

const $ = id => document.getElementById(id);
const fmt = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function toast(msg, type = 'success') {
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  $('toastContainer').appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function openModal(id) { $(id).classList.add('show'); }
function closeModal(id) { $(id).classList.remove('show'); }
function getToken() { return localStorage.getItem('token'); }

async function api(path, opts = {}) {
  const token = getToken();
  opts.headers = { 'Content-Type': 'application/json', ...opts.headers };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (opts.body && typeof opts.body === 'object') opts.body = JSON.stringify(opts.body);
  const res = await fetch(API + path, opts);
  if (res.status === 401) { handleLogout(); throw new Error('Sesión expirada'); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error');
  return data;
}

// ==================== AUTH ====================
async function handleLogin(e) {
  e.preventDefault();
  const btn = $('loginBtn');
  btn.disabled = true;
  btn.textContent = 'Ingresando...';
  $('loginError').style.display = 'none';
  try {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: $('loginUsuario').value, password: $('loginPassword').value })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    currentUser = data.user;
    showApp();
  } catch (e) {
    $('loginError').textContent = e.message;
    $('loginError').style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Iniciar Sesión';
  }
}

function handleLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  currentUser = null;
  document.body.classList.remove('role-admin');
  $('loginContainer').style.display = 'flex';
  $('appContainer').style.display = 'none';
  $('loginUsuario').value = '';
  $('loginPassword').value = '';
}

function showApp() {
  $('loginContainer').style.display = 'none';
  $('appContainer').style.display = 'flex';
  document.body.style.display = 'block';
  $('userName').textContent = currentUser.nombre;
  $('userRole').textContent = currentUser.rol === 'admin' ? 'Administrador' : 'Vendedor';
  $('userAvatar').textContent = currentUser.nombre.charAt(0).toUpperCase();
  document.body.classList.remove('role-admin');
  if (currentUser.rol === 'admin') document.body.classList.add('role-admin');
  loadDashboard();
}

function checkAuth() {
  const token = getToken();
  const userStr = localStorage.getItem('user');
  if (token && userStr) {
    try { currentUser = JSON.parse(userStr); showApp(); return; } catch (e) {}
  }
  $('loginContainer').style.display = 'flex';
  $('appContainer').style.display = 'none';
  document.body.style.display = 'block';
}

// --- NAVIGATION ---
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    const page = item.dataset.page;
    $(`page-${page}`).classList.add('active');
    const loaders = {
      dashboard: loadDashboard, ventas: initVenta, historial: cargarHistorial,
      inventario: cargarInventario, servicios: cargarServicios, clientes: cargarClientes,
      reportes: () => { cargarReporteVentas(); cargarReporteVendedores(); cargarReporteInventario(); cargarReporteServicios(); },
      usuarios: cargarUsuarios
    };
    if (loaders[page]) loaders[page]();
  });
});

// ==================== DASHBOARD ====================
async function loadDashboard() {
  try {
    const d = await api('/api/dashboard');
    $('statsGrid').innerHTML = `
      <div class="stat-card blue"><div class="stat-label">Ventas Hoy</div><div class="stat-value">${d.ventas_hoy.total}</div><div class="stat-sub">${fmt(d.ventas_hoy.monto)}</div></div>
      <div class="stat-card purple"><div class="stat-label">Ventas del Mes</div><div class="stat-value">${d.ventas_mes.total}</div><div class="stat-sub">${fmt(d.ventas_mes.monto)}</div></div>
      <div class="stat-card green"><div class="stat-label">Productos</div><div class="stat-value">${d.total_productos}</div><div class="stat-sub">Inventario: ${fmt(d.inventario_valor)}</div></div>
      <div class="stat-card orange"><div class="stat-label">Servicios</div><div class="stat-value">${d.total_servicios}</div><div class="stat-sub">Soporte / Impresión / Fotocopias</div></div>
      <div class="stat-card red"><div class="stat-label">Stock Bajo</div><div class="stat-value">${d.stock_bajo}</div><div class="stat-sub">Requiere atención</div></div>
    `;

    if (charts.ventas) charts.ventas.destroy();
    charts.ventas = new Chart($('chartVentasDiarias').getContext('2d'), {
      type: 'bar',
      data: {
        labels: d.ventas_por_dia.map(v => v.fecha.substring(5)),
        datasets: [{
          label: 'Ventas ($)', data: d.ventas_por_dia.map(v => v.monto),
          backgroundColor: 'rgba(99,102,241,0.6)', borderColor: '#6366f1', borderWidth: 1, borderRadius: 4,
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { color: '#8b8fa3' }, grid: { color: '#2a2e3a' } }, x: { ticks: { color: '#8b8fa3', maxRotation: 45 }, grid: { display: false } } } }
    });

    if (charts.categorias) charts.categorias.destroy();
    const allCats = [...(d.ventas_por_categoria || []), ...(d.ventas_por_tipo_servicio || [])];
    const colors = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#8b5cf6'];
    charts.categorias = new Chart($('chartCategorias').getContext('2d'), {
      type: 'doughnut',
      data: { labels: allCats.map(v => v.categoria), datasets: [{ data: allCats.map(v => v.monto), backgroundColor: colors.slice(0, allCats.length) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#8b8fa3', padding: 10 } } } }
    });

    if (d.top_productos.length) {
      $('topProductos').innerHTML = `<table><thead><tr><th>Producto</th><th>Código</th><th>Vendidos</th><th>Monto</th></tr></thead><tbody>${d.top_productos.map(p => `<tr><td>${p.nombre}</td><td>${p.codigo}</td><td><strong>${p.vendidos}</strong></td><td>${fmt(p.monto)}</td></tr>`).join('')}</tbody></table>`;
    } else {
      $('topProductos').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1rem">Sin ventas de productos aún</p>';
    }

    if (d.top_servicios && d.top_servicios.length) {
      $('topProductos').innerHTML += `<h3 style="margin-top:1rem">Top Servicios</h3><table><thead><tr><th>Servicio</th><th>Tipo</th><th>Veces</th><th>Monto</th></tr></thead><tbody>${d.top_servicios.map(s => `<tr><td>${s.nombre}</td><td><span class="badge badge-${s.tipo === 'soporte' ? 'warning' : s.tipo === 'impresion' ? 'info' : 'success'}">${s.tipo}</span></td><td>${s.vendidos}</td><td><strong>${fmt(s.monto)}</strong></td></tr>`).join('')}</tbody></table>`;
    }

    if (d.ultimas_ventas.length) {
      $('ultimasVentas').innerHTML = `<table><thead><tr><th>#</th><th>Cliente</th><th>Vendedor</th><th>Total</th><th>Estado</th></tr></thead><tbody>${d.ultimas_ventas.map(v => `<tr style="cursor:pointer" onclick="verFactura(${v.id})"><td>${v.numero_factura}</td><td>${v.cliente_nombre || 'Final'}</td><td>${v.vendedor_nombre || '-'}</td><td>${fmt(v.total)}</td><td><span class="badge badge-${v.estado === 'completada' ? 'success' : 'danger'}">${v.estado}</span></td></tr>`).join('')}</tbody></table>`;
    } else {
      $('ultimasVentas').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1rem">Sin ventas aún</p>';
    }

    if (d.vendedores_mes && d.vendedores_mes.length && currentUser.rol === 'admin') {
      $('vendedoresCard').style.display = 'block';
      $('vendedoresMes').innerHTML = `<table><thead><tr><th>Vendedor</th><th>Ventas</th><th>Monto</th></tr></thead><tbody>${d.vendedores_mes.map(v => `<tr><td>${v.nombre}</td><td>${v.ventas}</td><td><strong>${fmt(v.monto)}</strong></td></tr>`).join('')}</tbody></table>`;
    } else {
      $('vendedoresCard').style.display = 'none';
    }

    if (d.productos_stock_bajo.length) {
      $('stockBajoCard').style.display = 'block';
      $('stockBajo').innerHTML = `<table><thead><tr><th>Código</th><th>Producto</th><th>Stock</th><th>Mínimo</th></tr></thead><tbody>${d.productos_stock_bajo.map(p => `<tr><td>${p.codigo}</td><td>${p.nombre}</td><td><strong style="color:var(--danger)">${p.stock}</strong></td><td>${p.stock_minimo}</td></tr>`).join('')}</tbody></table>`;
    } else {
      $('stockBajoCard').style.display = 'none';
    }
  } catch (e) { toast(e.message, 'error'); }
}

// ==================== VENTAS ====================
async function initVenta() {
  const [clientes] = await Promise.all([api('/api/clientes')]);
  $('ventaCliente').innerHTML = '<option value="">-- Consumidor Final --</option>' + clientes.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
  ventaItems = [];
  renderVentaItems();
}

async function buscarProductoVenta() {
  const q = $('ventaBuscarProducto').value.trim();
  if (q.length < 2) { $('resultadoBusqueda').style.display = 'none'; return; }

  const [productos, servicios] = await Promise.all([
    api(`/api/productos?buscar=${encodeURIComponent(q)}`),
    api(`/api/servicios?buscar=${encodeURIComponent(q)}`)
  ]);

  const results = [
    ...productos.map(p => `<div class="search-item" onclick="agregarProductoVenta(${p.id})"><div><strong>${p.nombre}</strong><br><small style="color:var(--text-muted)">${p.codigo} - ${p.categoria || 'Producto'}</small></div><div style="text-align:right"><strong>${fmt(p.precio_venta)}</strong><br><small class="si-stock">Stock: ${p.stock}</small></div></div>`),
    ...servicios.map(s => `<div class="search-item" onclick="agregarServicioVenta(${s.id})"><div><strong>${s.nombre}</strong><br><small style="color:var(--text-muted)">${s.codigo} - <span class="badge badge-${s.tipo === 'soporte' ? 'warning' : s.tipo === 'impresion' ? 'info' : 'success'}">${s.tipo}</span></small></div><div style="text-align:right"><strong>${fmt(s.precio)}</strong></div></div>`)
  ];

  if (!results.length) { $('resultadoBusqueda').style.display = 'none'; return; }
  $('resultadoBusqueda').innerHTML = results.join('');
  $('resultadoBusqueda').style.display = 'block';
}

async function agregarProductoVenta(id) {
  const p = await api(`/api/productos/${id}`);
  const exist = ventaItems.find(i => i.tipo === 'producto' && i.producto_id === id);
  if (exist) {
    if (exist.cantidad < p.stock) exist.cantidad++;
    else { toast(`Stock máximo: ${p.stock}`, 'error'); return; }
  } else {
    if (p.stock <= 0) { toast('Sin stock disponible', 'error'); return; }
    ventaItems.push({ tipo: 'producto', producto_id: p.id, servicio_id: null, codigo: p.codigo, nombre: p.nombre, precio: p.precio_venta, cantidad: 1, stock: p.stock, notas: '' });
  }
  $('ventaBuscarProducto').value = '';
  $('resultadoBusqueda').style.display = 'none';
  renderVentaItems();
}

async function agregarServicioVenta(id) {
  const s = await api(`/api/servicios/${id}`);
  const exist = ventaItems.find(i => i.tipo === 'servicio' && i.servicio_id === id);
  if (exist) {
    exist.cantidad++;
  } else {
    ventaItems.push({ tipo: 'servicio', producto_id: null, servicio_id: s.id, codigo: s.codigo, nombre: s.nombre, precio: s.precio, cantidad: 1, stock: Infinity, notas: '' });
  }
  $('ventaBuscarProducto').value = '';
  $('resultadoBusqueda').style.display = 'none';
  renderVentaItems();
}

function renderVentaItems() {
  const tbody = $('ventaItems');
  if (!ventaItems.length) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:2rem">Busque y agregue productos o servicios</td></tr>'; actualizarTotales(); return; }
  tbody.innerHTML = ventaItems.map((item, i) => {
    const tipoLabel = item.tipo === 'servicio' ? `<span class="badge badge-${item.nombre.includes('Soporte') || item.nombre.includes('Repar') || item.nombre.includes('Diagn') || item.nombre.includes('Limpie') || item.nombre.includes('Instal') || item.nombre.includes('Recuper') || item.nombre.includes('Config') ? 'warning' : item.nombre.includes('Impres') ? 'info' : 'success'}" style="font-size:.65rem">SRV</span>` : '';
    return `<tr>
      <td>${item.codigo} ${tipoLabel}</td>
      <td>${item.nombre}</td>
      <td><input type="number" value="${item.precio}" min="0" step="0.01" style="width:90px" onchange="precioItem(${i}, this.value)"></td>
      <td><input type="number" value="${item.cantidad}" min="1" max="${item.stock}" style="width:70px" onchange="cantidadItem(${i}, this.value)"></td>
      <td>${fmt(item.precio * item.cantidad)}</td>
      <td><button class="btn-icon danger" onclick="eliminarItem(${i})">✕</button></td>
    </tr>`;
  }).join('');
  actualizarTotales();
}

function cantidadItem(i, val) {
  const cant = parseInt(val);
  if (cant > 0 && cant <= ventaItems[i].stock) { ventaItems[i].cantidad = cant; renderVentaItems(); }
}

function precioItem(i, val) {
  const precio = parseFloat(val);
  if (precio >= 0) { ventaItems[i].precio = precio; renderVentaItems(); }
}

function eliminarItem(i) { ventaItems.splice(i, 1); renderVentaItems(); }

function actualizarTotales() {
  const subtotal = ventaItems.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const conImpuesto = $('ventaConImpuesto').checked;
  const imp = conImpuesto ? subtotal * 0.18 : 0;
  $('ventaSubtotal').textContent = fmt(subtotal);
  $('ventaImpuesto').textContent = fmt(imp);
  $('ventaTotal').textContent = fmt(subtotal + imp);
}

function limpiarVenta() {
  ventaItems = [];
  $('ventaCliente').value = '';
  $('ventaBuscarProducto').value = '';
  renderVentaItems();
}

async function procesarVenta() {
  if (!ventaItems.length) { toast('Agregue al menos un producto o servicio', 'error'); return; }
  try {
    const result = await api('/api/ventas', {
      method: 'POST',
      body: {
        cliente_id: $('ventaCliente').value || null,
        con_impuesto: $('ventaConImpuesto').checked,
        items: ventaItems.map(i => ({ tipo: i.tipo, producto_id: i.producto_id, servicio_id: i.servicio_id, cantidad: i.cantidad, precio_unitario: i.precio, notas: i.notas }))
      }
    });
    toast(`Venta ${result.numero_factura} procesada - Total: ${fmt(result.total)}`);
    limpiarVenta();
    verFactura(result.id);
  } catch (e) { toast(e.message, 'error'); }
}

// ==================== FACTURAS ====================
async function verFactura(id) {
  const v = await api(`/api/ventas/${id}`);
  const tipoIcon = { soporte: 'wrench', impresion: 'printer', fotocopias: 'copy' };
  $('facturaDetalle').innerHTML = `
    <div class="factura-header"><h2>TECHSALES</h2><p>Productos Tecnológicos y Servicios</p></div>
    <div class="factura-info">
      <div><span>Factura:</span><strong>${v.numero_factura}</strong></div>
      <div><span>Fecha:</span><strong>${v.created_at}</strong></div>
      <div><span>Cliente:</span><strong>${v.cliente_nombre || 'Consumidor Final'}</strong></div>
      <div><span>NIT:</span><strong>${v.cliente_nit || 'C/F'}</strong></div>
      <div><span>Vendedor:</span><strong>${v.vendedor_nombre || '-'}</strong></div>
      <div><span>Estado:</span><span class="badge badge-${v.estado === 'completada' ? 'success' : 'danger'}">${v.estado}</span></div>
    </div>
    <table>
      <thead><tr><th>Tipo</th><th>Detalle</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead>
      <tbody>${v.detalles.map(d => {
        const esServicio = d.tipo_item === 'servicio';
        const badge = esServicio ? `<span class="badge badge-${d.servicio_tipo === 'soporte' ? 'warning' : d.servicio_tipo === 'impresion' ? 'info' : 'success'}">${d.servicio_tipo}</span>` : '';
        return `<tr><td>${esServicio ? badge : 'Producto'}</td><td>${esServicio ? d.servicio_nombre : d.producto_nombre}<br><small style="color:var(--text-muted)">${esServicio ? d.servicio_codigo : d.producto_codigo}</small></td><td>${d.cantidad}</td><td>${fmt(d.precio_unitario)}</td><td>${fmt(d.total)}</td></tr>`;
      }).join('')}</tbody>
    </table>
    <div style="text-align:right;margin-top:1rem">
      <div style="font-size:.9rem">Subtotal: <strong>${fmt(v.subtotal)}</strong></div>
      <div style="font-size:.9rem">${v.impuesto > 0 ? 'Impuesto (18%):' : 'Sin impuesto:'} <strong>${fmt(v.impuesto)}</strong></div>
      <div style="font-size:1.2rem;color:var(--success);font-weight:700;margin-top:.5rem">TOTAL: ${fmt(v.total)}</div>
    </div>
  `;
  openModal('facturaModal');
}

function imprimirFactura() {
  const content = $('facturaDetalle').innerHTML;
  const win = window.open('', '', 'width=600,height=800');
  win.document.write(`<html><head><title>Factura</title><style>body{font-family:monospace;padding:2rem;font-size:12px;color:#000}table{width:100%;border-collapse:collapse}th,td{padding:.3rem;border-bottom:1px solid #ccc;text-align:left}h2{color:#6366f1;text-align:center}.badge{padding:.1rem .3rem;border-radius:10px;font-size:10px}.badge-success{background:#22c55e;color:#fff}.badge-danger{background:#ef4444;color:#fff}.badge-warning{background:#f59e0b;color:#fff}.badge-info{background:#3b82f6;color:#fff}.factura-info{display:grid;grid-template-columns:1fr 1fr;gap:.3rem;margin:1rem 0}</style></head><body>${content}</body></html>`);
  win.document.close();
  win.print();
}

// ==================== HISTORIAL ====================
async function cargarHistorial() {
  const desde = $('filtroDesde').value;
  const hasta = $('filtroHasta').value;
  const estado = $('filtroEstado').value;
  let url = '/api/ventas?';
  if (desde) url += `desde=${desde}&`;
  if (hasta) url += `hasta=${hasta}&`;
  if (estado) url += `estado=${estado}&`;
  const ventas = await api(url);
  if (!ventas.length) { $('historialVentas').innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:2rem">No se encontraron ventas</p>'; return; }
  const canAnular = currentUser.rol === 'admin';
  $('historialVentas').innerHTML = `<table><thead><tr><th>Factura</th><th>Fecha</th><th>Cliente</th><th>Vendedor</th><th>Total</th><th>Estado</th>${canAnular ? '<th>Acciones</th>' : ''}</tr></thead><tbody>${ventas.map(v => `<tr>
    <td><a href="#" onclick="verFactura(${v.id});return false" style="color:var(--primary)">${v.numero_factura}</a></td>
    <td>${v.created_at}</td>
    <td>${v.cliente_nombre || 'Final'}</td>
    <td>${v.vendedor_nombre || '-'}</td>
    <td><strong>${fmt(v.total)}</strong></td>
    <td><span class="badge badge-${v.estado === 'completada' ? 'success' : 'danger'}">${v.estado}</span></td>
    ${canAnular ? `<td>${v.estado === 'completada' ? `<button class="btn btn-sm btn-danger" onclick="anularVenta(${v.id})">Anular</button>` : ''}</td>` : ''}
  </tr>`).join('')}</tbody></table>`;
}

async function anularVenta(id) {
  if (!confirm('¿Está seguro de anular esta venta? Se restaurará el stock de productos.')) return;
  try { await api(`/api/ventas/${id}/anular`, { method: 'PUT' }); toast('Venta anulada y stock restaurado'); cargarHistorial(); }
  catch (e) { toast(e.message, 'error'); }
}

// ==================== INVENTARIO ====================
async function cargarInventario() {
  const cats = await api('/api/categorias');
  const sel = $('filtroProdCategoria');
  const current = sel.value;
  sel.innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
  if (current) sel.value = current;
  const buscar = $('filtroProdBuscar').value;
  const categoria = $('filtroProdCategoria').value;
  const stockBajo = $('filtroStockBajo').checked ? '1' : '';
  let url = `/api/productos?`;
  if (buscar) url += `buscar=${encodeURIComponent(buscar)}&`;
  if (categoria) url += `categoria=${categoria}&`;
  if (stockBajo) url += `stock_bajo=${stockBajo}&`;
  const productos = await api(url);
  const isAdmin = currentUser.rol === 'admin';
  $('tablaInventario').innerHTML = `<table><thead><tr><th>Código</th><th>Nombre</th><th>Categoría</th><th>P. Compra</th><th>P. Venta</th><th>Stock</th><th>Mín.</th><th>Margen</th>${isAdmin ? '<th>Acciones</th>' : ''}</tr></thead><tbody>${productos.map(p => {
    const margen = p.precio_compra > 0 ? ((p.precio_venta - p.precio_compra) / p.precio_compra * 100).toFixed(1) : 0;
    const stockClass = p.stock <= p.stock_minimo ? 'color:var(--danger)' : '';
    return `<tr><td>${p.codigo}</td><td>${p.nombre}</td><td>${p.categoria || '-'}</td><td>${fmt(p.precio_compra)}</td><td>${fmt(p.precio_venta)}</td><td style="${stockClass};font-weight:700">${p.stock}</td><td>${p.stock_minimo}</td><td>${margen}%</td>${isAdmin ? `<td><button class="btn-icon" onclick="editarProducto(${p.id})" title="Editar">✎</button><button class="btn-icon danger" onclick="eliminarProducto(${p.id})" title="Eliminar">✕</button></td>` : ''}</tr>`;
  }).join('')}</tbody></table>`;
}

async function resetProductoForm() {
  $('productoModalTitle').textContent = 'Nuevo Producto';
  $('prodId').value = ''; $('prodCodigo').value = ''; $('prodNombre').value = '';
  $('prodDescripcion').value = ''; $('prodPrecioCompra').value = '';
  $('prodPrecioVenta').value = ''; $('prodStock').value = ''; $('prodStockMinimo').value = '5';
  const cats = await api('/api/categorias');
  $('prodCategoria').innerHTML = cats.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
}

async function editarProducto(id) {
  const p = await api(`/api/productos/${id}`);
  await resetProductoForm();
  $('productoModalTitle').textContent = 'Editar Producto';
  $('prodId').value = p.id; $('prodCodigo').value = p.codigo;
  $('prodNombre').value = p.nombre; $('prodDescripcion').value = p.descripcion || '';
  $('prodPrecioCompra').value = p.precio_compra; $('prodPrecioVenta').value = p.precio_venta;
  $('prodStock').value = p.stock; $('prodStockMinimo').value = p.stock_minimo;
  if (p.categoria_id) $('prodCategoria').value = p.categoria_id;
  openModal('productoModal');
}

async function guardarProducto() {
  const id = $('prodId').value;
  const body = { codigo: $('prodCodigo').value, nombre: $('prodNombre').value, descripcion: $('prodDescripcion').value,
    precio_compra: parseFloat($('prodPrecioCompra').value) || 0, precio_venta: parseFloat($('prodPrecioVenta').value) || 0,
    stock: parseInt($('prodStock').value) || 0, stock_minimo: parseInt($('prodStockMinimo').value) || 5,
    categoria_id: parseInt($('prodCategoria').value) || null, imagen: null };
  if (!body.codigo || !body.nombre) { toast('Código y Nombre son obligatorios', 'error'); return; }
  try {
    if (id) await api(`/api/productos/${id}`, { method: 'PUT', body });
    else await api('/api/productos', { method: 'POST', body });
    toast(id ? 'Producto actualizado' : 'Producto creado'); closeModal('productoModal'); cargarInventario();
  } catch (e) { toast(e.message, 'error'); }
}

async function eliminarProducto(id) {
  if (!confirm('¿Eliminar este producto?')) return;
  try { await api(`/api/productos/${id}`, { method: 'DELETE' }); toast('Producto eliminado'); cargarInventario(); }
  catch (e) { toast(e.message, 'error'); }
}

// ==================== SERVICIOS ====================
async function cargarServicios() {
  const buscar = $('filtroServBuscar').value;
  const tipo = $('filtroServTipo').value;
  let url = `/api/servicios?`;
  if (buscar) url += `buscar=${encodeURIComponent(buscar)}&`;
  if (tipo) url += `tipo=${tipo}&`;
  const servicios = await api(url);
  const isAdmin = currentUser.rol === 'admin';
  const tipoLabel = t => `<span class="badge badge-${t === 'soporte' ? 'warning' : t === 'impresion' ? 'info' : 'success'}">${t === 'soporte' ? 'Soporte Técnico' : t === 'impresion' ? 'Impresión' : 'Fotocopias'}</span>`;
  $('tablaServicios').innerHTML = `<table><thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Descripción</th><th>Precio</th>${isAdmin ? '<th>Acciones</th>' : ''}</tr></thead><tbody>${servicios.map(s => `<tr>
    <td>${s.codigo}</td><td>${s.nombre}</td><td>${tipoLabel(s.tipo)}</td><td>${s.descripcion || '-'}</td><td><strong>${fmt(s.precio)}</strong></td>
    ${isAdmin ? `<td><button class="btn-icon" onclick="editarServicio(${s.id})" title="Editar">✎</button><button class="btn-icon danger" onclick="eliminarServicio(${s.id})" title="Eliminar">✕</button></td>` : ''}
  </tr>`).join('')}</tbody></table>`;
}

function resetServicioForm() {
  $('servicioModalTitle').textContent = 'Nuevo Servicio';
  $('servId').value = ''; $('servCodigo').value = ''; $('servNombre').value = '';
  $('servDescripcion').value = ''; $('servPrecio').value = ''; $('servTipo').value = 'soporte';
}

async function editarServicio(id) {
  const s = await api(`/api/servicios/${id}`);
  resetServicioForm();
  $('servicioModalTitle').textContent = 'Editar Servicio';
  $('servId').value = s.id; $('servCodigo').value = s.codigo;
  $('servNombre').value = s.nombre; $('servDescripcion').value = s.descripcion || '';
  $('servPrecio').value = s.precio; $('servTipo').value = s.tipo;
  openModal('servicioModal');
}

async function guardarServicio() {
  const id = $('servId').value;
  const body = { codigo: $('servCodigo').value, nombre: $('servNombre').value, descripcion: $('servDescripcion').value,
    precio: parseFloat($('servPrecio').value) || 0, tipo: $('servTipo').value };
  if (!body.codigo || !body.nombre) { toast('Código y Nombre son obligatorios', 'error'); return; }
  try {
    if (id) await api(`/api/servicios/${id}`, { method: 'PUT', body });
    else await api('/api/servicios', { method: 'POST', body });
    toast(id ? 'Servicio actualizado' : 'Servicio creado'); closeModal('servicioModal'); cargarServicios();
  } catch (e) { toast(e.message, 'error'); }
}

async function eliminarServicio(id) {
  if (!confirm('¿Eliminar este servicio?')) return;
  try { await api(`/api/servicios/${id}`, { method: 'DELETE' }); toast('Servicio eliminado'); cargarServicios(); }
  catch (e) { toast(e.message, 'error'); }
}

// ==================== CLIENTES ====================
async function cargarClientes() {
  const buscar = $('filtroCliBuscar').value;
  const clientes = await api(`/api/clientes?buscar=${encodeURIComponent(buscar)}`);
  $('tablaClientes').innerHTML = `<table><thead><tr><th>Nombre</th><th>NIT</th><th>Email</th><th>Teléfono</th><th>Dirección</th><th>Acciones</th></tr></thead><tbody>${clientes.map(c => `<tr>
    <td>${c.nombre}</td><td>${c.nit || '-'}</td><td>${c.email || '-'}</td><td>${c.telefono || '-'}</td><td>${c.direccion || '-'}</td>
    <td><button class="btn-icon" onclick="editarCliente(${c.id})" title="Editar">✎</button>${currentUser.rol === 'admin' ? `<button class="btn-icon danger" onclick="eliminarCliente(${c.id})" title="Eliminar">✕</button>` : ''}</td>
  </tr>`).join('')}</tbody></table>`;
}

function resetClienteForm() {
  $('clienteModalTitle').textContent = 'Nuevo Cliente';
  ['cliId', 'cliNombre', 'cliNit', 'cliEmail', 'cliTelefono', 'cliDireccion'].forEach(id => $(id).value = '');
}

async function editarCliente(id) {
  const clientes = await api('/api/clientes');
  const c = clientes.find(x => x.id === id);
  if (!c) return;
  resetClienteForm();
  $('clienteModalTitle').textContent = 'Editar Cliente';
  $('cliId').value = c.id; $('cliNombre').value = c.nombre;
  $('cliNit').value = c.nit || ''; $('cliEmail').value = c.email || '';
  $('cliTelefono').value = c.telefono || ''; $('cliDireccion').value = c.direccion || '';
  openModal('clienteModal');
}

async function guardarCliente() {
  const id = $('cliId').value;
  const body = { nombre: $('cliNombre').value, nit: $('cliNit').value, email: $('cliEmail').value,
    telefono: $('cliTelefono').value, direccion: $('cliDireccion').value };
  if (!body.nombre) { toast('El nombre es obligatorio', 'error'); return; }
  try {
    if (id) await api(`/api/clientes/${id}`, { method: 'PUT', body });
    else await api('/api/clientes', { method: 'POST', body });
    toast(id ? 'Cliente actualizado' : 'Cliente creado'); closeModal('clienteModal'); cargarClientes();
  } catch (e) { toast(e.message, 'error'); }
}

async function eliminarCliente(id) {
  if (!confirm('¿Eliminar este cliente?')) return;
  try { await api(`/api/clientes/${id}`, { method: 'DELETE' }); toast('Cliente eliminado'); cargarClientes(); }
  catch (e) { toast(e.message, 'error'); }
}

// ==================== REPORTES ====================
async function cargarReporteVentas() {
  const desde = $('reporteDesde').value;
  const hasta = $('reporteHasta').value;
  let url = '/api/reportes/ventas?';
  if (desde) url += `desde=${desde}&`;
  if (hasta) url += `hasta=${hasta}&`;
  const datos = await api(url);
  if (!datos.length) { $('reporteVentas').innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:2rem">Sin datos para el período seleccionado</p>'; return; }
  $('reporteVentas').innerHTML = `<table><thead><tr><th>Fecha</th><th>Ventas</th><th>Subtotal</th><th>Impuestos</th><th>Total</th></tr></thead><tbody>${datos.map(d => `<tr><td>${d.fecha}</td><td>${d.cantidad_ventas}</td><td>${fmt(d.subtotal)}</td><td>${fmt(d.impuestos)}</td><td><strong>${fmt(d.total)}</strong></td></tr>`).join('')}<tr style="font-weight:700;background:rgba(99,102,241,.08)"><td>TOTAL</td><td>${datos.reduce((s,d) => s + d.cantidad_ventas, 0)}</td><td>${fmt(datos.reduce((s,d) => s + d.subtotal, 0))}</td><td>${fmt(datos.reduce((s,d) => s + d.impuestos, 0))}</td><td>${fmt(datos.reduce((s,d) => s + d.total, 0))}</td></tr></tbody></table>`;
}

async function cargarReporteVendedores() {
  const desde = $('reporteVendDesde').value;
  const hasta = $('reporteVendHasta').value;
  let url = '/api/reportes/vendedores?';
  if (desde) url += `desde=${desde}&`;
  if (hasta) url += `hasta=${hasta}&`;
  const datos = await api(url);
  $('reporteVendedores').innerHTML = `<table><thead><tr><th>Vendedor</th><th>Usuario</th><th>Total Ventas</th><th>Monto Total</th></tr></thead><tbody>${datos.map(d => `<tr><td>${d.nombre}</td><td>${d.usuario}</td><td>${d.total_ventas || 0}</td><td><strong>${fmt(d.monto_total || 0)}</strong></td></tr>`).join('')}</tbody></table>`;
}

async function cargarReporteInventario() {
  const datos = await api('/api/reportes/productos');
  $('reporteInventario').innerHTML = `<table><thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th>Stock</th><th>P. Compra</th><th>P. Venta</th><th>Valor Inv.</th></tr></thead><tbody>${datos.map(p => `<tr><td>${p.codigo}</td><td>${p.nombre}</td><td>${p.categoria || '-'}</td><td>${p.stock}</td><td>${fmt(p.precio_compra)}</td><td>${fmt(p.precio_venta)}</td><td>${fmt(p.stock * p.precio_venta)}</td></tr>`).join('')}<tr style="font-weight:700;background:rgba(99,102,241,.08)"><td colspan="3">TOTALES</td><td>${datos.reduce((s,p) => s + p.stock, 0)}</td><td colspan="2"></td><td>${fmt(datos.reduce((s,p) => s + p.stock * p.precio_venta, 0))}</td></tr></tbody></table>`;
}

async function cargarReporteServicios() {
  const desde = $('reporteServDesde') ? $('reporteServDesde').value : '';
  const hasta = $('reporteServHasta') ? $('reporteServHasta').value : '';
  let url = '/api/reportes/servicios?';
  if (desde) url += `desde=${desde}&`;
  if (hasta) url += `hasta=${hasta}&`;
  const datos = await api(url);
  if ($('reporteServicios')) {
    const tipoLabel = t => `<span class="badge badge-${t === 'soporte' ? 'warning' : t === 'impresion' ? 'info' : 'success'}">${t}</span>`;
    $('reporteServicios').innerHTML = `<table><thead><tr><th>Código</th><th>Servicio</th><th>Tipo</th><th>Precio Unit.</th><th>Veces Vendido</th><th>Total Unidades</th><th>Monto Total</th></tr></thead><tbody>${datos.map(s => `<tr><td>${s.codigo}</td><td>${s.nombre}</td><td>${tipoLabel(s.tipo)}</td><td>${fmt(s.precio)}</td><td>${s.veces_vendido || 0}</td><td>${s.total_cantidad || 0}</td><td><strong>${fmt(s.total_monto || 0)}</strong></td></tr>`).join('')}<tr style="font-weight:700;background:rgba(99,102,241,.08)"><td colspan="4">TOTALES</td><td>${datos.reduce((s,d) => s + (d.veces_vendido || 0), 0)}</td><td>${datos.reduce((s,d) => s + (d.total_cantidad || 0), 0)}</td><td>${fmt(datos.reduce((s,d) => s + (d.total_monto || 0), 0))}</td></tr></tbody></table>`;
  }
}

// ==================== USUARIOS (ADMIN) ====================
async function cargarUsuarios() {
  const usuarios = await api('/api/auth/usuarios');
  $('tablaUsuarios').innerHTML = `<table><thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Creado</th><th>Acciones</th></tr></thead><tbody>${usuarios.map(u => `<tr>
    <td>${u.nombre}</td><td>${u.usuario}</td>
    <td><span class="badge badge-${u.rol === 'admin' ? 'warning' : 'info'}">${u.rol === 'admin' ? 'Administrador' : 'Vendedor'}</span></td>
    <td><span class="badge badge-${u.activo ? 'success' : 'danger'}">${u.activo ? 'Activo' : 'Inactivo'}</span></td>
    <td>${u.created_at || '-'}</td>
    <td><button class="btn-icon" onclick="editarUsuario(${u.id})" title="Editar">✎</button></td>
  </tr>`).join('')}</tbody></table>`;
}

function resetUsuarioForm() {
  $('usuarioModalTitle').textContent = 'Nuevo Usuario';
  $('usuId').value = ''; $('usuNombre').value = ''; $('usuUsuario').value = '';
  $('usuPassword').value = ''; $('usuRol').value = 'vendedor'; $('usuActivo').value = '1';
}

async function editarUsuario(id) {
  const usuarios = await api('/api/auth/usuarios');
  const u = usuarios.find(x => x.id === id);
  if (!u) return;
  resetUsuarioForm();
  $('usuarioModalTitle').textContent = 'Editar Usuario';
  $('usuId').value = u.id; $('usuNombre').value = u.nombre;
  $('usuUsuario').value = u.usuario; $('usuRol').value = u.rol; $('usuActivo').value = u.activo;
  openModal('usuarioModal');
}

async function guardarUsuario() {
  const id = $('usuId').value;
  const body = { nombre: $('usuNombre').value, usuario: $('usuUsuario').value, rol: $('usuRol').value, activo: parseInt($('usuActivo').value) };
  const password = $('usuPassword').value;
  if (password) body.password = password;
  if (!body.nombre || !body.usuario) { toast('Nombre y usuario son obligatorios', 'error'); return; }
  if (!id && !password) { toast('La contraseña es obligatoria para nuevos usuarios', 'error'); return; }
  try {
    if (id) await api(`/api/auth/usuarios/${id}`, { method: 'PUT', body });
    else await api('/api/auth/register', { method: 'POST', body });
    toast(id ? 'Usuario actualizado' : 'Usuario creado'); closeModal('usuarioModal'); cargarUsuarios();
  } catch (e) { toast(e.message, 'error'); }
}

// ==================== INIT ====================
document.body.style.display = 'none';
checkAuth();
