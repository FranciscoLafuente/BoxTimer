# ADR 0002 — Tiempo derivado del reloj de pared y Screen Wake Lock

- **Estado:** aceptada
- **Contexto:** un temporizador de entrenamiento no puede perder ni acumular segundos, y el
  usuario exige que sea posible **mantener la pantalla encendida** (si no, la app no es funcional).

## Decisión

1. **El tiempo transcurrido se calcula como `ahora − inicio − pausas`** con `Date.now()`, nunca
   sumando ticks. El `setInterval` (100 ms) solo sirve para repintar.
2. El estado en un instante es una **función pura** `stateAt(plan, elapsedMs)`.
3. Se solicita **Screen Wake Lock** al pulsar _Empezar_ (gesto del usuario), se vuelve a pedir al
   volver a ser visible la pestaña y se libera al terminar o salir.
4. Si el dispositivo no lo permite, la app **lo dice en pantalla** en lugar de fallar en silencio.

## Consecuencias

- (+) Sin deriva; si el navegador retrasa los temporizadores o el móvil se suspende unos
  segundos, al volver el estado es correcto.
- (+) Tests deterministas con un reloj falso (`FakeClock`), sin esperas reales.
- (−) iOS exige **16.4 o superior** para Wake Lock en apps instaladas. No se incluye el truco del
  vídeo oculto (_NoSleep_) por ser frágil y consumir batería; queda como opción si hiciera falta
  dar soporte a iOS antiguos.
- (−) Con la pantalla bloqueada, iOS suspende el audio de la web: es la limitación asumida en el
  ADR 0001.
