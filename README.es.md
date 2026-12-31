<h1 align="center">TCHESSE</h1>

<p align="center">Jugar, entender tus partidas, progresar.<br>Gratis, de código abierto, sin anuncios, sin cuenta. Para Windows, en inglés, francés y español.</p>

<p align="center"><a href="README.md">English</a> · <a href="README.fr.md">Français</a> · <b>Español</b></p>

<p align="center"><img src="images/accueil.webp" width="860" alt="La pantalla de inicio de TCHESSE"></p>

## Por qué

En Chess.com, jugar es gratis. Entender por qué has perdido lo es mucho menos: un análisis completo al día, tres problemas, y el resto con suscripción.

TCHESSE va al lado. Sigues jugando en Chess.com y vienes aquí para analizar y entrenar todo lo que quieras.

|  | Chess.com gratis | Chess.com de pago | TCHESSE |
| --- | --- | --- | --- |
| Análisis completo de una partida | 1 al día | ilimitado desde Platinum | **ilimitado** |
| Explicaciones escritas de las jugadas | no se indica | en todas las jugadas con Diamond | **incluidas** |
| Problemas con puntuación | 3 al día | ilimitados desde Gold | **ilimitados** |
| Problemas contrarreloj | 1 al día | ilimitados desde Gold | **ilimitados** |
| Bots | más de 20 | más de 100 desde Gold | 10, ajustados con jugadores reales, más Stockfish |
| Jugar contra personas reales | sí | sí | no |
| Lecciones y vídeos | algunos | sí | no |

<sub>Según la [ayuda oficial de Chess.com](https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me), consultada el 31 de diciembre de 2026. TCHESSE no tiene ninguna relación con Chess.com.</sub>

## Analizar

<img src="images/analyse.webp" width="860" alt="Una partida analizada">

Escribe tu nombre de usuario de Chess.com, sin contraseña: tus últimas partidas llegan solas. Stockfish las revisa en tu PC y TCHESSE explica con palabras sencillas lo que pasó, jugada a jugada.

- La precisión de los dos jugadores, el gráfico de la partida y las jugadas clasificadas, de brillante a error grave.
- En cada error: por qué lo es, qué podía hacer el rival y qué había que jugar.
- Puedes repetir tus errores hasta encontrar la buena jugada.

## Jugar contra bots que se equivocan como las personas

<img src="images/jouer.webp" width="860" alt="La elección del bot">

Diez bots, de 400 a 2200, cada uno con su metal y su carácter. Han aprendido de unas 14 000 partidas rápidas reales. No juegan la mejor jugada: juegan la que haría una persona de su nivel, con errores que tienen lógica.

<img src="images/partie.webp" width="860" alt="Una partida en curso">

El metal reacciona durante la partida. Al terminar, un clic basta para analizarla.

El undécimo rival es el propio Stockfish, a plena potencia. Hasta los campeones del mundo pierden contra él, pero nada te impide intentarlo.

## Probarlo todo en el laboratorio

<img src="images/labo.webp" width="860" alt="Una posición explicada en el laboratorio">

Un tablero donde todo está permitido, para probar una idea o explicarle una posición a alguien.

- **Colocar**: pon las piezas a mano, o pega una posición (FEN) o una partida (PGN).
- **Explorar**: juegas con los dos bandos. Vuelve atrás, juega otra cosa y aparece una variante. Añade notas, flechas y casillas de cuatro colores, y enciende Stockfish cuando quieras su opinión.
- **Jugar desde aquí** contra cualquier bot, o contra Stockfish.
- **Guardar** tus posiciones, o copiarlas con sus variantes, notas y flechas.

Una partida analizada se abre en el laboratorio con un clic.

## Entrenar

<img src="images/puzzles.webp" width="860" alt="Los modos de problemas">

- **A medida**: problemas sacados de tus propios errores.
- **Ráfaga**: todos los problemas que puedas contra el reloj.
- **Revancha**: tus propios errores vuelven. Mira por qué la jugada era mala, encuentra la correcta y quédate con la regla.
- **Libre**: eliges el tema y el nivel.
- **Crear**: problemas inéditos, sacados de partidas de torneo reales.

<img src="images/rangs.webp" width="860" alt="Los rangos">

## Código abierto

Está todo aquí: el programa, los scripts que crean sus problemas y sus imágenes, y el taller donde se entrenaron los bots. Léelo, cámbialo, compártelo, bajo licencia [GPL 3](LICENSE).

Es normal desconfiar de un .exe de un desconocido. Este no tiene nada que esconder: su código está en este repositorio, y puedes [compilarlo tú mismo](#compilarlo-tú-mismo) en lugar de descargarlo.

TCHESSE no ha inventado nada. Reúne lo que otros decidieron compartir: [Stockfish](https://stockfishchess.org) para el análisis, y [Lichess](https://lichess.org) para los problemas, el tablero y las piezas. Gracias a ellos.

## Instalar

1. Descarga el zip de la [última versión](../../releases/latest), haz clic derecho y elige **Extraer todo**.
2. Abre `TCHESSE.exe` sin sacarlo de su carpeta.
3. Si Windows muestra una pantalla azul, haz clic en **Más información** y luego en **Ejecutar de todas formas**. Solo significa que el programa no está firmado, porque la firma es de pago.
4. La primera vez, haz clic en **Download Stockfish**. Tarda unos segundos y se hace una sola vez.
5. El programa se abre en inglés. Para el español: **Settings**, **General**, **Language**.

### Actualizaciones

Cuando sale una versión nueva, TCHESSE lo dice al abrirse y ofrece instalarla. Tus partidas y tus ajustes no cambian.

### De dónde viene Stockfish

[Stockfish](https://stockfishchess.org) es el motor que calcula los análisis. Es libre y gratuito. TCHESSE lo descarga de la [página oficial del proyecto](https://github.com/official-stockfish/Stockfish/releases), compara el archivo con la huella publicada, comprueba que arranca y lo instala. ¿Sale una versión nueva? **Ajustes, General, Stockfish.**

### Tus datos

Tu perfil, tus partidas y tus análisis se quedan en tu PC. TCHESSE solo se conecta a Chess.com, para leer tus partidas públicas, y a GitHub, para Stockfish y las versiones nuevas.

## Compilarlo tú mismo

<details>
<summary>Para quien quiera tocar el código</summary>

Hacen falta [Node](https://nodejs.org) y [Rust](https://rustup.rs).

```powershell
cd source
npm install
npx tauri build --no-bundle
```

El programa sale en `source/src-tauri/target/release/tchesse.exe`. A su lado, una carpeta `data` debe contener dos bases, demasiado grandes para GitHub:

| Archivo | De dónde viene |
| --- | --- |
| `data/puzzles.db` | la [base de problemas de Lichess](https://database.lichess.org/#puzzles), procesada con `source/outils/construire_puzzles.py` |
| `data/parties.db` | las [partidas de torneo de Lichess](https://database.lichess.org/#broadcasts), procesadas con `source/outils/construire_parties` |

| Carpeta | Contenido |
| --- | --- |
| `source/` | el programa: Svelte para la interfaz, Rust y Tauri para lo demás |
| `source/outils/` | los scripts que crean los problemas, las partidas y las imágenes |
| `bots/` | el taller donde se entrenaron y midieron los bots |

El código y sus comentarios están en francés. Cada texto de la pantalla está escrito en los tres idiomas, uno al lado del otro.

</details>

## Licencias

El código está bajo [GPL 3](LICENSE), como el tablero de Lichess (chessground y chessops) en el que se apoya. Los problemas y las partidas vienen de la base libre de Lichess. Varios juegos de piezas prohíben el uso comercial: este programa se regala, no se vende. Los detalles están en [LICENCES.md](source/src/pieces/LICENCES.md). Fuente Mona Sans: OFL 1.1. Iconos Phosphor, Svelte y Tauri: MIT.
