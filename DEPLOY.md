# Guía de Despliegue - TechSales

## Estructura de Despliegue

```
┌─────────────────────────────────┐     ┌──────────────────────────────┐
│  Banahosting (subdominio)        │     │  Railway (backend gratis)     │
│  ventas.solucioneswarman.com     │     │  xxx.up.railway.app           │
│                                 │     │                              │
│  public_html/ventas/            │     │  server.js                   │
│  ├── index.html                 │     │  ├── /api/auth/login         │
│  ├── styles.css                 │     │  ├── /api/productos          │
│  └── app.js  ───────────────────┼────►│  ├── /api/servicios          │
│       (fetch al API)            │     │  ├── /api/ventas             │
│                                 │     │  └── techsales.db            │
└─────────────────────────────────┘     └──────────────────────────────┘
```

## Paso 1: Subir Frontend a Banahosting

1. Entra a cPanel → Administrador de archivos
2. Ve a `/public_html/ventas/`
3. Sube la carpeta `public/` completa:
   - `index.html`
   - `styles.css`
   - `app.js`

## Paso 2: Deploy Backend en Railway

### Opción A: Desde GitHub (Recomendado)

```bash
cd "/Users/admin/Documents/Default Project"
git init
git add server.js package.json public/ DEPLOY.md
git commit -m "TechSales v1.0 - Producción"
git remote add origin https://github.com/TU_USUARIO/techsales.git
git push -u origin main
```

Luego en [railway.app](https://railway.app):
1. New Project → Deploy from GitHub
2. Selecciona el repo `techsales`
3. Railway instalará `npm install` automáticamente
4. En Variables, agrega:
   - `PORT` = `3000`
   - `NODE_ENV` = `production`
5. Copia la URL que te dé Railway (ej: `techsales.up.railway.app`)

### Opción B: Subir archivos directamente

1. En Railway → New Project → Empty Project
2. Crea un archivo `Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

3. Sube los archivos: `server.js`, `package.json`
4. Despliega

## Paso 3: Conectar Frontend con Backend

En el archivo `app.js` del frontend (subido en Banahosting), cambia la línea 1:

```javascript
// ANTES (para desarrollo local):
const API = '';

// DESPUÉS (tu URL de Railway):
const API = 'https://techsales.up.railway.app';
```

## Paso 4: Verificar

1. Abre https://ventas.solucioneswarman.com
2. Login: admin / admin123
3. Prueba crear una venta

## Variables de Entorno en Railway

| Variable | Valor | Descripción |
|----------|-------|-------------|
| `PORT` | `3000` | Puerto del servidor |
| `NODE_ENV` | `production` | Modo producción |

## Solución de Problemas

### Error CORS
Si ves error de CORS en consola, verifica que la URL del subdominio esté en `server.js`:
```javascript
app.use(cors({
  origin: [
    'https://ventas.solucioneswarman.com',
    'https://www.ventas.solucioneswarman.com'
  ]
}));
```

### Error 404 en API
Verifica que `API` en `app.js` apunte a tu URL de Railway.

### SQLite en Railway
Railway tiene un sistema de archivos temporal. Para persistir datos, considera migrar a PostgreSQL ( Railway lo soporta gratis en tier básico).
