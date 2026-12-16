/** Mock provider AI: mencatat prompt yang diterima, lalu membalas jawaban tetap. */
import { createServer } from "node:http";
import { appendFileSync } from "node:fs";
const CATAT = process.env.MOCK_CATAT ?? "/tmp/mock-ai-prompt.txt";
createServer((req, res) => {
  let badan = "";
  req.on("data", (c) => (badan += c));
  req.on("end", () => {
    appendFileSync(CATAT, badan + "\n---\n");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: "JAWABAN UJI: dua proyek berstatus Anomali menurut data publik saat ini." } }] }));
  });
}).listen(4599, "127.0.0.1", () => console.log("mock provider siap di 4599"));
