# Fitness Performance FDZ

Panel móvil para consultar y registrar el programa híbrido de gimnasio, nutrición y recomposición corporal de Francisco.

## Publicación en GitHub Pages

1. Abrí **Settings → Pages** en el repositorio.
2. Elegí **Deploy from a branch**, rama `main` y carpeta `/ (root)`.
3. La portada será `index.html`; desde allí se accede a las dos apps.

Las aplicaciones son HTML autónomos, sin build ni dependencias. Funcionan offline después de la primera carga y guardan sus datos en `localStorage` del navegador.

## Respaldo

Cada aplicación tiene su propio exportador/importador JSON. Antes de cambiar de teléfono, exportá ambos archivos y luego importalos en el dispositivo nuevo.

## Contenido

La interfaz resume las fases de diagnóstico, entrenamiento y nutrición entregadas en los documentos 01, 02 y 03, priorizando uso móvil, registro práctico y navegación entre aplicaciones.
