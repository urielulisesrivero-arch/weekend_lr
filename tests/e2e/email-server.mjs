// Stands in for the email service, so the tests never send a real email.
import { createServer } from "node:http";

const emails = [];
const refused = new Set();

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
  let text = "";
  for await (const chunk of request) text += chunk;
  const batch = JSON.parse(text);
  // The first time, it refuses the messages that ask for it, like when the daily limit is over.
  const { subject } = batch[0];
  if (subject.startsWith("Límite") && !refused.has(subject)) {
    refused.add(subject);
    return answer(429, { name: "daily_quota_exceeded" });
  }
  emails.push(...batch);
  answer(200, { data: batch.map((_, index) => ({ id: String(index) })) });
}).listen(3199, "127.0.0.1");
