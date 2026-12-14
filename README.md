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

## Desarrollo

```bash
npm install
npm run dev        # en el navegador, con datos de prueba en localStorage
npm test           # pruebas del calendario y la exportación
npm run tauri dev  # la app de escritorio (necesita Rust)
```
