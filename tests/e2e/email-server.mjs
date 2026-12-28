// Stands in for the email service, so the tests never send a real email, and for Cloudflare.
import { createServer } from "node:http";

const emails = [];
const limited = new Set();
const refused = [];
/** The answers of the check against robots. Each one works once. */
const usedAnswers = new Set();

createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const answer = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (request.method === "GET") {
    const list = url.searchParams.has("refused") ? refused : emails;
    return answer(
      200,
      list.filter((email) => email.to === url.searchParams.get("to")),
    );
  }
  // The tests turn on and off the daily limit for the emails with a subject, or to a person.
  const limit = url.searchParams.get("limit");
  if (request.method === "PUT") return answer(200, limited.add(limit).size);
  if (request.method === "DELETE") return answer(200, limited.delete(limit));
  let text = "";
  for await (const chunk of request) text += chunk;
  if (url.pathname === "/turnstile/v0/siteverify") {
    const { response: person } = JSON.parse(text);
    const success = person.startsWith("person-") && !usedAnswers.has(person);
    usedAnswers.add(person);
    return answer(200, { success, "error-codes": success ? [] : ["invalid-input-response"] });
  }
  const email = JSON.parse(text);
  const to = email.to[0].email;
  if (limited.has(email.subject) || limited.has(to)) {
    refused.push({ to, subject: email.subject, html: email.htmlContent });
    return answer(402, { code: "not_enough_credits" });
  }
  emails.push({
    to,
    from: email.sender.email,
    subject: email.subject,
    html: email.htmlContent,
  });
  answer(201, { messageId: String(emails.length) });
}).listen(3199, "127.0.0.1");
