# Sistema de Control de Asistencia Virtual y Firma Electrónica (SGI & Talento Humano)

Plataforma web full-stack en JavaScript (**Node.js + Express + MongoDB + React + Tailwind CSS + LibreOffice Headless**) diseñada para gestionar múltiples capacitaciones y controles de asistencia en simultáneo con recolección de **firmas electrónicas manuscritas**, validez probatoria (**SHA-256 + consentimiento Ley 527/1999 y Ley 1581/2012 + verificación OTP por correo**), sincronización con **Google Drive / Google Sheets**, y generación fiel de los formatos oficiales institucionales:

- **`R-DF-PTH-149` (Versión 002):** *Control de Asistencia Capacitaciones* (Proceso 12. Talento Humano).
- **`R-DF-SGI-028` (Versión 003):** *Control de Asistencia - Uso General* (Sistema de Gestión Integrado).

---

## Tabla de Puertos (Convivencia con `inventario_SITE`)

Este proyecto corre en su propia red Docker (`asistencia_net`) y volúmenes independientes para no interferir con `inventario_SITE`:

| Servicio | `inventario_SITE` | `AsistenciaFormats` (Este proyecto) | Variable en `.env` |
| :--- | :---: | :---: | :--- |
| **Frontend Web + Proxy `/api` (Nginx)** | `80` | **`8085`** | `CLIENT_EXTERNAL_PORT` |
| **Backend API Node.js** | `3001` | **`4001`** | `SERVER_EXTERNAL_PORT` |
| **Base de Datos MongoDB** | `49152` | **`49153`** | `MONGO_EXTERNAL_PORT` |

> Solo necesitas abrir el puerto **`8085`** (o el que definas en `CLIENT_EXTERNAL_PORT`) en el firewall del servidor público, ya que Nginx enruta automáticamente `/api` hacia el contenedor interno del backend.

---

## Despliegue en Servidor con Docker

```bash
docker compose up -d --build
```

Al iniciar por primera vez se crean automáticamente las dependencias base y el usuario administrador inicial:
- **URL Panel:** `http://TU_IP_PUBLICA:8085/login`
- **Usuario inicial:** `admin`
- **Contraseña inicial:** `Admin2026*` *(Modificable en `.env` o desde el botón "Cambiar mi contraseña" dentro del panel).*

---

## Roles del Sistema

1. **`admin` (Administrador General):**
   - Acceso total a todas las capacitaciones y listados de todas las dependencias.
   - Administración de usuarios (`admin`, `funcionario`, `lector`) y catálogo de Dependencias.
   - Configuración gráfica de servidor SMTP, política global de código OTP por correo, credenciales de **Google Drive / Sheets** y texto legal de consentimiento.
2. **`funcionario` (Creador de Capacitaciones):**
   - Crea capacitaciones (`R-DF-PTH-149`) o controles de asistencia general (`R-DF-SGI-028`).
   - Visualiza y administra **únicamente las actividades creadas por él mismo**.
   - Comparte el link público y proyecta el **Código QR**, monitorea firmas en vivo, cierra el evento para estampar el PDF oficial firmado y descarga el **PDF**, **Excel (`.xlsx` con firmas y pestaña de auditoría)** y **Word (`.docx`)**.
3. **`lector` (Consulta y Auditoría):**
   - Acceso exclusivo de lectura y descarga a los **PDFs oficiales ya cerrados y firmados**, clasificados visualmente por **Dependencias** (con alcance global o restringido a su dependencia según configure el Admin).

---

## Cómo conectar Google Drive & Google Sheets (Opcional desde Panel Admin)

1. En [Google Cloud Console](https://console.cloud.google.com/), habilita **Google Drive API** y **Google Sheets API**.
2. Crea una **Cuenta de Servicio (Service Account)** y descarga su clave en formato **JSON**.
3. Crea una carpeta raíz en tu Google Drive institucional y **compártela como Editor** con el correo `client_email` que aparece dentro del JSON.
4. Entra al sistema como `admin` -> **Configuración (OTP & Drive)**, pega el ID de la carpeta raíz y el contenido del JSON, activa el interruptor y pulsa **Probar Conexión con Google Drive**.
