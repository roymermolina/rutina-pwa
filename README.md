# Rutina en Casa (PWA)

App web para seguir tu rutina de ejercicio en casa, comida, agua, pasos y progreso.
Funciona sin internet y guarda todo en tu dispositivo.

## Estructura
- `index.html`: página principal
- `css/styles.css`: estilos (modo claro y oscuro)
- `js/store.js`: datos guardados y valores por defecto (ejercicios, rutina, metas)
- `js/plan.js`: lógica (progresión por semana, alternancia A/B, racha, calorías, récords)
- `js/ui.js`: componentes, gráficas, sonido y pantalla encendida
- `js/session.js`: modo de sesión guiada
- `js/app.js`: pantallas Hoy, Calendario, Comida, Progreso y Ajustes
- `sw.js` + `manifest.webmanifest` + `icons/`: lo que la hace instalable y offline

## Publicar cambios
Cada vez que cambies un archivo, sube el número en `VERSION` dentro de `sw.js`
(por ejemplo `rutina-v2`). Así el iPhone descarga la versión nueva.
La actualización aparece la segunda vez que abras la app.

## Probar en tu computadora
```
python3 -m http.server 8000
```
y abre http://localhost:8000
