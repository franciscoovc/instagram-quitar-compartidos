# Instagram – Quitar compartidos

Script de consola para quitar en masa los **compartidos (reposts)** de tu perfil de Instagram desde el navegador.
Inspirado en [InstagramUnfollowers](https://github.com/davidarroyo1234/InstagramUnfollowers) de David Arroyo.

> ⚠️ No está afiliado a Instagram ni a Meta. Automatizar acciones va contra sus términos y puede causar bloqueos temporales. Úsalo bajo tu propio riesgo.

## Cómo funciona

Instagram cambia seguido los identificadores internos de sus peticiones (`doc_id`), así que el script no trae ninguno escrito en el código. En lugar de eso tiene un **modo aprendizaje**:
tú quitas un compartido a mano, el script captura la petición que manda Instagram (`usePolarisDeleteMediaRepostByMediaIDMutation`) y la repite con los demás posts, cambiando solo el `media_id`.

Solo marca un post como "quitado" cuando Instagram responde con datos válidos y sin errores.

## Uso

**Página con el código listo para copiar y bookmarklet:** https://franciscoovc.github.io/instagram-quitar-compartidos/

1. Inicia sesión en Instagram desde la computadora y entra a `https://www.instagram.com/TU_USUARIO/reposts/`.
2. Abre la consola del navegador (`Ctrl+Shift+J` en Windows/Linux, `Cmd+Opt+J` en Mac).
3. Copia todo el contenido de [`instagram-quitar-compartidos.js`](instagram-quitar-compartidos.js), pégalo y presiona Enter.
4. **1 · Escanear**: baja sola por la pestaña y junta tus compartidos.
5. **2 · Aprender**: abre uno de tus compartidos y presiona el botón de repost hasta que se quite.
   > En la web, a veces Instagram muestra el post como "no compartido" aunque sí lo esté. Si pasa, la primera vez que presionas el botón se vuelve a compartir y la segunda se quita. El script espera hasta ver la acción de quitar.
6. Espera el mensaje **✅ Aprendido**.
7. **3 · Quitar seleccionados**: recomiendo probar primero con 2 o 3 (usa *Desmarcar* y marca solo esos), revisar desde el teléfono y luego usar *Marcar todo*.

### Mientras corre

- No recargues, no cierres la pestaña y no salgas de Instagram en esa pestaña. Cerrar el post abierto con `Esc` sí se puede.
- Deja la pestaña visible: los navegadores frenan los scripts de pestañas en segundo plano.
- Si Instagram pone un límite, el script se detiene solo. Espera unas horas y repite los pasos.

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
