import type { Metadata } from "next";
import { captchaSiteKey } from "@/features/auth/server/captcha";
import { SHOP_ADDRESS } from "@/features/settings/domain/place";
import { getWhatsapp } from "@/features/settings/server/settings";
import { whatsappUrl } from "@/features/users/domain/whatsapp";
import { SHOP_NAME } from "@/shared/components/logo";

export const metadata: Metadata = { title: "Privacidad" };

const REQUEST = "Hola, quiero pedir algo sobre mis datos de la página de Weekend: ";

// The owner approves this text. Change it when the site starts to save something else, uses another
// service, or keeps something for another time.
export default async function PrivacyPage() {
  const whatsapp = await getWhatsapp();
  return (
    <>
      <h1>Privacidad</h1>
      <p>
        Aquí te contamos qué datos tuyos guarda {SHOP_NAME}, para qué los usa y cómo puedes pedir
        que los corrija o los elimine. La barbería está en {SHOP_ADDRESS}, La Rioja, y es la
        responsable de esos datos.
      </p>

      <h2>Qué guardamos y para qué</h2>
      <ul>
        <li>
          <strong>Nombre y teléfono:</strong> para saber de quién es cada turno y avisarte si hay
          algún inconveniente.
        </li>
        <li>
          <strong>Correo:</strong> para que entres a tu cuenta, recuperes la contraseña, sepas si tu
          turno cambió y lo recuerdes el día anterior.
        </li>
        <li>
          <strong>Fecha de nacimiento:</strong> para el descuento de cumpleaños, y para saludarte
          ese día si aceptas novedades.
        </li>
        <li>
          <strong>Contraseña:</strong> se guarda cifrada. Nadie de la barbería puede verla.
        </li>
        <li>
          <strong>Comprobantes de pago:</strong> para confirmar que pagaste el turno. Pueden mostrar
          datos de tu banco. También guardamos un código que identifica al archivo, sin mostrar lo
          que dice, para notar si se usa en otro turno.
        </li>
        <li>
          <strong>Turnos, puntos, códigos, misiones y saldo:</strong> para llevar tu cuenta. La
          barbería puede agregar notas sobre tu saldo.
        </li>
        <li>
          <strong>Los cambios que la barbería hace en tu cuenta:</strong> si corrige tu fecha de
          nacimiento, o da de baja o reactiva tu cuenta, queda anotado qué cambió, cuándo y quién lo
          hizo.
        </li>
        <li>
          <strong>Si aceptas novedades:</strong> cuándo aceptaste y qué mensajes te enviamos. Puedes
          dejar de recibirlas cuando quieras, desde tu perfil o desde cada correo.
        </li>
      </ul>
      <p>
        Necesitas dar tu nombre, teléfono, correo y fecha de nacimiento para crear la cuenta, y sin
        cuenta no puedes reservar en la página. Las novedades son opcionales. Si no usas la página,
        la barbería puede anotar tu nombre y, si se los das, tu teléfono y tu fecha de nacimiento,
        para llevar tus visitas y tus puntos. Puedes pedir que los corrija o los elimine.
      </p>
      <p>
        La página también guarda en tu navegador lo necesario para mantener tu sesión y recordar si
        elegiste el modo claro u oscuro. No lo usamos para publicidad.
      </p>

      <h2>Quién los ve</h2>
      <p>
        Los ve quien administra la barbería. Los otros clientes no ven nada tuyo. No vendemos tus
        datos ni los compartimos para publicidad.
      </p>

      <h2>En qué servicios están</h2>
      <p>
        La página funciona con estos servicios, que pueden guardar los datos fuera de Argentina:
      </p>
      <ul>
        <li>
          <strong>Supabase:</strong> guarda las cuentas, los turnos y los comprobantes.
        </li>
        <li>
          <strong>Vercel:</strong> publica la página.
        </li>
        <li>
          <strong>Brevo:</strong> envía los correos.
        </li>
        {captchaSiteKey() && (
          <li>
            <strong>Cloudflare:</strong> comprueba que eres una persona cuando creas la cuenta,
            entras o pides un código. Para eso recibe tu dirección de internet y datos de tu
            navegador.
          </li>
        )}
        <li>
          <strong>GitHub:</strong> guarda las copias de seguridad, cifradas.
        </li>
      </ul>
      <p>
        También guardamos una copia de seguridad cifrada en un disco de la barbería, por si falla
        alguno de esos servicios.
      </p>
      <p>
        El mapa del inicio es de Google, y si nos escribes por WhatsApp, el mensaje pasa por esa
        aplicación. Las dos empresas reciben datos según sus propias reglas.
      </p>

      <h2>Cuánto tiempo los guardamos</h2>
      <ul>
        <li>
          <strong>Tus datos y tus turnos:</strong> mientras tengas la cuenta.
        </li>
        <li>
          <strong>El comprobante de un turno:</strong> mientras tengas la cuenta. Si el turno se
          cancela o se rechaza, lo borramos a los 7 días, o al día siguiente. Solo queda el código
          que lo identifica.
        </li>
        <li>
          <strong>Un comprobante que subiste y no usaste para reservar:</strong> hasta dos días.
        </li>
        <li>
          <strong>Las copias de seguridad, también la del disco:</strong> hasta 30 días. Sirven para
          recuperar los datos si algo falla, y durante ese tiempo pueden tener datos que ya
          eliminamos.
        </li>
      </ul>

      <h2>Cómo pedir que los corrijamos o los eliminemos</h2>
      <p>
        Puedes cambiar tu nombre y tu teléfono en tu perfil. Para corregir otro dato, saber qué
        guardamos o pedir que eliminemos todo,{" "}
        {whatsapp ? (
          <a href={whatsappUrl(whatsapp, REQUEST)}>escríbenos por WhatsApp</a>
        ) : (
          "acércate a la barbería"
        )}
        . Es gratis, y antes vamos a comprobar que la cuenta es tuya.
      </p>
      <p>
        Al eliminar tus datos se borran tu cuenta, tus puntos, tu saldo y sus notas. Los
        comprobantes se borran en los dos días siguientes. Quedan el día, los servicios y el precio
        de tus turnos, sin nada que diga que eran tuyos, para las cuentas de la barbería. También
        queda anotado cuándo se eliminó una cuenta y quién lo hizo, sin decir de quién era. No se
        puede deshacer. Los correos que ya te enviamos pueden seguir un tiempo en los registros de
        Brevo.
      </p>

      <h2>Tus derechos</h2>
      <p>
        La Ley 25.326 de Protección de los Datos Personales te da derecho a acceder a tus datos
        gratis cada seis meses, o antes si tienes un interés legítimo, y a pedir que se corrijan, se
        actualicen o se eliminen.
      </p>
      <p>
        La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley
        N.º 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes
        resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de
        protección de datos personales.
      </p>
    </>
  );
}
