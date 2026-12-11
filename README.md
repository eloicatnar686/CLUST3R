# CLUST3R — Ataque Antibuque

Juego 3D retro (low-poly, baja resolución con tramado) en primera o tercera persona: guías misiles
antibuque contra flotas con defensas antiaéreas, cazas, portaaviones y baterías costeras.

**Jugar:** doble clic en `index.html` (Chrome o Edge). No necesita servidor ni internet. Se pone en pantalla completa al primer clic o tecla.

## Novedades (versión 3.0)
- Intro con el logo fijado por una retícula, un misil que impacta y una explosión realista con sonido. Firma "BY ELOI MORENO".
- Fundidos entre pantallas y pantalla completa.
- Despegue desde la base al empezar cada misión (no al reintentar). La cabina del botón de lanzamiento ya no queda tapada. Más pitidos de sistemas.
- Rework de todo el sonido: motor de cohete más potente, pasada de caza sintetizada como un avión real, dron de aproximación que sube de tono y soporte para tus propios archivos de sonido (`sonidos/`).
- Cinemática de impacto contra buques con *impact frames*, explosión mucho más realista y grave, y fuego y humo del misil nuevos.
- Ojiva nuclear: se detona manteniendo E 5 s, con riser de carga, alarma y cuenta atrás. Al soltar se aborta.
- Primera persona con señal analógica: temblor de cinta, banda de tracking, croma corrido, deriva y saltos de color, pérdida de color, desgarros y dropouts.
- Cámara POV más viva: se adelanta hacia donde giras, exagera el alabeo con algo de inercia, deriva como un cardán, vibra con el empuje y cierra un poco el FOV en los tirones de G.
- HUD de 1ª persona ordenado: cuenta atrás, habilidad y mensajes en una pila bajo la retícula, con fondo y fundido; las ayudas ya no tapan el radar.
- Mezcla con jerarquía: el dron manda, luego el motor y la velocidad, luego los efectos (que bajan al acercarte al blanco). Las alarmas van en su propio bus.
- Sensación de velocidad: aire desgarrado con golpeteo, silbido aerodinámico, el mar rugiendo en vuelo rasante y pasadas junto a crestas de ola y buques.
- Alarmas al estilo del RWR del F/A-18 y el F-14 (ondas cuadradas por altavoz de cabina): trino de dos tonos para misiles y lanzamientos SAM, "deedle" de nueva amenaza aérea, pulsos de radar de tiro, ráfaga de cañón, antiaéreo, radar de búsqueda, precaución maestra y tono continuo de fijado. Salen por su propia salida y apartan el dron un instante para oírse siempre.
- Nuclear con más tensión: aviso maestro, pitidos cada vez más seguidos, cuenta atrás por segundos y latido. En pantalla, un anillo de 5 sectores alrededor de la mira se completa.
- Fijado terminal: a menos de 1,5 km el blanco se marca en rojo con una mirilla giratoria y "◆ FIJADO", con trino de adquisición y tono continuo.
- Nuevos controles: **X** tonel evasivo (desplazamiento lateral, los CIWS y cazas fallan más y cada interceptor cercano tiene un 60 % de perderte; recarga 6 s) y **Z** (mantener) freno aerodinámico (62 % de velocidad, giros un 45 % más cerrados).
- Recompensas: +5 ₵ cada 4 s de vuelo rasante (menos de 15 m), +20 ₵ por interceptor evadido y +15 ₵ por cada uno que despistas con el tonel.
- 5 misiones nuevas al final de la campaña (21–25): ESTRECHO, CAZA AL ECM, NOCHE DE LOBOS, RELÁMPAGO y JUICIO FINAL.

## Estructura
- `index.html` — página, menús (arranque, menú con hangar 3D, rearme, pausa, resultados) y estilos.
- `js/game.js` — todo el juego: render, mar, buques, defensas, cazas, apoyo aéreo, nuclear, HUD, radar y menús.
- `js/audio.js` — motor de audio: muestras, sonidos propios y síntesis WebAudio por capas (reverb, distancia y paneo estéreo).
- `sonidos/` — **tus sonidos propios** (ver `sonidos\LEEME.txt` con la lista de nombres). Tras añadirlos, doble clic en `empaquetar-sonidos.bat`.
- `js/sonidos-propios.js` — tus sonidos en base64 (lo genera `empaquetar-sonidos.bat`).
- `js/sounds.js` — los sonidos en base64 (generado; así funcionan también desde file://).
- `sounds/` — los mismos sonidos en .ogg y su licencia. Son de **Kenney.nl, licencia CC0** (dominio público).
- `lib/three.min.js` — Three.js r159 (motor 3D), copia local.
- Copias de versiones anteriores: `backup\v1` (antes de la 3ª persona) y `backup\v2` (antes de esta ampliación). `backup\v8`: antes del rework de sonido. `backup\v9`: antes de las misiones 21–25, el tonel y el freno.

## Modos
- **Campaña:** 25 misiones, de FRAGATA a JUICIO FINAL, con clima, límites de tiempo, submarinos, guerra electrónica, baterías costeras y cazas. Cada una se desbloquea al superar la anterior.
- **Infinito (∞):** oleadas de flotas generadas cada vez más duras. Empiezas con 3 misiles; cada oleada superada da +2 misiles y apoyo aéreo; cada 3 oleadas, un misil ATÓMICO; cada 5, un ataque nuclear. Se guarda la mejor oleada y puntuación.

## Varios misiles por misión
Cada misión tiene un **arsenal** (2 a 6 misiles). Los buques grandes aguantan varios impactos (destructor y crucero 2, portaaviones 3);
un impacto en el puente de mando cuenta doble. Cuando un misil termina (impacto o derribo) aparece la pantalla de **rearme**:
eliges el siguiente tipo de misil (1–5), el perfil de ataque (H) y lo lanzas (Enter). Cada impacto inutiliza el CIWS más cercano.

## Tipos de misil (teclas 1–5; habilidad con E o clic central)
| Misil | Rol | Habilidad |
|---|---|---|
| LANZA | Equilibrado | SOBREIMPULSO: 3 s a 520 m/s sin gastar combustible |
| ESPECTRO | Sigilo | CAMUFLAJE: 4 s invisible al radar; los SAM se desenganchan |
| MARTILLO | Pesado, doble daño | ESCUDO: 3 s absorbiendo todo el daño |
| AGUJA | Precisión, triple daño en el puente | TIEMPO BALA: 4 s con el mundo al 30 % |
| ATÓMICO | Nuclear (unidades limitadas, desde la misión 4) | DETONAR: arrasa todo en 900 m al impactar o si **mantienes E 5 s** (cuenta atrás, alarma y riser de carga; al soltar se aborta) |

## Apoyo aéreo (teclas 1, 2 y 3 en vuelo)
- **Precisión:** dos cazas aliados lanzan bombas guiadas contra los CIWS del blanco y le quitan 1 de vida.
- **Alta cota:** un bombardero a 2.600 m suelta una ristra de bombas sobre la flota.
- **Nuclear:** detonación sobre la flota a los 9 s; aléjate más de 1,4 km. La defensa SAM puede interceptar la ojiva (20 % por buque con SAM a flote).
- Usar armas nucleares resta puntos y limita la nota a B.

## Perfil de ataque (tecla H)
- **Rasante:** te sueltan a 340 m; por debajo de 40 m el radar no te ve hasta 1,3 km.
- **Alta cota:** te sueltan a 4.200 m; en picado ganas velocidad y los CIWS no pueden apuntar casi a la vertical (ángulo muerto).

## Enemigos
Corbetas, fragatas, destructores, cruceros, portaaviones (despegan cazas), baterías SAM en islas y cazas que te persiguen y disparan.

## Secuencia de lanzamiento
1. **Cabina** del avión lanzador: el piloto levanta la tapa de seguridad y **tú pulsas el botón** (Espacio o clic; si no, se pulsa solo a los 4 s).
2. **Suelta:** la carcasa de crucero cae del soporte del ala.
3. **Cámara lenta:** la carcasa se abre en dos como una concha mientras aparece la ficha del misil (estadísticas y habilidad).
4. **Ignición:** destello, onda de choque y llamarada; el misil pasa junto a la cámara y se aleja antes de que la cámara lo alcance.
- Enter salta la intro. En el 2º misil y siguientes se omite la cabina.
- El despegue desde la base aérea sale al empezar cada misión (y cada oleada del modo infinito). Al reintentar tras fallar (R / REINTENTAR) se salta toda la cinemática.
- Arranque: sin chequeo de sistemas; aparece directamente el logo, una retícula lo fija como blanco y un misil entra con su estela hasta impactar.
  La explosión tiene destello, bola de fuego que se enfría y se vuelve humo, onda expansiva, escombros incandescentes, chispas, hollín y brasas sobre el logo y temblor de cámara.
  Sonido propio: golpe grave al aparecer el logo, rugido del misil que se acerca (de izquierda a centro) y detonación por capas con ecos, escombros y fuego crepitando.
  Debajo, "BY ELOI MORENO" en rojo con un brillo suave que late.
- Pantalla completa: se activa con la primera tecla o clic (el navegador no deja hacerlo antes). Si sales con Esc, vuelve a ponerse al pulsar DESPEGAR.
- Transiciones: fundido a negro al pasar de la intro al menú, del menú a la misión, al volver al menú, a la siguiente misión y al reintentar.
  Si el navegador no deja sonar audio sin una pulsación, sale "PULSA CUALQUIER TECLA PARA INICIAR" y la intro empieza al pulsar, ya con sonido.
- Copia de antes de esta intro: `backup\v3`. Antes de la carcasa realista y los pitidos: `backup\v4`.

## Sonido
- Todo el sonido usa la técnica de la intro: capas de chasquido, cuerpo, golpe de sub saturado y estruendo, con cola de reverb.
- Distancia: lo lejano suena más bajo, más apagado, con más reverb y un poco de retraso. Explosiones, cazas y lanzamientos SAM suenan del lado en que ocurren.
- **Pasada de caza:** sintetizada entera con física real: Doppler calculado, silbido de turbina por delante, rugido de escape y crepitar por detrás, reflexión en el suelo (barrido metálico) y paneo que cruza.
- **Dron de aproximación:** arranca ya agudo y fuerte, y se vuelve aún más agudo e intenso cuanto más cerca estás del objetivo más próximo (desde 6 km; no depende del blanco marcado), sin perder el cuerpo grave.
- **Cinemática de impacto:** al alcanzar un buque, cámara lenta del misil llegando al casco, imagen congelada con *impact frames* (blanco, tinta negra, rojo) y explosión a cámara lenta que recupera la velocidad mientras la cámara retrocede hasta la evaluación de daños. Enter la salta.
- **Explosión del buque:** bola de fuego que sube y se enfría, columna de humo negro, onda de choque en el aire y en el agua, espuma, brasas, cascotes, luz sobre el casco y explosiones secundarias. Sonido mucho más grave (sub de 15–70 Hz, estruendo largo, casco retorciéndose, agua cayendo).
- **Misil:** llama con parpadeo y diamantes de choque, resplandor en la tobera y estela de humo densa y persistente.
- La carga del motor antes de la ignición suena más aguda.
- Sonidos propios: si hay un archivo para una ranura en `sonidos\`, sustituye al sintetizado (motores y viento como bucles que cambian de tono con la velocidad).

## Pitidos y avisos
- Cabina: arranque de aviónica, chequeo de sistemas, IFF, aviso maestro al abrir la tapa, doble tono al armar, pitido de espera mientras no pulsas, triple pitido agudo al pulsar, cuenta atrás de la suelta y tono de suelta.
- Despegue: encendido de aviónica, chequeo de sistemas, aviso maestro, chachara de datos en la cabina, aviso de rotación y campanilla de tren arriba.
- Ficha del misil: ráfaga de datos al descifrar el nombre y una nota por barra.
- En vuelo (1ª persona): pitido del buscador que se acelera al acercarte al blanco, chachara de datos, ping del barrido del radar, chirrido IFF al cambiar de blanco y chasquidos con las interferencias. En ambas cámaras: avisos de altitud (< 12 m), combustible bajo y daños graves.

## Sensación de velocidad e interferencias
- Estelas de velocidad, desenfoque radial en los bordes y campo de visión que se abre con la velocidad y el sobreimpulso.
- Al volar a menos de 22 m el chorro levanta espuma del mar.
- **En 1ª persona** la imagen llega por el enlace de vídeo del misil: hay ruido de fondo, desgarros, aberración cromática y ráfagas de interferencia. Empeoran con los daños, con los misiles que te persiguen, cuando te tienen fijado y en vuelo rasante. Arriba a la derecha se indica la calidad del ENLACE VÍDEO.

## HUD
- Radar táctico arriba a la derecha (rumbo arriba, 6 o 12 km): islas, buques (objetivos en ámbar), interceptores, cazas (rojo) y apoyo aliado (cian).
- TAB cambia de blanco. C alterna 1ª/3ª persona.

## Dónde tocar
- Misiones: `LEVELS` (flota, arsenal, apoyos, dificultad de CIWS/SAM/cazas). Modo infinito: `makeWave()`.
- Misiles: `MISSILES`. Buques: `SHIP_TYPES`, `buildShip()`, `buildCarrier()`, `buildSite()`.
- Ambientaciones: `PALETTES` (día, atardecer, noche, alba, tormenta con relámpagos).
- Para cambiar sonidos: sustituir los .ogg y regenerar `js/sounds.js` (el script que lo genera está fuera del proyecto; basta con poner cada archivo en base64 dentro de `window.SFX_DATA`).
- Progreso y récords en localStorage (`misil_*`).
