import { createServer } from "node:http";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "@gamebai/shared-types";
import { BanChoiRoom } from "./BanChoiRoom.js";
import { initMonitoring } from "./monitoring.js";
import { installRelay } from "./relay.js";

await initMonitoring();

const port = Number(process.env.PORT ?? 2567);

// Colyseus tự gắn route HTTP (ghép phòng, /__healthcheck) vào httpServer này.
const httpServer = createServer();
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
  greet: false,
});
gameServer.define(ROOM_NAME, BanChoiRoom);

await gameServer.listen(port);
// Báo lỗi và số liệu của trình duyệt đi qua server, để trình chặn quảng cáo không chặn.
installRelay(httpServer);
console.log(
  `Server chạy tại ws://localhost:${port} (kiểm tra: http://localhost:${port}/__healthcheck)`,
);
