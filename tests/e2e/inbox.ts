import type { Person } from "./accounts";

const SERVER = "http://127.0.0.1:3199";

type Email = { to: string; from: string; subject: string; html: string };

/** The emails that a person got, the oldest first. */
export async function inbox(person: Person): Promise<Email[]> {
  const response = await fetch(`${SERVER}/?to=${encodeURIComponent(person.email)}`);
  return response.json() as Promise<Email[]>;
}

/** Makes the service refuse the emails with a subject, or to an address, as if a limit was over. */
export async function limitEmails(subjectOrAddress: string, limited: boolean) {
  await fetch(`${SERVER}/?limit=${encodeURIComponent(subjectOrAddress)}`, {
    method: limited ? "PUT" : "DELETE",
  });
}
