/**
 * What a robot tries first. Someone who writes one of these words with numbers or symbols before
 * or after it, or with "0" for "o", is still easy to guess. In lower case and without accents.
 */
const WORDS = new Set(
  `
  password passwort contrasena contrasenia clave claves miclave minuevaclave secreto secreta secret
  admin administrador administrator usuario user guest root login welcome bienvenido bienvenida
  default changeme cambiame letmein trustno test testing prueba
  qwerty qwertyui qwertyuiop qwert azerty asdf asdfgh asdfghjkl zxcvbn zxcvbnm qazwsx qazwsxedc
  abc abcd abcde abcdef abcdefg iloveyou loveyou love lovely teamo teamomucho teamoamor teamobebe
  tequiero tequieromucho amor amorcito amormio miamor mivida amigo amiga amigos amigas familia
  mifamilia corazon hermosa hermoso princesa princess sunshine flower flowers chocolate cookie
  butterfly mariposa estrella estrellita angel angelito hola holahola holamundo hello helloworld
  jesus jesucristo cristo diosesamor diosteama dios gracias feliz felicidad alegria libertad
  football futbol baseball basketball soccer superman batman spiderman pokemon naruto dragon
  dragonball starwars monkey shadow master killer computer computadora internet google facebook
  instagram whatsapp samsung minecraft freefire roblox fortnite playstation nintendo
  michael michelle jennifer jordan charlie daniel jessica ashley nicole andrea carolina alejandro
  alejandra fernando fernanda sebastian valentina
  argentina larioja rioja riojano riojana buenosaires cordoba messi leomessi lionelmessi maradona
  diegomaradona boca bocajuniors bostero river riverplate gallina racing racingclub independiente
  sanlorenzo campeon campeones
  barberia barbero peluqueria weekend weekendlr weekendclub weekendbarber weekendclothing
  `
    .trim()
    .split(/\s+/),
);

/** Common ones that follow the keys of the keyboard, or that mix a word with its own numbers. */
const OTHERS = new Set(
  "1q2w3e4r 1q2w3e4r5t 1q2w3e4r5t6y q1w2e3r4 q1w2e3r4t5 1qaz2wsx 1qaz2wsx3edc 1qazxsw2 zaq12wsx zaq1xsw2 147258369 159357456 123qweasd 123qweasdzxc qwe123qwe 123abc123 1234qwer 12345qwert 123456ab a1b2c3d4 a1b2c3d4e5 abcd1234 1234abcd trustno1 789456123 741852963 11223344 1122334455 112233445566 12341234 123123123 123321123 1234554321 12344321 football1 blink182 ncc1701d".split(
    " ",
  ),
);

/** The rows of the keyboard, the alphabet, and the numbers. Each one twice, to go on at its end. */
const ROWS = ["1234567890", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkln", "zxcvbnm"]
  .map((row) => row + row)
  .flatMap((row) => [row, [...row].reverse().join("")]);

const LOOK_ALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
  "!": "i",
};

/** Whether it is one of the passwords that people use the most, so it is easy to guess. */
export function isCommonPassword(password: string) {
  // The accents, and the tilde of ñ, become separate characters.
  const plain = password.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const word = plain.replace(/^[^a-z]+|[^a-z]+$/g, "");
  return (
    OTHERS.has(plain) ||
    WORDS.has(word) ||
    WORDS.has(word.replace(/[^a-z]/g, (character) => LOOK_ALIKES[character] ?? character)) ||
    ROWS.some((row) => row.includes(plain)) ||
    // Up to four characters again and again, such as a year.
    /^(.{1,4})\1+$/u.test(plain)
  );
}

/** Whether it is the email of the person, or its name before the @. */
export function isFromEmail(password: string, email: string) {
  const plain = password.trim().toLowerCase();
  const address = email.trim().toLowerCase();
  return plain === address || plain === address.split("@")[0];
}
