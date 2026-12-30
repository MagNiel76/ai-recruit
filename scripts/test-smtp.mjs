import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export async function startSmtpCapture({ spoolPath }) {
  fs.mkdirSync(path.dirname(spoolPath), { recursive: true });
  const spool = fs.createWriteStream(spoolPath, { flags: "w" });
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.setEncoding("utf8");
    let buffer = "";
    let inData = false;
    let dataLines = [];
    let from = "";
    let to = [];
    const writeLine = (line) => {
      socket.write(`${line}\r\n`);
    };
    writeLine("220 localhost ESMTP AI Recruit Test SMTP");
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const index = buffer.indexOf("\r\n");
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            spool.write(
              `${JSON.stringify({
                receivedAt: new Date().toISOString(),
                from,
                to,
                raw: dataLines.join("\r\n"),
              })}\n`,
            );
            dataLines = [];
            from = "";
            to = [];
            writeLine("250 2.0.0 queued");
          } else {
            dataLines.push(line.startsWith("..") ? line.slice(1) : line);
          }
          continue;
        }
        const upper = line.toUpperCase();
        if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
          socket.write("250-localhost\r\n250-SIZE 11534336\r\n250-8BITMIME\r\n250 OK\r\n");
        } else if (upper.startsWith("MAIL FROM:")) {
          from = line.slice(10).trim();
          writeLine("250 2.1.0 OK");
        } else if (upper.startsWith("RCPT TO:")) {
          to.push(line.slice(8).trim());
          writeLine("250 2.1.5 OK");
        } else if (upper === "DATA") {
          inData = true;
          writeLine("354 End data with <CR><LF>.<CR><LF>");
        } else if (upper === "RSET") {
          from = "";
          to = [];
          dataLines = [];
          writeLine("250 2.0.0 OK");
        } else if (upper === "NOOP") {
          writeLine("250 2.0.0 OK");
        } else if (upper === "QUIT") {
          writeLine("221 2.0.0 Bye");
          socket.end();
        } else {
          writeLine("250 2.0.0 OK");
        }
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("SMTP 测试服务未能获取端口。");
  }
  return {
    port: address.port,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
      await new Promise((resolve) => spool.end(resolve));
    },
  };
}
