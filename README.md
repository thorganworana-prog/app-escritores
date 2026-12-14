# Taller del escritor

App personal para Mac que reúne en un solo sitio el manuscrito, las fichas del mundo,
la cronología con calendario propio y, más adelante, relaciones, genealogía, referencias y mapas.

Ficha del proyecto y diseño de datos: https://claude.ai/artifact/EcBvckvBBgBEyjwjGQpTW4

## Qué hay ya (paso 2 del plan)

- **Manuscrito**: capítulos y escenas, editor con formato, notas por escena, recuento de palabras
  y exportación a Word (.docx).
- **Fichas**: personajes, lugares, objetos, facciones y conceptos, con imagen y campos
  editables (renombrar, ocultar, añadir, reordenar).
- **Cronología**: eventos por carriles sobre el calendario del mundo, con las vidas de los personajes.
- **Calendario propio**: meses, semana, eras y años bisiestos.

## Dónde se guardan los datos

Cada proyecto es una carpeta:

- `mundo.db`: base de datos SQLite con todo.
- `manuscrito/`: una copia en Markdown de cada escena, legible sin la app.
- `imagenes/`: retratos y referencias.

## Instalar en el Mac

Cada cambio en `main` compila la app en GitHub Actions y la deja en **Releases** como `.dmg`.
La app no está firmada por Apple: la primera vez, haz clic derecho sobre ella → **Abrir** → **Abrir**.
Si macOS dice que está dañada, ejecuta en Terminal: `xattr -cr "/Applications/Taller del escritor.app"`.

## Móvil (Android) y sincronización

La misma app funciona en Android. Cada cambio compila un `.apk` en GitHub Actions y lo publica
en **Releases** («Taller del escritor para Android»). Se firma siempre con la misma clave
(`src-tauri/android/taller.keystore`), así que cada versión se instala encima de la anterior.

El Mac y el móvil se sincronizan a través de un **repositorio privado de datos** en GitHub
(por ejemplo `taller-datos`), con un token de acceso limitado a ese repositorio:

- Cada proyecto es una carpeta con `datos.json` (fichas, escenas, eventos y borrados) e `imagenes/`.
- Gana el cambio más reciente de cada objeto. Si una escena se editó en los dos dispositivos
  sin sincronizar, la versión perdedora se guarda como «copia en conflicto».
- Se sincroniza al abrir el proyecto, un minuto después de cada cambio, al salir de la app
  y con el botón «Sincronizar». Cada sincronización es un commit: el historial sirve de copia de seguridad.

Configuración: menú **Sincronización** en el Mac (cuenta + conectar el proyecto) y, en el móvil,
la pantalla de inicio (misma cuenta → descargar el proyecto).

## Desarrollo

```bash
npm install
npm run dev        # en el navegador, con datos de prueba en localStorage
npm test           # pruebas del calendario y la exportación
npm run tauri dev  # la app de escritorio (necesita Rust)
```
