const express = require('express');
const Database = require('better-sqlite3');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'techsales_secret_key_2026';

app.use(cors({
  origin: [
    'https://ventas.solucioneswarman.com',
    'https://www.ventas.solucioneswarman.com',
    'https://venta.solucioneswarman.com',
    'https://www.venta.solucioneswarman.com',
    'http://localhost:3000'
  ]
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- BASE DE DATOS ---
const db = new Database(path.join(__dirname, 'techsales.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    precio_compra REAL NOT NULL DEFAULT 0,
    precio_venta REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    stock_minimo INTEGER NOT NULL DEFAULT 5,
    categoria_id INTEGER,
    imagen TEXT,
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
  );

  CREATE TABLE IF NOT EXISTS servicios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    precio REAL NOT NULL DEFAULT 0,
    tipo TEXT NOT NULL DEFAULT 'soporte',
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT,
    telefono TEXT,
    direccion TEXT,
    nit TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS ventas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER,
    usuario_id INTEGER,
    numero_factura TEXT NOT NULL UNIQUE,
    subtotal REAL NOT NULL DEFAULT 0,
    impuesto REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    estado TEXT DEFAULT 'completada',
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
  );

  CREATE TABLE IF NOT EXISTS detalle_venta (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venta_id INTEGER NOT NULL,
    tipo_item TEXT NOT NULL DEFAULT 'producto',
    producto_id INTEGER,
    servicio_id INTEGER,
    cantidad INTEGER NOT NULL DEFAULT 1,
    precio_unitario REAL NOT NULL,
    total REAL NOT NULL,
    notas TEXT,
    FOREIGN KEY (venta_id) REFERENCES ventas(id),
    FOREIGN KEY (producto_id) REFERENCES productos(id),
    FOREIGN KEY (servicio_id) REFERENCES servicios(id)
  );

  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    usuario TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    rol TEXT DEFAULT 'vendedor',
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );
`);

// --- MIDDLEWARE DE AUTENTICACIÓN ---
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token no proporcionado' });
  }
  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.rol !== 'admin') {
    return res.status(403).json({ error: 'Solo administradores pueden realizar esta acción' });
  }
  next();
}

// --- INSERTAR DATOS INICIALES ---
const catCount = db.prepare('SELECT COUNT(*) as c FROM categorias').get().c;
if (catCount === 0) {
  const insertCat = db.prepare('INSERT INTO categorias (nombre) VALUES (?)');
  ['Laptops', 'Celulares', 'Tablets', 'Accesorios', 'Audio', 'Monitores', 'Impresoras', 'Redes'].forEach(c => insertCat.run(c));
}

const userCount = db.prepare('SELECT COUNT(*) as c FROM usuarios').get().c;
if (userCount === 0) {
  const adminHash = bcrypt.hashSync('admin123', 10);
  const vendedorHash = bcrypt.hashSync('vendedor123', 10);
  db.prepare('INSERT INTO usuarios (nombre, usuario, password, rol) VALUES (?, ?, ?, ?)').run('Administrador', 'admin', adminHash, 'admin');
  db.prepare('INSERT INTO usuarios (nombre, usuario, password, rol) VALUES (?, ?, ?, ?)').run('Carlos Vendedor', 'carlos', vendedorHash, 'vendedor');
  db.prepare('INSERT INTO usuarios (nombre, usuario, password, rol) VALUES (?, ?, ?, ?)').run('María Vendedora', 'maria', vendedorHash, 'vendedor');
}

const prodCount = db.prepare('SELECT COUNT(*) as c FROM productos').get().c;
if (prodCount === 0) {
  const insertProd = db.prepare(`INSERT INTO productos (codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo, categoria_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  [
    ['LAP001', 'MacBook Pro 14"', 'Apple M3 Pro, 18GB RAM', 1800, 2499, 15, 3, 1],
    ['LAP002', 'Dell XPS 15', 'Intel i7, 16GB RAM, 512GB SSD', 1200, 1699, 10, 3, 1],
    ['CEL001', 'iPhone 15 Pro', '256GB, Titanium', 800, 1199, 25, 5, 2],
    ['CEL002', 'Samsung Galaxy S24', '128GB, AMOLED 6.2"', 600, 899, 30, 5, 2],
    ['TAB001', 'iPad Air M2', '11 pulgadas, 128GB', 500, 749, 12, 3, 3],
    ['ACC001', 'Mouse Logitech MX Master 3S', 'Inalámbrico, ergonómico', 60, 99, 50, 10, 4],
    ['ACC002', 'Teclado Mecánico Keychron K2', 'RGB, inalámbrico', 70, 119, 35, 8, 4],
    ['AUD001', 'AirPods Pro 2', 'Cancelación de ruido activa', 150, 249, 40, 10, 5],
    ['AUD002', 'Sony WH-1000XM5', 'Audífono over-ear, Bluetooth', 250, 399, 20, 5, 5],
    ['MON001', 'LG UltraGear 27"', '4K, 144Hz, IPS', 350, 549, 8, 2, 6],
    ['MON002', 'Samsung Odyssey G9', '49", Curvo, 240Hz', 800, 1299, 5, 2, 6],
    ['IMP001', 'HP LaserJet Pro M404dn', 'Impresora láser mono', 200, 349, 7, 2, 7],
    ['RED001', 'Router TP-Link AX73', 'WiFi 6, Gigabit', 80, 149, 25, 5, 8],
    ['LAP003', 'Lenovo ThinkPad X1 Carbon', 'Intel i5, 16GB, 512GB', 950, 1399, 8, 2, 1],
    ['CEL003', 'Google Pixel 8 Pro', '128GB, Tensor G3', 550, 799, 18, 5, 2],
  ].forEach(p => insertProd.run(...p));
}

const servCount = db.prepare('SELECT COUNT(*) as c FROM servicios').get().c;
if (servCount === 0) {
  const insertServ = db.prepare(`INSERT INTO servicios (codigo, nombre, descripcion, precio, tipo) VALUES (?, ?, ?, ?, ?)`);
  [
    ['SRV001', 'Soporte Técnico - Diagnóstico', 'Diagnóstico completo de equipo', 50, 'soporte'],
    ['SRV002', 'Soporte Técnico - Reparación Básica', 'Cambio de componentes menores', 150, 'soporte'],
    ['SRV03', 'Soporte Técnico - Reparación Avanzada', 'Reparación de placa/motherboard', 350, 'soporte'],
    ['SRV004', 'Soporte Técnico - Instalación SO', 'Instalación y configuración de sistema operativo', 100, 'soporte'],
    ['SRV005', 'Soporte Técnico - Recuperación de Datos', 'Recuperación de información de discos', 250, 'soporte'],
    ['SRV006', 'Soporte Técnico - Limpieza Interna', 'Limpieza profunda y cambio de pasta térmica', 80, 'soporte'],
    ['SRV007', 'Soporte Técnico - Configuración Red', 'Configuración de red WiFi/Ethernet', 60, 'soporte'],
    ['SRV008', 'Impresión - Blanco y Negro', 'Impresión simple faz, por página', 0.50, 'impresion'],
    ['SRV009', 'Impresión - Color', 'Impresión a color simple faz, por página', 1.50, 'impresion'],
    ['SRV010', 'Impresión - Doble Faz B/N', 'Impresión doble faz blanco y negro', 0.80, 'impresion'],
    ['SRV011', 'Impresión - Doble Faz Color', 'Impresión doble faz a color', 2.00, 'impresion'],
    ['SRV012', 'Impresión - Formato Grande', 'Impresión tamaño tabloide o A3', 5.00, 'impresion'],
    ['SRV013', 'Impresión - Foto Glossy', 'Impresión en papel fotográfico glossy', 3.50, 'impresion'],
    ['SRV014', 'Fotocopias - Blanco y Negro', 'Fotocopia simple faz B/N', 0.30, 'fotocopias'],
    ['SRV015', 'Fotocopias - Color', 'Fotocopia simple faz a color', 1.00, 'fotocopias'],
    ['SRV016', 'Fotocopias - Doble Faz B/N', 'Fotocopia doble faz B/N', 0.50, 'fotocopias'],
    ['SRV017', 'Fotocopias - Doble Faz Color', 'Fotocopia doble faz a color', 1.50, 'fotocopias'],
    ['SRV018', 'Fotocopias - Formato Grande', 'Fotocopia tamaño A3 o tabloide', 3.00, 'fotocopias'],
    ['SRV019', 'Escaneo de Documentos', 'Digitalización de documentos', 1.00, 'fotocopias'],
    ['SRV020', 'Encuadernado', 'Encuadernado de documentos', 15.00, 'fotocopias'],
  ].forEach(s => insertServ.run(...s));
}

const cliCount = db.prepare('SELECT COUNT(*) as c FROM clientes').get().c;
if (cliCount === 0) {
  const insertCli = db.prepare('INSERT INTO clientes (nombre, email, telefono, direccion, nit) VALUES (?, ?, ?, ?, ?)');
  [
    ['Juan Pérez', 'juan@email.com', '555-0101', 'Av. Principal 123', '1234567890'],
    ['María García', 'maria@email.com', '555-0102', 'Calle Norte 456', '0987654321'],
    ['Tech Solutions SA', 'ventas@techsol.com', '555-0103', 'Zona Industrial', '1122334455'],
    ['Carlos López', 'carlos@email.com', '555-0104', 'Av. Sur 789', '5566778899'],
  ].forEach(c => insertCli.run(...c));
}

// --- GENERAR NÚMERO DE FACTURA ---
function generarNumeroFactura() {
  const fecha = new Date();
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  const count = db.prepare("SELECT COUNT(*) as c FROM ventas WHERE numero_factura LIKE ?").get(`FAC-${y}${m}${d}-%`).c;
  return `FAC-${y}${m}${d}-${String(count + 1).padStart(4, '0')}`;
}

// ==================== AUTH ROUTES ====================

app.post('/api/auth/login', (req, res) => {
  const { usuario, password } = req.body;
  if (!usuario || !password) return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
  const user = db.prepare('SELECT * FROM usuarios WHERE usuario = ? AND activo = 1').get(usuario);
  if (!user) return res.status(401).json({ error: 'Usuario no encontrado' });
  if (!bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: 'Contraseña incorrecta' });
  const token = jwt.sign({ id: user.id, nombre: user.nombre, usuario: user.usuario, rol: user.rol }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, user: { id: user.id, nombre: user.nombre, usuario: user.usuario, rol: user.rol } });
});

app.post('/api/auth/register', authMiddleware, adminOnly, (req, res) => {
  const { nombre, usuario, password, rol } = req.body;
  if (!nombre || !usuario || !password) return res.status(400).json({ error: 'Nombre, usuario y contraseña requeridos' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare('INSERT INTO usuarios (nombre, usuario, password, rol) VALUES (?, ?, ?, ?)').run(nombre, usuario, hash, rol || 'vendedor');
    res.json({ id: result.lastInsertRowid, nombre, usuario, rol: rol || 'vendedor' });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(400).json({ error: 'El usuario ya existe' });
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id, nombre, usuario, rol FROM usuarios WHERE id = ?').get(req.user.id);
  user ? res.json(user) : res.status(404).json({ error: 'Usuario no encontrado' });
});

app.get('/api/auth/usuarios', authMiddleware, adminOnly, (req, res) => {
  res.json(db.prepare('SELECT id, nombre, usuario, rol, activo, created_at FROM usuarios ORDER BY nombre').all());
});

app.put('/api/auth/usuarios/:id', authMiddleware, adminOnly, (req, res) => {
  const { nombre, usuario, password, rol, activo } = req.body;
  try {
    if (password) {
      const hash = bcrypt.hashSync(password, 10);
      db.prepare('UPDATE usuarios SET nombre=?, usuario=?, password=?, rol=?, activo=? WHERE id=?').run(nombre, usuario, hash, rol, activo, req.params.id);
    } else {
      db.prepare('UPDATE usuarios SET nombre=?, usuario=?, rol=?, activo=? WHERE id=?').run(nombre, usuario, rol, activo, req.params.id);
    }
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ==================== CATEGORÍAS ====================
app.get('/api/categorias', authMiddleware, (req, res) => {
  res.json(db.prepare('SELECT * FROM categorias ORDER BY nombre').all());
});

app.post('/api/categorias', authMiddleware, adminOnly, (req, res) => {
  try {
    const result = db.prepare('INSERT INTO categorias (nombre) VALUES (?)').run(req.body.nombre);
    res.json({ id: result.lastInsertRowid, nombre: req.body.nombre });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ==================== PRODUCTOS ====================
app.get('/api/productos', authMiddleware, (req, res) => {
  const { buscar, categoria, stock_bajo } = req.query;
  let sql = `SELECT p.*, c.nombre as categoria FROM productos p LEFT JOIN categorias c ON p.categoria_id = c.id WHERE p.activo = 1`;
  const params = [];
  if (buscar) { sql += ` AND (p.nombre LIKE ? OR p.codigo LIKE ?)`; params.push(`%${buscar}%`, `%${buscar}%`); }
  if (categoria) { sql += ` AND p.categoria_id = ?`; params.push(categoria); }
  if (stock_bajo === '1') { sql += ` AND p.stock <= p.stock_minimo`; }
  sql += ' ORDER BY p.created_at DESC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/productos/:id', authMiddleware, (req, res) => {
  const prod = db.prepare('SELECT p.*, c.nombre as categoria FROM productos p LEFT JOIN categorias c ON p.categoria_id = c.id WHERE p.id = ?').get(req.params.id);
  prod ? res.json(prod) : res.status(404).json({ error: 'Producto no encontrado' });
});

app.post('/api/productos', authMiddleware, adminOnly, (req, res) => {
  try {
    const { codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo, categoria_id, imagen } = req.body;
    const result = db.prepare('INSERT INTO productos (codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo, categoria_id, imagen) VALUES (?,?,?,?,?,?,?,?,?)').run(codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo || 5, categoria_id, imagen);
    res.json({ id: result.lastInsertRowid, ...req.body });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/productos/:id', authMiddleware, adminOnly, (req, res) => {
  try {
    const { codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo, categoria_id, imagen } = req.body;
    db.prepare('UPDATE productos SET codigo=?, nombre=?, descripcion=?, precio_compra=?, precio_venta=?, stock=?, stock_minimo=?, categoria_id=?, imagen=? WHERE id=?').run(codigo, nombre, descripcion, precio_compra, precio_venta, stock, stock_minimo, categoria_id, imagen, req.params.id);
    res.json({ id: req.params.id, ...req.body });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/productos/:id', authMiddleware, adminOnly, (req, res) => {
  db.prepare('UPDATE productos SET activo = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== SERVICIOS ====================
app.get('/api/servicios', authMiddleware, (req, res) => {
  const { buscar, tipo } = req.query;
  let sql = `SELECT * FROM servicios WHERE activo = 1`;
  const params = [];
  if (buscar) { sql += ` AND (nombre LIKE ? OR codigo LIKE ?)`; params.push(`%${buscar}%`, `%${buscar}%`); }
  if (tipo) { sql += ` AND tipo = ?`; params.push(tipo); }
  sql += ' ORDER BY tipo, nombre';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/servicios/:id', authMiddleware, (req, res) => {
  const serv = db.prepare('SELECT * FROM servicios WHERE id = ?').get(req.params.id);
  serv ? res.json(serv) : res.status(404).json({ error: 'Servicio no encontrado' });
});

app.post('/api/servicios', authMiddleware, adminOnly, (req, res) => {
  try {
    const { codigo, nombre, descripcion, precio, tipo } = req.body;
    const result = db.prepare('INSERT INTO servicios (codigo, nombre, descripcion, precio, tipo) VALUES (?,?,?,?,?)').run(codigo, nombre, descripcion, precio, tipo || 'soporte');
    res.json({ id: result.lastInsertRowid, ...req.body });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(400).json({ error: 'Ya existe un servicio con ese código' });
    res.status(400).json({ error: e.message });
  }
});

app.put('/api/servicios/:id', authMiddleware, adminOnly, (req, res) => {
  try {
    const { codigo, nombre, descripcion, precio, tipo } = req.body;
    db.prepare('UPDATE servicios SET codigo=?, nombre=?, descripcion=?, precio=?, tipo=? WHERE id=?').run(codigo, nombre, descripcion, precio, tipo, req.params.id);
    res.json({ id: req.params.id, ...req.body });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/servicios/:id', authMiddleware, adminOnly, (req, res) => {
  db.prepare('UPDATE servicios SET activo = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== CLIENTES ====================
app.get('/api/clientes', authMiddleware, (req, res) => {
  const { buscar } = req.query;
  let sql = 'SELECT * FROM clientes';
  const params = [];
  if (buscar) { sql += ' WHERE nombre LIKE ? OR nit LIKE ? OR email LIKE ?'; params.push(`%${buscar}%`, `%${buscar}%`, `%${buscar}%`); }
  sql += ' ORDER BY nombre';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/clientes', authMiddleware, (req, res) => {
  try {
    const { nombre, email, telefono, direccion, nit } = req.body;
    const result = db.prepare('INSERT INTO clientes (nombre, email, telefono, direccion, nit) VALUES (?,?,?,?,?)').run(nombre, email, telefono, direccion, nit);
    res.json({ id: result.lastInsertRowid, ...req.body });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/clientes/:id', authMiddleware, (req, res) => {
  try {
    const { nombre, email, telefono, direccion, nit } = req.body;
    db.prepare('UPDATE clientes SET nombre=?, email=?, telefono=?, direccion=?, nit=? WHERE id=?').run(nombre, email, telefono, direccion, nit, req.params.id);
    res.json({ id: req.params.id, ...req.body });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/clientes/:id', authMiddleware, adminOnly, (req, res) => {
  db.prepare('DELETE FROM clientes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== VENTAS ====================
app.get('/api/ventas', authMiddleware, (req, res) => {
  const { desde, hasta, estado } = req.query;
  let sql = `SELECT v.*, c.nombre as cliente_nombre, u.nombre as vendedor_nombre FROM ventas v LEFT JOIN clientes c ON v.cliente_id = c.id LEFT JOIN usuarios u ON v.usuario_id = u.id WHERE 1=1`;
  const params = [];
  if (desde) { sql += ` AND v.created_at >= ?`; params.push(desde); }
  if (hasta) { sql += ` AND v.created_at <= ?`; params.push(hasta + ' 23:59:59'); }
  if (estado) { sql += ` AND v.estado = ?`; params.push(estado); }
  sql += ' ORDER BY v.created_at DESC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/ventas/:id', authMiddleware, (req, res) => {
  const venta = db.prepare(`SELECT v.*, c.nombre as cliente_nombre, c.nit as cliente_nit, c.email as cliente_email, c.telefono as cliente_telefono, c.direccion as cliente_direccion, u.nombre as vendedor_nombre FROM ventas v LEFT JOIN clientes c ON v.cliente_id = c.id LEFT JOIN usuarios u ON v.usuario_id = u.id WHERE v.id = ?`).get(req.params.id);
  if (!venta) return res.status(404).json({ error: 'Venta no encontrada' });
  const detalles = db.prepare(`SELECT dv.*, p.codigo as producto_codigo, p.nombre as producto_nombre, s.codigo as servicio_codigo, s.nombre as servicio_nombre, s.tipo as servicio_tipo FROM detalle_venta dv LEFT JOIN productos p ON dv.producto_id = p.id LEFT JOIN servicios s ON dv.servicio_id = s.id WHERE dv.venta_id = ?`).all(req.params.id);
  res.json({ ...venta, detalles });
});

app.post('/api/ventas', authMiddleware, (req, res) => {
  const { cliente_id, items, con_impuesto = true } = req.body;
  if (!items || items.length === 0) return res.status(400).json({ error: 'Debe agregar al menos un producto o servicio' });

  const transaccion = db.transaction(() => {
    let subtotal = 0;
    const detalles = items.map(item => {
      if (item.tipo === 'servicio') {
        const serv = db.prepare('SELECT * FROM servicios WHERE id = ?').get(item.servicio_id);
        if (!serv) throw new Error(`Servicio ${item.servicio_id} no encontrado`);
        const precio = item.precio_unitario !== undefined ? item.precio_unitario : serv.precio;
        const total = precio * item.cantidad;
        subtotal += total;
        return { tipo_item: 'servicio', producto_id: null, servicio_id: serv.id, cantidad: item.cantidad, precio_unitario: precio, total, notas: item.notas || null };
      } else {
        const prod = db.prepare('SELECT * FROM productos WHERE id = ?').get(item.producto_id);
        if (!prod) throw new Error(`Producto ${item.producto_id} no encontrado`);
        if (prod.stock < item.cantidad) throw new Error(`Stock insuficiente para ${prod.nombre}. Disponible: ${prod.stock}`);
        const precio = item.precio_unitario !== undefined ? item.precio_unitario : prod.precio_venta;
        const total = precio * item.cantidad;
        subtotal += total;
        return { tipo_item: 'producto', producto_id: prod.id, servicio_id: null, cantidad: item.cantidad, precio_unitario: precio, total, notas: item.notas || null };
      }
    });

    const impuesto_porcentaje = con_impuesto ? 18 : 0;
    const impuesto = subtotal * (impuesto_porcentaje / 100);
    const total = subtotal + impuesto;
    const numeroFactura = generarNumeroFactura();
    const result = db.prepare('INSERT INTO ventas (cliente_id, usuario_id, numero_factura, subtotal, impuesto, total) VALUES (?,?,?,?,?,?)').run(cliente_id || null, req.user.id, numeroFactura, subtotal, impuesto, total);
    const ventaId = result.lastInsertRowid;

    const insertDetalle = db.prepare('INSERT INTO detalle_venta (venta_id, tipo_item, producto_id, servicio_id, cantidad, precio_unitario, total, notas) VALUES (?,?,?,?,?,?,?,?)');
    const updateStock = db.prepare('UPDATE productos SET stock = stock - ? WHERE id = ?');

    detalles.forEach(d => {
      insertDetalle.run(ventaId, d.tipo_item, d.producto_id, d.servicio_id, d.cantidad, d.precio_unitario, d.total, d.notas);
      if (d.tipo_item === 'producto') updateStock.run(d.cantidad, d.producto_id);
    });

    return { id: ventaId, numero_factura: numeroFactura, subtotal, impuesto, total, con_impuesto };
  });

  try { res.json(transaccion()); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/ventas/:id/anular', authMiddleware, adminOnly, (req, res) => {
  const transaccion = db.transaction(() => {
    const venta = db.prepare('SELECT * FROM ventas WHERE id = ?').get(req.params.id);
    if (!venta) throw new Error('Venta no encontrada');
    if (venta.estado === 'anulada') throw new Error('La venta ya está anulada');
    const detalles = db.prepare('SELECT * FROM detalle_venta WHERE venta_id = ?').all(req.params.id);
    detalles.forEach(d => {
      if (d.tipo_item === 'producto' && d.producto_id) {
        db.prepare('UPDATE productos SET stock = stock + ? WHERE id = ?').run(d.cantidad, d.producto_id);
      }
    });
    db.prepare("UPDATE ventas SET estado = 'anulada' WHERE id = ?").run(req.params.id);
    return { ok: true };
  });
  try { res.json(transaccion()); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// ==================== DASHBOARD ====================
app.get('/api/dashboard', authMiddleware, (req, res) => {
  const hoy = new Date().toISOString().split('T')[0];
  const mesActual = hoy.substring(0, 7);

  const ventasHoy = db.prepare(`SELECT COUNT(*) as total, COALESCE(SUM(total),0) as monto FROM ventas WHERE estado='completada' AND created_at LIKE ?`).get(`${hoy}%`);
  const ventasMes = db.prepare(`SELECT COUNT(*) as total, COALESCE(SUM(total),0) as monto FROM ventas WHERE estado='completada' AND created_at LIKE ?`).get(`${mesActual}%`);
  const totalProductos = db.prepare('SELECT COUNT(*) as total FROM productos WHERE activo=1').get().total;
  const totalServicios = db.prepare('SELECT COUNT(*) as total FROM servicios WHERE activo=1').get().total;
  const stockBajo = db.prepare('SELECT COUNT(*) as total FROM productos WHERE activo=1 AND stock <= stock_minimo').get().total;
  const totalClientes = db.prepare('SELECT COUNT(*) as total FROM clientes').get().total;
  const inventarioValor = db.prepare('SELECT COALESCE(SUM(stock * precio_compra),0) as total FROM productos WHERE activo=1').get().total;

  // Ventas de hoy desglosadas: productos vs servicios
  const ventasServHoy = db.prepare(`SELECT COUNT(*) as total, COALESCE(SUM(dv.total),0) as monto FROM detalle_venta dv JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='servicio' AND v.created_at LIKE ?`).get(`${hoy}%`);
  const ventasProdHoy = db.prepare(`SELECT COUNT(*) as total, COALESCE(SUM(dv.total),0) as monto FROM detalle_venta dv JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='producto' AND v.created_at LIKE ?`).get(`${hoy}%`);

  const ventasPorDia = db.prepare(`SELECT date(created_at) as fecha, COUNT(*) as cantidad, SUM(total) as monto FROM ventas WHERE estado='completada' AND created_at >= date('now', '-30 days') GROUP BY date(created_at) ORDER BY fecha`).all();

  const topProductos = db.prepare(`SELECT p.nombre, p.codigo, SUM(dv.cantidad) as vendidos, SUM(dv.total) as monto FROM detalle_venta dv JOIN productos p ON dv.producto_id = p.id JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='producto' GROUP BY dv.producto_id ORDER BY vendidos DESC LIMIT 10`).all();

  const topServicios = db.prepare(`SELECT s.nombre, s.codigo, s.tipo, SUM(dv.cantidad) as vendidos, SUM(dv.total) as monto FROM detalle_venta dv JOIN servicios s ON dv.servicio_id = s.id JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='servicio' GROUP BY dv.servicio_id ORDER BY monto DESC LIMIT 10`).all();

  const ventasPorCategoria = db.prepare(`SELECT c.nombre as categoria, COUNT(dv.id) as items_vendidos, SUM(dv.total) as monto FROM detalle_venta dv JOIN productos p ON dv.producto_id = p.id JOIN categorias c ON p.categoria_id = c.id JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='producto' GROUP BY c.id ORDER BY monto DESC`).all();

  const ventasPorTipoServicio = db.prepare(`SELECT s.tipo as categoria, COUNT(dv.id) as items_vendidos, SUM(dv.total) as monto FROM detalle_venta dv JOIN servicios s ON dv.servicio_id = s.id JOIN ventas v ON dv.venta_id = v.id WHERE v.estado='completada' AND dv.tipo_item='servicio' GROUP BY s.tipo ORDER BY monto DESC`).all();

  const ultimasVentas = db.prepare(`SELECT v.*, c.nombre as cliente_nombre, u.nombre as vendedor_nombre FROM ventas v LEFT JOIN clientes c ON v.cliente_id = c.id LEFT JOIN usuarios u ON v.usuario_id = u.id ORDER BY v.created_at DESC LIMIT 5`).all();

  const productosStockBajo = db.prepare(`SELECT p.*, c.nombre as categoria FROM productos p LEFT JOIN categorias c ON p.categoria_id = c.id WHERE p.activo=1 AND p.stock <= p.stock_minimo ORDER BY p.stock ASC`).all();

  const vendedoresMes = db.prepare(`SELECT u.nombre, COUNT(v.id) as ventas, SUM(v.total) as monto FROM ventas v JOIN usuarios u ON v.usuario_id = u.id WHERE v.estado='completada' AND v.created_at LIKE ? GROUP BY v.usuario_id ORDER BY monto DESC`).all(`${mesActual}%`);

  res.json({
    ventas_hoy: ventasHoy,
    ventas_mes: ventasMes,
    total_productos: totalProductos,
    total_servicios: totalServicios,
    stock_bajo: stockBajo,
    total_clientes: totalClientes,
    inventario_valor: inventarioValor,
    ventas_serv_hoy: ventasServHoy,
    ventas_prod_hoy: ventasProdHoy,
    ventas_por_dia: ventasPorDia,
    top_productos: topProductos,
    top_servicios: topServicios,
    ventas_por_categoria: ventasPorCategoria,
    ventas_por_tipo_servicio: ventasPorTipoServicio,
    ultimas_ventas: ultimasVentas,
    productos_stock_bajo: productosStockBajo,
    vendedores_mes: vendedoresMes
  });
});

// ==================== REPORTES ====================
app.get('/api/reportes/ventas', authMiddleware, adminOnly, (req, res) => {
  const { desde, hasta } = req.query;
  let sql = `SELECT date(created_at) as fecha, COUNT(*) as cantidad_ventas, SUM(subtotal) as subtotal, SUM(impuesto) as impuestos, SUM(total) as total FROM ventas WHERE estado='completada'`;
  const params = [];
  if (desde) { sql += ` AND created_at >= ?`; params.push(desde); }
  if (hasta) { sql += ` AND created_at <= ?`; params.push(hasta + ' 23:59:59'); }
  sql += ' GROUP BY date(created_at) ORDER BY fecha DESC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/reportes/productos', authMiddleware, adminOnly, (req, res) => {
  res.json(db.prepare(`SELECT p.*, c.nombre as categoria, (p.stock * p.precio_venta) as valor_total FROM productos p LEFT JOIN categorias c ON p.categoria_id = c.id WHERE p.activo=1 ORDER BY p.nombre`).all());
});

app.get('/api/reportes/servicios', authMiddleware, adminOnly, (req, res) => {
  const { desde, hasta } = req.query;
  let sql = `SELECT s.codigo, s.nombre, s.tipo, s.precio, COUNT(dv.id) as veces_vendido, SUM(dv.cantidad) as total_cantidad, SUM(dv.total) as total_monto FROM servicios s LEFT JOIN detalle_venta dv ON s.id = dv.servicio_id AND dv.tipo_item = 'servicio' LEFT JOIN ventas v ON dv.venta_id = v.id AND v.estado = 'completada' WHERE s.activo = 1`;
  const params = [];
  if (desde) { sql += ` AND v.created_at >= ?`; params.push(desde); }
  if (hasta) { sql += ` AND v.created_at <= ?`; params.push(hasta + ' 23:59:59'); }
  sql += ' GROUP BY s.id ORDER BY total_monto DESC';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/reportes/vendedores', authMiddleware, adminOnly, (req, res) => {
  const { desde, hasta } = req.query;
  let sql = `SELECT u.id, u.nombre, u.usuario, COUNT(v.id) as total_ventas, SUM(v.total) as monto_total FROM usuarios u LEFT JOIN ventas v ON u.id = v.usuario_id AND v.estado = 'completada'`;
  const params = [];
  const conditions = [];
  if (desde) { conditions.push(`v.created_at >= ?`); params.push(desde); }
  if (hasta) { conditions.push(`v.created_at <= ?`); params.push(hasta + ' 23:59:59'); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' GROUP BY u.id ORDER BY monto_total DESC';
  res.json(db.prepare(sql).all(...params));
});

// ==================== SERVIDOR ====================
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  TechSales System v1.0`);
  console.log(`  Servidor corriendo en http://localhost:${PORT}`);
  console.log(`  Usuarios: admin/admin123, carlos/vendedor123, maria/vendedor123\n`);
});
