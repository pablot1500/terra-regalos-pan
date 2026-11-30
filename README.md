# Cumple Panchita: Salven los regalos 2

(El repo se sigue llamando Terrari Pancha.)

Un jueguito pixel art para el navegador: dos personajes cavan un pozo en el patio de su edificio, juntan monedas y billetes, mejoran su equipo en el taller y buscan tres regalos: a **300 m**, a **800 m** y el último en el **núcleo de la Tierra**, pasando los **1500 m**.

Funciona en escritorio y en celular (controles táctiles). Por ahora se juega de a uno; el modo online para dos llega después.

Publicado en <https://cumplepanchi2.pages.dev> (Cloudflare Pages). Para publicar lo último que esté commiteado: `npm run publicar`.

## Cómo correrlo

Necesitás [Node.js](https://nodejs.org) (cualquier versión reciente). No hay dependencias que instalar.

```bash
npm start
```

Después abrí <http://localhost:5173>.

Para probarlo en el celular, conectá el celu a la misma red Wi-Fi y abrí `http://IP-DE-TU-COMPU:5173`.

> El sandbox de personajes está en `http://localhost:5173/?sandbox`: muestra cada personaje en grande, animado y cuadro por cuadro, con jetpack, casco, herramienta y fondo a elección.

> Tiene que abrirse a través del servidor: si abrís `index.html` con doble click, el navegador bloquea los módulos.

## Controles

| Acción | Teclado / mouse | Celular |
|---|---|---|
| Caminar | A / D o ← → | Joystick (aparece donde apoyás el pulgar en la mitad izquierda) |
| Correr (también volando) | Shift | Joystick a fondo |
| Saltar | Espacio o W | SALTAR |
| Prender el jetpack (en el aire: frena de a poco y quedás flotando) | Espacio o W otra vez en el aire | SALTAR otra vez en el aire |
| Moverse con el jetpack prendido | W / S / A / D o flechas | Joystick para todos lados |
| Apagar el jetpack en el aire (se apaga solo al tocar el piso) | Espacio otra vez, o E | SALTAR otra vez, o APAGAR |
| Bajar despacio sin jetpack (no gasta energía) | S o ↓ (mantener) | — |
| Cavar hacia abajo | Click abajo o J + S | Joystick abajo |
| Cavar en cualquier dirección | Click (apuntando con el mouse) | Tocar y mantener sobre el juego (cava hacia el dedo) o CAVAR + joystick (360°) |
| Cavar con teclado | J + W/A/S/D (8 direcciones) | — |
| Poner antorcha | T | Botón de antorcha |
| Cambiar entre pala/taladro y pistola de agua (cuando la tengan) | Q | Botón CAMBIAR |
| Tirar agua con la pistola | Click (apuntando con el mouse) | Joystick de la derecha o tocar la pantalla |
| Comprar en el taller (parado frente a la ventanita) | E | Botón TALLER |
| Cavado automático (un click empieza, otro frena) | B o botón AUTO | Botón AUTO + toque en CAVAR |
| Música / sonidos | M / N o los botones de arriba | Botones de arriba |
| Pausa | Esc | Botón ❚❚ |

**Con joystick** (Xbox, PlayStation o cualquier control estándar, en compu, celu o tablet): stick izquierdo o cruz para caminar (abajo cava para abajo), stick derecho para cavar hacia ese lado (y en la pelea, para apuntar y tirar agua), A saltar (en el aire, A otra vez prende el jetpack y con el stick te movés para todos lados; A de nuevo lo apaga), RT cavar o disparar, LT bajar despacio, X para la E (taller, Popi, apagar el jetpack, revivir), B cambia entre la pala y la pistola de agua (con la pistola, el stick derecho apunta y tira), Y antorcha, LB cavado automático, Start pausa. En los menús, la cruz mueve, A aprieta y B vuelve o cierra (toca el botón de volver de cada pantalla: Listo, la ✕ del taller, Seguir en la pausa, Cancelar en los avisos, el cartel del regalo, la nota de la intro); en las escenas, A pasa los diálogos y Start las salta. Con joystick, el botón enfocado se ilumina con un brillo suave; en el taller, después de comprar el foco se queda en el mismo botón (o pasa al más cercano que se pueda comprar), y el botón de saltar las escenas avisa que se salta con Start. Los movimientos "fantasma" del mouse (cuando algo cambia debajo del cursor sin moverlo) no cuentan como pasar al mouse. Cuando se juega con joystick, los carteles y tips ("Apretá X para hablar con Carlos", antorchas con Y, etc.), el taller y la pantalla de Controles muestran los botones del control; si se vuelve a tocar el teclado o la pantalla, vuelven las teclas o los botones táctiles.

En iPhone/iPad conviene agregarlo a la pantalla de inicio (Compartir → Agregar a pantalla de inicio) para jugar en pantalla completa. En iPad los botones son más grandes.

## Jugar online de a dos

- En el título o en la pausa: **Jugar online de a dos**. Uno toca **Crear sala** y le pasa el código de 4 letras al otro, que lo escribe y toca **Unirme**. Funciona entre compu, celu y tablet en cualquier combinación, mientras los dos tengan internet.
- La partida que se juega y se guarda es la de quien crea la sala (el anfitrión). El que se une maneja al otro personaje (si el anfitrión es Panchi, el invitado es Pablo, y al revés); su propia partida guardada no se toca.
- Cada uno maneja su personaje en su pantalla y ve al otro moverse. El mundo es compartido: lo que cava uno lo ve el otro, la plata y las mejoras son del equipo (el invitado también puede comprar en el Taller), los minerales los agarra cualquiera y las antorchas y los cofres son de los dos. Las charlas cada 120 m también aparecen, pero solo si los dos se ven en la misma pantalla: si están lejos, la charla queda pendiente hasta que se encuentren bajo tierra (y si se alejan en el medio, se pausa). Las escenas de las aguilitas y de la lava también esperan a que estén juntos.
- Cuando cualquiera de los dos llega a la plataforma de Aguilus, la escena arranca para ambos y empiezan la pelea juntos, aunque el otro esté lejos, en pausa, en el Taller o desmayado. El regalo final lo ven los dos y la escena sigue cuando lo cerraron ambos (o 25 s después de que lo cierre el anfitrión).
- Las escenas con Aguilus se ven en las dos pantallas (cualquiera puede pasar los diálogos o saltarlas) y en la pelea Aguilus ataca a cualquiera de los dos; los dos pueden atajar rocas y tirárselas. Si cae uno, vuelven los dos a casa.
- La pausa no frena el mundo compartido: si el anfitrión pausa o entra al Taller, el otro sigue cavando y juntando plata (mientras tenés la pausa abierta, Aguilus no te pega).
- Popi lo puede llevar cualquiera de los dos (de a uno): el otro ve "Popi está con...".
- Si el invitado se desconecta, la sala sigue abierta y puede volver a entrar con el mismo código. Si se va el anfitrión, el invitado vuelve al inicio.
- Usa WebRTC con [PeerJS](https://peerjs.com/) (se conecta directo entre los dos dispositivos, sin servidor propio; el servidor gratuito de PeerJS solo los presenta). En algunas redes muy cerradas (algunas redes de empresa o datos móviles) la conexión directa puede no funcionar.

## Intro y pantalla de inicio

- Al abrir el juego hay que tocar la pantalla una vez (el navegador no deja sonar audio sin un toque) y arranca la **intro**:
  - El botón se desvanece y la cámara baja del cielo hasta el patio, con parallax (el cielo, las nubes, la costa, el barrio y la pared del fondo se mueven a distinto ritmo que el piso). Recién cuando llega, se abre el portón de la calle y entran los personajes por ahí.
  - Pablo y Panchi llegan al patio charlando sobre el cumple y lo que pasó el año pasado con los regalos. Al fondo del patio, a un lado del cantero hay un arbusto grande con flores (al lado del arbolito) y al otro el Gol gris estacionado, donde está escondido Popi. El árbol, el Gol y los arbustos quedan apoyados en el piso durante la bajada de la cámara.
  - Suben la escalera hasta el departamento 1B y Pablo busca los regalos debajo de la cama. En su lugar encuentra una nota firmada "A" (y una pluma sospechosa): los regalos están "bien, bien, bieeen abajo".
  - "Mientras tanto, muy, muy abajo...": la cámara baja hasta el primer cofre, que brilla un rato, y vuelve al departamento.
  - Se miran con un "?" y se dan cuenta: ¡abajo de ellos! Después la cámara va hasta el taller de Carlos, donde ahora venden palas, y al final sube al cielo.
- La intro tiene barras de cine, zoom de cámara, diálogos con retrato que se escriben letra por letra (click, Espacio o Enter para avanzar) y un botón para saltarla.
- El guión está en [`src/intro.js`](src/intro.js), en la función `script()`. El texto de la nota es `NOTE_TEXT`.
- La pantalla de inicio, **Cumple Panchita: Salven los regalos 2**, tiene de fondo el cielo del juego. Ahí se elige personaje y hay botones para Empezar (o Continuar), Configuración (sonido y volúmenes), Controles y para ver la intro otra vez.
- Al empezar, la cámara baja del cielo hasta el departamento y arranca la partida.

## Cómo se juega

- Arrancan en el departamento **1B**, en el primer piso. Bajan por la escalera al patio y cavan en el **cantero del medio** (las baldosas no se rompen).
- Si al cavar queda un pedacito de tierra suelto (rodeado de aire) más chico que un círculo del 70% del radio de la pala inicial (7 px), se rompe solo, para no quedar trabado encima. Si es más grande, queda flotando como una roca. Lo pegado a roca dura, cristal o estructuras no se rompe.
- **Arrancan sin equipo:** sin pala, sin jetpack y sin batería. La primera vez que van a la ventanita del Taller hay una escena con Carlos ("¿cómo sabés que están abajo?" "No, nada... siempre pasa") y les da el equipo: aparece un cartel con la pala (para cavar y bajar), el jetpack (para volver a subir) y la batería (si se acaba, no se puede cavar ni subir). Recién ahí pueden cavar y volar. El Taller para comprar mejoras abre después de que aparece Popi.
- La tierra esconde monedas, billetes, lingotes y gemas. Todo va a una billetera compartida.
- En el **Taller**, una casa rodante vintage estacionada a la derecha del patio, se compra por la ventanita-mostrador (hay que pararse frente a ella). Se venden mejoras, compartidas para los dos:
  - **Herramienta de cavar (pala → taladro)**: más fuerza y más ancha en una sola mejora (antes la pala ancha era aparte; a las partidas viejas se les devolvió lo que habían gastado en ella). Desde el nivel 3 pasa a ser un taladro; el último es el Taladro cósmico. Cada capa (tierra, arcilla, piedra, granito, basalto, abismo, obsidiana) necesita una herramienta más fuerte.
  - **Batería**: más energía (el último nivel es infinita).
  - **Armadura**: menos daño por caídas (el anteúltimo nivel te hace inmune; el último además baja 80% el daño de la lava).
  - **Jetpack**: en el aire, tocar saltar otra vez lo prende: si venías cayendo frena de a poco (no de golpe) y quedás flotando quieto; desde ahí te movés para arriba, abajo y a los costados. Saltar otra vez (Espacio, A o SALTAR; la W no, porque sube) lo apaga; también E / X / APAGAR, y se apaga solo al tocar el piso o al quedarte sin energía. Cada nivel sube más rápido (las mismas velocidades del jetpack de antes: 85 → 420), se mueve más rápido a los costados (70 → 210) y responde más: al principio cuesta un poco arrancar y frenar, y el último es rapidísimo y precisísimo (como el modo vuelo turbo de antes). Consumo: flotando quieto gasta el 40% de la energía por segundo del nivel, moviéndote a los costados o para abajo el 70% y subiendo el 100%. Los valores están en `JET_HOVER` y `JET_COST` (`src/config.js`).
  - **Jetpack de antes (respaldo):** sigue en el código. Con `JET_MODE = 'clasico'` en `src/config.js` vuelve: mantener saltar empuja para arriba con gravedad, S baja despacio y los dos últimos niveles traen el modo vuelo con E. En la pelea con Aguilus (jetpack cortito y techo) y para el compañero automático se sigue usando el de antes.
  - **Casco de minero**: la lámpara ilumina más lejos bajo tierra.
  - Cada mejora de la herramienta también suma un poco de alcance para cavar.
  - **Pistola de agua** (la sexta, bloqueada con "???" hasta que Carlos se la da): cada nivel tira más rápido (3 → 12 tiros por segundo) y gasta menos batería por tiro (0,6 → 0,16). Cada gotita moja igual en todos los niveles.
- **Popi**, el perro salchicha, se coló en el auto: ya con el equipo de Carlos, la primera vez que pasan por el cantero (aunque sea saltando o volando por encima) el arbusto grande (a la derecha del arbolito) se mece, sale Popi de un salto y se suma a la aventura. Ahí se abre el Taller. Si llegaron abajo sin pasar por las escenas (por ejemplo, probando la pelea desde la pausa), ya tienen el equipo y Popi los espera en el patio. Después lo pueden dejar en el patio y volver a buscarlo (acercate y apretá E, o desde el taller): con casquito y mini jetpack te sigue solo (camina, salta y vuela), te ayuda a cavar los bloques de al lado al 25% de tu ritmo, y no gasta energía ni se lastima.
- **Compañero:** si jugás con Pablo, Panchi te acompaña manejada por la compu (y al revés). Te sigue más o menos libre, vuela con vos, junta lo que encuentre y cava al costado de donde estás cavando; no se lastima ni gasta energía. Cada 120 m charlan con burbujitas de diálogo (sin frenar el juego). Se prende o apaga en Configuración. Está armado para que más adelante el compañero lo pueda manejar otra persona.
- En el taller también se compran **antorchas** ($25): iluminan una zona grande y no se rompen al cavar.
- Cavar y volar gastan energía. En el departamento se recargan la energía y la vida.
- Si te quedás sin energía bajo tierra o te caés muy fuerte, te desmayás: volvés a casa y perdés el 10% de la plata.
- De los **1000 m** para abajo aparece la **obsidiana** (negrísima, se mezcla con el abismo), con cuevas grandes para volar, cada vez menos tesoros y **parches de lava**: brilla, quema, y si cavás por debajo se derrama como un líquido.
- **Al abrir un cofre** aparece el cartel del regalo: un titular grande que entra letra por letra ("¡¡El primer regalo!!", "¡¡El segundo regalo!!", "¡¡El regalo final!!"), papel picado cayendo, el dibujo que aparece con un rebote, el nombre del regalo, a cuántos metros estaba y su texto. El **primer regalo** es una caja de bombones **Ferrero Rocher** dibujada en pixel art, con un bombón gigante adelante (papel dorado arrugado y el pirotín marrón con su guarda dorada): "Bombones!!!". Los títulos y textos de los regalos están en `GIFTS` (`src/config.js`).
- **Las aguilitas** (después del primer regalo): al cerrar el cartel de los bombones se escucha algo... y bajan por el túnel tres aguilitas de Aguilus ("¡¿Aguilitas?! ¡Son las ayudantes de Aguilus!"). Sin con qué defenderse, hay que escapar para arriba con el jetpack. Desde entonces, de los **300 m** para abajo van apareciendo de a una desde las cuevas y los huecos ya cavados (nunca de adentro de la tierra), fuera de la pantalla, y persiguen: revolotean alrededor, titilan con un "!" rojo y se tiran en picada (8 de daño por picotazo, con empujón). En la oscuridad se les ven los ojitos. No suben más arriba de los **270 m** (el primer cofre está justo a 300 m: así hay un tramo para escaparse); ahí esperan un ratito y se vuelven a su cueva. Cuanto más hondo, más seguido aparecen y más hay a la vez (2 a 5). Los valores están en `EAGLETS` (`src/config.js`).
- **La pistola de agua:** al volver al Taller escapando, Carlos dice que es "normal, todos los años lo mismo" y les da una **súper pistola de agua** que va enchufada a la batería (cada tiro gasta un poquito de energía). Se cambia entre la pala/taladro y la pistola con **Q** (teclado), **B** (joystick) o el botón **CAMBIAR** (celu). Con la pistola: en la compu se apunta con el mouse y se tira con el click; con joystick, el stick derecho apunta y tira al mismo tiempo; en el celu, el joystick de la derecha o tocando la pantalla. Cuatro gotitas bajan una aguilita (cae dando vueltas: "¡PÍO!"). Ahí se desbloquea su mejora en el Taller.
- A los **1500 m** la roca termina en una línea ondulada: abajo está el **núcleo**, una caverna enorme de magma. Al romper el piso caés unos 190 m (el fondo se mueve con parallax: magma lejos y, hacia abajo, un mundo abierto de cuevas de lava con mesetas, cascadas y un lago) hasta una plataforma sobre un mar de lava. La lava que se derrama desde arriba se va evaporando mientras cae. El último cofre está en la punta de abajo a la derecha de la plataforma (por ahora no se abre).
- La lava se guarda tal como quedó: si se derramó, no vuelve a aparecer al recargar. La que queda cayendo fuera de pantalla sigue moviéndose de a poco.

## Aguilus (el jefe)

- Al pisar la plataforma del núcleo arranca una charla con **Aguilus**, el águila mago que escondió los regalos. Es más alto y estilizado que Pablo y Panchi, con túnica larga y báculo. La pareja cae detrás y da los consejos para la pelea.
- **¡Pistolas afuera!:** Aguilus se eleva riéndose ("¡con esos taladritos no me hacen ni cosquillas!") y Panchi se acuerda de las pistolas de agua de Carlos: "si a las aguilitas no les gusta el agua... ¡a su jefe tampoco!". Las sacan y hay una cinemática de pelea con primeros planos de los tres y "¡A PELEAR!". (Si llegaran al fondo sin haber vuelto al Taller después de las aguilitas, queda la versión de antes: el recuerdo en sepia del "interruptor secreto" que transforma los taladros en pistolas.)
- **Pelea:** se apunta y se tira agua. En la compu, con el mouse (mantener el click); en el celu, con el joystick derecho (el izquierdo mueve y, para arriba, vuela); con joystick, stick derecho + RT. Cada gotita le saca 1 de vida a Aguilus (tiene **750**, barra abajo en el centro; antes eran 500, pero ahora llegan con la pistola mejorada). Cada pistola tira a la velocidad de su mejora del Taller (como mínimo 6 tiros por segundo) y en la pelea no gasta batería.
  - Aguilus vuela de un lado al otro y alterna hechizos: **rocas de magma** (el agua las apaga y se vuelven piedras grises que no lastiman), **plumas-dardo**, **columnas de fuego**, **picadas** con ondas de choque que hay que saltar, y llama **aguilitas** (8 gotitas cada una) que revolotean y se tiran en picada. Mientras las llama tiene un escudo violeta donde el agua rebota. Las aguilitas, al caer, salen despedidas, rebotan en la plataforma, ruedan y se caen al mar de lava.
  - Al 66% de vida se enoja (más rápido, más plumas y un **rayo violeta** que apunta con una línea de aviso) y al 33% se pone furioso (**lluvia de meteoritos** y más aguilitas).
  - **Revivir:** si a alguien se le termina la vida queda tirado con estrellitas; el otro se acerca y aprieta E (o REVIVIR, o X) varias veces hasta llenar la barrita, y se levanta con la vida llena. Jugando solo, el compañero bot pelea al lado (aunque el modo de a dos esté apagado), esquiva, tira agua y te levanta; vos también lo podés levantar a él. Si caen los dos, se desmayan, aparecen en casa (con una pluma violeta en la almohada) y Aguilus se recupera.
  - En la pelea el jetpack dura muy poquito, hay un techo invisible y no se puede salir de la plataforma.
  - Cuando vuelven a bajar después de perder, Aguilus los gasta con una charla distinta según cuántas veces les ganó, y vuelven a sacar las pistolas.
  - Para probar la pelea sin jugar todo: en la pausa está **Pelear con Aguilus**, que te deja en la plataforma del núcleo.
- **Final:** Aguilus queda tirado, se rinde y les ruega que no lo dejen ahí abajo. Se abrazan los tres, salen volando por el pozo del cantero y aterrizan sobre las baldosas al lado del arbolito, donde Aguilus jadea, se recompone y se va volando. Termina con un chiste con Carlos y, al terminar la última charla, la cámara sube al cielo (al revés que la bajada de la intro) mientras la tarde vuelve a celeste, y aparece otra vez el menú principal.
- Los guiones están en [`src/boss.js`](src/boss.js) (`encounterScript` y `victoryScript`); el sprite de Aguilus, en [`src/aguilus.js`](src/aguilus.js).
- El medidor de la derecha marca la profundidad y dónde están los regalos.
- **Música (hecha con ElevenLabs):** la intro arranca con *Nota misteriosa*; cuando Pablo dice "Esperá..." la música se apaga y queda en silencio mientras descubren que no están los regalos y leen la nota; al cerrar la nota arranca *A buscar los regalos*, que sigue hasta el final de la intro. En la pantalla del título suena siempre *Patio soleado*. En el juego cambia según la profundidad, 3 canciones por zona (el combate final arranca con *Lluvia de magma*). *Cumple en el barrio* y *Rumbo a los regalos* quedan de respaldo, sin usarse. Las canciones programadas en código (`src/music.js`) también quedan de respaldo: solo suenan si un mp3 no carga. En Configuración, **Escuchar canciones** permite elegir cualquiera para probarla (cada canción tiene su volumen afinado a oído: `gain` en el manifest y `GAIN` en el script) y **Efectos de sonido** muestra todos los efectos numerados. Para generar canciones: `ELEVENLABS_API_KEY=tu_clave node tools/generar-musica.mjs` (o la clave en un archivo `.env.local`, que no se sube); quedan en `src/music/gen/` con su `manifest.json` (dentro de `src/` porque Cloudflare publica solo `index.html`, `styles.css` y `src/`). Con un número (`node tools/generar-musica.mjs 4`) rehace solo esa, y `--todas` rehace todas; los textos que se le piden a ElevenLabs están en el mismo script. Los efectos grabados se hacen con `tools/generar-efectos.mjs` y quedan en `src/sfx/gen/`. El menú **Efectos de sonido** los muestra numerados, tal como suenan en el juego; el volumen de cada uno está afinado a oído (`SFX_VOL` en `src/audio.js`). En el script, la lista `USE` dice cuáles grabadas usa el juego y `VOL` el volumen extra de cada una; las que no se usan quedan para comparar, y las versiones descartadas se guardan en `src/sfx/gen/respaldo/`. Si una grabada no carga, suena la de código.
- La música cambia con la profundidad: tres canciones para la superficie (hasta 300 m), tres para la zona media (300 a 800 m), tres para lo profundo (800 a 1500 m) y tres de combate final en el núcleo. Dentro de cada zona se alternan al azar, con fundidos entre una y otra. Cada vuelta de una canción suena distinta: la primera arranca sin batería, después entran una segunda voz que armoniza y los arpegios, hay redobles al final de cada vuelta y muchas suben un tono en la última. Hay varios instrumentos (cuadrada, campana, cuerda pulsada, coro, sierra épica) y ritmos (cumbia, latido, galope de batalla). Están escritas en texto en [`src/music.js`](src/music.js).
- El progreso se guarda solo en el navegador (localStorage).

## Dónde cambiar cosas

Todo lo ajustable está en [`src/config.js`](src/config.js):

- `GIFTS`: profundidad, título y texto de cada regalo. **Acá van los regalos de verdad.**
- `CHARACTERS`: nombres de los personajes.
- `UPGRADES`: precios y valores de las mejoras.
- `ITEMS` / `LAYER_LOOT`: cuánto vale cada tesoro y qué tan seguido aparece.
- `DIG`, `PHYS`: velocidad de cavado, salto, daño por caída, etc.
- `ENDING_TEXT`: mensaje final.

## Estructura

```
index.html        HUD, menús y controles táctiles
sandbox.html      redirige al sandbox (`?sandbox`)
styles.css        estilos de la interfaz
server.js         servidor local sin dependencias
src/
  main.js         loop del juego, estados, eventos (taller, cofres, desmayos)
  scene.js        motor de escenas: actores, cámara con zoom, diálogos
  intro.js        guión de la cinemática de inicio y la nota
  eaglets.js      aguilitas en el pozo (desde el primer regalo) y el agua de la pistola fuera de la pelea
  boss.js         Aguilus: encuentro, pelea con rocas de magma y final
  aguilus.js      sprite de Aguilus (más alto, con báculo y poses)
  sandbox.js      sandbox para ver los personajes (Pablo, Panchi, Carlos y Aguilus) y la casa rodante
  config.js       todos los números y textos ajustables
  world.js        generación del mundo, cavado libre (terreno de 2 px), render por chunks
  tiles.js        tipos de bloque y texturas pixel art
  structures.js   edificio, departamento, escalera, casa rodante del taller (con Carlos), paredón, portón y patio
  sprites.js      personajes, tesoros, cofre, perro, íconos, fuente pixel
  giftart.js      dibujos de los regalos (la caja de Ferrero Rocher)
  player.js       física, cavado, jetpack, energía, caídas, animación
  background.js   cielo, nubes, barrio, costa y mar
  lighting.js     oscuridad del subsuelo y luces
  popi.js         Popi, el perro compañero (seguir, volar, ayudar a cavar)
  buddy.js        IA del compañero (sigue, vuela y ayuda a cavar)
  chatter.js      charlas entre Pablo y Panchi cada 120 m (burbujas de diálogo)
  net.js          jugar online de a dos (sala con código, sincronización)
  entities.js     partículas, tesoros que saltan, textos flotantes
  input.js        teclado, mouse y táctil
  audio.js        efectos de sonido (WebAudio, sin archivos)
  music.js        canciones por zona y director de música (fundidos)
  save.js         guardado (localStorage; preparado para Netlify Blobs)
```

Todo el arte se dibuja por código: no hay imágenes ni sonidos externos.

## Próximos pasos

- [ ] Cinemática inicial con el papel que marca dónde están los regalos
- [ ] Contenido real de los tres regalos
- [ ] Segundo jugador online (dos dispositivos al mismo tiempo)
- [ ] Deploy en Netlify + guardado en Netlify Blobs
