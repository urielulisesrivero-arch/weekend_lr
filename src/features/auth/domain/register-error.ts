/** What to tell the person when Supabase could not create the account. */
export function registerErrorMessage(code: string | undefined) {
  switch (code) {
    case "over_email_send_rate_limit":
      return "No pudimos enviar el código ahora. Espera unos minutos e intenta de nuevo.";
    case "user_already_exists":
    case "email_exists":
      return "No pudimos crear la cuenta. Si ya tienes una, inicia sesión.";
    default:
      return "No pudimos crear tu cuenta en este momento. Intenta de nuevo en unos minutos.";
  }
}
