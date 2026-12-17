# Instagram – Quitar compartidos

Script de consola para quitar en masa los **compartidos (reposts)** de tu perfil de Instagram desde el navegador.
Inspirado en [InstagramUnfollowers](https://github.com/davidarroyo1234/InstagramUnfollowers) de David Arroyo.

> ⚠️ No está afiliado a Instagram ni a Meta. Automatizar acciones va contra sus términos y puede causar bloqueos temporales. Úsalo bajo tu propio riesgo.

## Cómo funciona

El script repite la misma acción que usa instagram.com cuando quitas un compartido (`usePolarisDeleteMediaRepostByMediaIDMutation`), cambiando solo el `media_id` de cada post.

- **Modo directo:** arma la petición con los tokens de tu sesión que ya están en la página. No hay que configurar nada.
- **Modo aprendizaje (respaldo):** Instagram cambia seguido sus identificadores internos (`doc_id`). Si el modo directo deja de funcionar, quitas un compartido a mano y el script copia la petición nueva que mandó Instagram.
- **Progreso guardado:** la lista y el estado de cada post se guardan en tu navegador (`localStorage`). Si recargas o Instagram te limita, vuelves a pegar el script y presionas **Continuar**.

Solo marca un post como "quitado" cuando Instagram responde con datos válidos y sin errores.

## Uso

**Página con el código listo para copiar y bookmarklet:** https://franciscoovc.github.io/instagram-quitar-compartidos/

1. Inicia sesión en Instagram desde la computadora y entra a `https://www.instagram.com/TU_USUARIO/reposts/`.
2. Abre la consola del navegador (`Ctrl+Shift+J` en Windows/Linux, `Cmd+Opt+J` en Mac).
3. Copia todo el contenido de [`instagram-quitar-compartidos.js`](instagram-quitar-compartidos.js), pégalo y presiona Enter.
4. **1 · Escanear**: baja sola por la pestaña y junta tus compartidos.
5. **3 · Quitar seleccionados**: recomiendo probar primero con 2 o 3 (usa *Desmarcar* y marca solo esos), revisar desde el teléfono y luego usar *Marcar todo*.
6. Si el panel dice que el modo directo no funcionó, usa **2 · Aprender**: abre uno de tus compartidos y presiona el botón de repost hasta que se quite. Cuando diga **✅ Aprendido**, vuelve a presionar 3.
   > En la web, a veces Instagram muestra el post como "no compartido" aunque sí lo esté. Si pasa, la primera vez que presionas el botón se vuelve a compartir y la segunda se quita.

### Mientras corre

- No recargues ni cierres la pestaña. Cerrar el post abierto con `Esc` sí se puede.
- Deja la pestaña visible: los navegadores frenan los scripts de pestañas en segundo plano.
- Si Instagram pone un límite, el script se detiene solo y guarda tu progreso. Espera unas horas, vuelve a pegar el script y presiona **3 · Continuar**.
- **Borrar guardado** limpia la lista y el progreso del navegador (no toca tu cuenta).

## Configuración

Al inicio del archivo, en `CFG`:

| Opción | Por defecto | Qué hace |
|---|---|---|
| `delayEntre` | `5000` ms | Espera entre cada compartido (+0–40 % aleatorio) |
| `pausaCada` | `10` | Cada cuántos quitados hace una pausa larga |
| `pausaLarga` | `120000` ms | Duración de la pausa larga |
| `scrollSinCambios` | `6` | Rondas de scroll sin posts nuevos para terminar el escaneo |

## Si algo falla

- Si el paso 2 se queda en "Esperando…", presiona **Copiar petición**: copia (sin tus tokens de sesión) la lista de peticiones que hizo Instagram, útil para ajustar el script.
- Los errores se muestran en la consola con la etiqueta `[IQC]`.

## Licencia

[MIT](LICENSE)
