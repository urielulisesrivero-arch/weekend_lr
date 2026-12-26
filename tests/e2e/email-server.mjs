// Stands in for the email service, so the tests never send a real email.
import { createServer } from "node:http";

const emails = [];
const limited = new Set();

createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const answer = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (request.method === "GET") {
    return answer(
      200,
      emails.filter((email) => email.to === url.searchParams.get("to")),
    );
  }
  // The tests turn on and off the daily limit for the emails with a subject.
  const subject = url.searchParams.get("limit");
  if (request.method === "PUT") return answer(200, limited.add(subject).size);
  if (request.method === "DELETE") return answer(200, limited.delete(subject));
  let text = "";
  for await (const chunk of request) text += chunk;
  const email = JSON.parse(text);
  if (limited.has(email.subject)) return answer(402, { code: "not_enough_credits" });
  emails.push({ to: email.to[0].email, subject: email.subject, html: email.htmlContent });
  answer(201, { messageId: String(emails.length) });
}).listen(3199, "127.0.0.1");
