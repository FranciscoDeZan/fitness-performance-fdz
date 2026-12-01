# Fitness Performance FDZ (v2.0)

App móvil unificada (`index.html` + `fdz-shared.js`) sin build ni dependencias externas para el seguimiento de fuerza, Taekwondo ITF, hábitos nutricionales y progreso biométrico.

## Arquitectura v2.0

- **Entreno (`🏋️`):** Sesiones directas `Lun | Mié | Vie` (~55 min) + pestaña `PNF` (activación pre-clase de 4 min sin saltos + estiramiento activo). Ejercicios tipados (`weighted_reps`, `bodyweight_reps`, `isometric_seconds`, `weighted_seconds`), bonus opcional de brazos los viernes, cardio opcional en 1 máquina y cronómetro desplegable con alertas visuales, vibración y audio `triangle`.
- **Hoy (`🥗`):** Selector de día (`A/B/C`), Semáforo diario de 4 hábitos con racha de 7 días, módulo contextual `"¿Qué como ahora?"`, equivalencias rápidas y protocolo social.
- **Progreso (`📈`):** Registro de peso en ayunas, cintura umbilical y flancos con diagnóstico automático en ventana de 14 días.

## Verificación

```bash
node tests/smoke.js
```
