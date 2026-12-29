/**
 * What a robot tries first. One of these words is still easy to guess with a few numbers or symbols
 * before or after it, or with "0" for "o". In lower case and without accents.
 */
const WORDS = new Set(
  `
  password passwort passwordpassword mypassword pass contrasena contrasenia micontrasena
  tucontrasena nuevacontrasena contrasenasegura clave claves miclave minuevaclave secreto secreta secret
  admin administrador administrator usuario user guest root login welcome bienvenido bienvenida
  default changeme cambiame letmein trustno whatever test testing prueba cliente clientes
  qwer qweasd qweasdzxc qwerty qwertyui qwertyuiop qwert azerty asdf asdfgh asdfghjkl zxcvbn zxcvbnm qazwsx qazwsxedc
  abc abcd abcde abcdef abcdefg iloveyou loveyou love lovely teamo teamomucho teamoamor teamobebe
  tequiero tequieromucho amor amorcito amormio miamor mivida amigo amiga amigos amigas familia
  mifamilia corazon hermosa hermoso princesa princess sunshine flower flowers chocolate cookie
  butterfly mariposa estrella estrellita angel angelito hola holahola holaquetal holamundo hello helloworld
  jesus jesucristo cristo diosesamor diosteama dios gracias feliz felicidad alegria libertad
  football futbol baseball basketball soccer superman batman spiderman pokemon naruto dragon
  dragonball starwars monkey shadow master killer computer computadora internet google facebook
  instagram whatsapp samsung minecraft freefire roblox fortnite playstation nintendo
  michael michelle jennifer jordan charlie jessica ashley alexander samantha elizabeth christian
  agustin agustina alejandra alejandro andrea camila carlos carolina cristian daniel diego estefania
  facundo federico fernanda fernando florencia francisco franco gabriel gabriela gonzalo guadalupe
  jose juan julieta lautaro leandro lucas luciana maria mariana martin martina matias micaela
  milagros nicolas nicole pablo pedro rocio rodrigo santiago sebastian sofia tomas valentina victoria
  argentina vamosargentina mexico colombia america larioja rioja riojano riojana riojanos buenosaires cordoba messi leomessi lionelmessi maradona
  diegomaradona boca bocajuniors bostero river riverplate gallina racing racingclub independiente
  sanlorenzo rosariocentral talleres belgrano newells barcelona realmadrid liverpool chelsea
  campeon campeones cocacola quilmes fernet
  barberia barbershop barber barbero corte peluqueria weekend weekendlr weekendclub weekendbarber weekendbarberia weekendlarioja weekendclothing
  `
    .trim()
    .split(/\s+/),
);

/** Common ones that follow the keys of the keyboard, or that mix a word with its own numbers. */
const OTHERS = new Set(
  "12345678910 1234567891011 123654789 987456321 159753456 12131415 11112222 111222333 1q2w3e4r 1q2w3e4r5t 1q2w3e4r5t6y q1w2e3r4 q1w2e3r4t5 1qaz2wsx 1qaz2wsx3edc 1qaz@wsx 1qazxsw2 zaq12wsx zaq1xsw2 147258369 159357456 123qweasd 123qweasdzxc qwe123qwe 123qwe123 123abc123 abc123abc 1234qwer 12345qwert a1b2c3d4 a1b2c3d4e5 1a2b3c4d trustno1 789456123 741852963 11223344 1122334455 112233445566 12341234 123123123 123321123 1234554321 12344321 football1 blink182 ncc1701d".split(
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

/** No password is longer. The patterns below would take very long with a text of a robot. */
const MAX_LENGTH = 72;

/** What people add to a word. More than this could be a good password that has the word. */
const MAX_EXTRA = 6;

/** Whether it follows a row of the keyboard, or repeats up to four characters, such as a year. */
function isPattern(text: string) {
  return ROWS.some((row) => row.includes(text)) || /^(.{1,4})\1+$/u.test(text);
}

/** Fewer than five say little about the rest of the password. */
function isDigitPattern(digits: string) {
  return digits.length >= 5 && (OTHERS.has(digits) || isPattern(digits));
}

/** Only a date, such as a birthday, written as 25051990, 25/5/90, or 1990-05-25. */
function isDate(text: string) {
  return (
    /^(0?[1-9]|[12]\d|3[01])[ ./-]?(0?[1-9]|1[0-2])[ ./-]?(19|20)?\d\d$/.test(text) ||
    /^(19|20)\d\d[ ./-]?(0?[1-9]|1[0-2])[ ./-]?(0?[1-9]|[12]\d|3[01])$/.test(text)
  );
}

/** Whether it is one of the passwords that people use the most, so it is easy to guess. */
export function isCommonPassword(password: string) {
  if (password.length > MAX_LENGTH) return false;
  // The accents, and the tilde of ñ, become separate characters.
  const plain = password
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    // "boca juniors" is as common as "bocajuniors".
    .replace(/(?<=\p{L})[ ._-]+(?=\p{L})/gu, "");
  if (OTHERS.has(plain) || isPattern(plain) || isDate(plain)) return true;

  const letters = plain.replace(/\P{L}/gu, "");
  const digits = plain.replace(/\D/g, "");
  // Such as "Aa123456" or "1234567a".
  if (letters.length <= 3 && isDigitPattern(digits)) return true;

  const word = plain.replace(/^[^a-z]+|[^a-z]+$/g, "");
  const readable = word.replace(/[^a-z]/g, (character) => LOOK_ALIKES[character] ?? character);
  if (!WORDS.has(word) && !WORDS.has(readable)) return false;
  const extra = plain.replace(word, "");
  return extra.length <= MAX_EXTRA || isPattern(extra) || isDigitPattern(extra.replace(/\D/g, ""));
}

/** Whether it is the email of the person, or its name before the @. */
export function isFromEmail(password: string, email: string) {
  const plain = password.trim().toLowerCase();
  const address = email.trim().toLowerCase();
  return plain === address || plain === address.split("@")[0];
}
