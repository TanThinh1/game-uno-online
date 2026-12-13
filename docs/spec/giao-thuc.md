# Giao thức client ↔ server (luồng 2, bổ sung luồng 3)

Server Colyseus 0.18, phòng tên `ban_choi`. Mã phòng 6 ký tự (bảng chữ `ROOM_CODE_ALPHABET`) **chính
là** `roomId`.

## Vào phòng

```ts
import { Client } from "@colyseus/sdk";
const client = new Client("ws://localhost:2567");
const room = await client.create("ban_choi", { name: "Lan" }); // room.roomId là mã phòng
const other = await client.joinById("ABC234", { name: "Minh" }); // vào bằng mã
```

Người vào đầu tiên là chủ phòng. Tối đa 6 ghế (người và máy). Phòng đầy vì có máy thì người mới
được nhường chỗ của một máy. Người thật luôn ngồi trước các máy. Khi chủ phòng bắt đầu, phòng bị
khoá, không ai vào thêm; người cũ vẫn kết nối lại được (xem dưới).

Sau khi gắn xong bộ nghe tin, client gửi `sync` để nhận lại toàn bộ trạng thái (`lobby` và `view`).

## Kết nối lại và máy đánh thay (đặc tả mục 11)

- Rớt mạng (không chủ động rời): server giữ ghế (`onDrop` + `allowReconnection`), 30 giây ở sảnh,
  10 phút khi đang chơi. SDK tự nối lại khi mạng chập chờn; tải lại trang thì client dùng
  `room.reconnectionToken` lưu ở `sessionStorage` (`client.reconnect(token)`).
- Mất kết nối quá 60 giây khi đang chơi, hoặc hết giờ 3 lượt liên tiếp: bot Thường đánh thay
  (`players[i].autoplay = true`). Người đó kết nối lại, hoặc gửi bất kỳ ý định nào (nút "Tôi chơi
  tiếp" gửi `resume`), thì lấy lại quyền.
- Chủ động rời giữa ván (hoặc hết hạn giữ ghế): ghế còn, bot đánh thay đến hết trận. Chủ phòng rời
  thì quyền chủ phòng chuyển cho người thật kế tiếp; chủ phòng chỉ mất kết nối thì ai cũng bấm được
  ván tiếp theo.
- Máy (`players[i].bot` là `"de"` hoặc `"thuong"`) nghĩ 0,6 đến 1,5 giây mỗi nước, không đánh lén
  ĐM4, bắt lỗi quên hô với xác suất 25% (Dễ) hoặc 60% (Thường). Máy không có kết nối, server chạy
  máy ngay trong `GameTable`.

## Client gửi lên

`room.send(type, payload)`, `type` là một trong `CLIENT_INTENT_TYPES` (`shared-types/protocol.ts`).
Server không tin ghế client tự khai: ghế lấy từ phiên kết nối.

| type                         | payload                       | Ai, khi nào                              |
| ---------------------------- | ----------------------------- | ---------------------------------------- |
| `ready`                      | `{ ready: boolean }`          | Ở sảnh                                   |
| `setRules`                   | `{ rules: Partial<RuleSet> }` | Chủ phòng, ở sảnh                        |
| `start`                      | `{}`                          | Chủ phòng: bắt đầu trận hoặc ván kế      |
| `play`                       | `{ cardId, chosenColor? }`    | Đến lượt                                 |
| `draw`, `pass`               | `{}`                          | Đến lượt                                 |
| `callLastCard`               | `{}`                          | Bất kỳ lúc nào (không tác dụng thì bỏ)   |
| `catchLastCard`              | `{ targetSeat }`              | Trong cửa sổ bắt lỗi                     |
| `challenge`, `acceptPenalty` | `{}`                          | Người bị ĐM4 hoặc phạt dồn               |
| `swapWith`                   | `{ targetSeat }`              | Sau khi đánh lá 7 (luật 7-0)             |
| `jumpIn`                     | `{ cardId, chosenColor? }`    | Ngoài lượt (luật đánh chặn)              |
| `setBots`                    | `{ count, level? }`           | Chủ phòng, ở sảnh; `level` de/thuong/kho |
| `resume`                     | `{}`                          | Lấy lại quyền khi máy đang đánh thay     |
| `sync`                       | `{}`                          | Xin lại toàn bộ trạng thái               |

## Server gửi xuống

| type     | payload                                                                                                                                                                                         |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lobby`  | `LobbyInfo`: mã phòng, `phase` (lobby/playing/roundOver/matchOver), chủ phòng, người chơi (có `bot`, `autoplay`), luật, điểm, số ván, người thắng trận, `yourSeat`                              |
| `view`   | `SeatSnapshot`: `view` (`PlayerView` của core, chỉ bài mình), `legal` (hành động hợp lệ), `turnDeadline`, `serverNow`, `version`                                                                |
| `events` | `GameEvent[]` công khai vừa xảy ra (đánh, rút bao nhiêu lá, nghi ngờ, bắt lỗi...)                                                                                                               |
| `error`  | `{ code, message }`, mã lỗi core (đặc tả mục 12) hoặc của bàn: `NOT_HOST`, `NOT_SEATED`, `GAME_STARTED`, `NOT_ENOUGH_PLAYERS`, `INVALID_RULES`, `INVALID_BOTS`, `NOT_STARTED`, `UNKNOWN_INTENT` |

Mỗi hành động thành công sinh đúng một `view` mới cho mọi người, `version` tăng 1. Client nên bỏ qua
`view` có `version` nhỏ hơn bản đang có.

Đồng hồ ở server: hết `turnSeconds` thì server gửi `timeout` vào core; sau khi có người còn 1 lá,
3 giây sau server gửi `closeLastCardWindow`.

Trận xong (`matchOver`), chủ phòng gửi `start` để chơi trận mới với cùng phòng, điểm về 0.

Kiểu `LobbyInfo`, `SeatSnapshot` ở `packages/server/src/protocol.ts`; client import qua
`@gamebai/server/protocol`. Thời gian còn lại của lượt = `turnDeadline - serverNow`, tính lệch đồng hồ
lúc nhận tin.

Mã nguồn: `packages/server/src/table.ts` (logic bàn, kiểm thử không cần mạng) và
`packages/server/src/BanChoiRoom.ts` (lớp Colyseus mỏng).
