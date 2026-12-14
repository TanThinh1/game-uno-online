/** Địa chỉ server: biến môi trường khi triển khai, mặc định cùng máy cổng 2567. */
export function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.hostname}:2567`;
}

/** Cùng server nhưng qua HTTP(S), không có dấu / ở cuối. */
export function serverHttpUrl(): string {
  return serverUrl().replace(/^ws/, "http").replace(/\/$/, "");
}
