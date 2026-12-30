if (typeof window !== "undefined") {
  throw new Error("服务端日志模块不能在浏览器中运行。");
}

type LogLevel = "info" | "warn" | "error";

/**
 * 仅输出结构化事件和安全字段。调用方不得传入密码、Cookie、API Key、
 * 数据库连接串、简历文本或提示词正文。
 */
export function logStructured(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {},
) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
