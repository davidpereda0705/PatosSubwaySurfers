# Pato a la fuga

Juego web de carrera infinita con aspecto de dibujo animado 2D: un pato huye de un cocinero por el muelle de un estanque.

La pista es 3D por dentro, pero se dibuja con colores planos de dos tonos y contorno de tinta (`toon` e `inkMat` en `js/models.js`).

**Para jugar:** abre `index.html` en el navegador. No hay que instalar ni compilar nada.

| Acción | Teclado | Móvil |
| --- | --- | --- |
| Cambiar de carril | ← → / A D | Deslizar a los lados |
| Saltar | ↑ / W / Espacio | Deslizar hacia arriba |
| Agacharse | ↓ / S | Deslizar hacia abajo |
| Pausa | P / Esc | Botón de pausa |

## Archivos

- `js/save.js`: precios, potenciadores, misiones y guardado (`localStorage`)
- `js/models.js`: patos, cocinero, obstáculos y recogibles
- `js/world.js`: escenario, ambientes y generación de la pista
- `js/player.js`: físicas, choques y animaciones
- `js/ui.js`, `css/style.css`: menús y marcador
- `js/audio.js`: música y efectos sintetizados
- `js/main.js`: bucle del juego, cámara y controles
- `vendor/three.min.js`: Three.js r158 (licencia MIT)
