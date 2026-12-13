# Giao thức client ↔ server (luồng 2)

Server Colyseus 0.18, phòng tên `ban_choi`. Mã phòng 6 ký tự (bảng chữ `ROOM_CODE_ALPHABET`) **chính
là** `roomId`.

## Vào phòng

```ts
import { Client } from "@colyseus/sdk";
const client = new Client("ws://localhost:2567");
const room = await client.create("ban_choi", { name: "Lan" }); // room.roomId là mã phòng
const other = await client.joinById("ABC234", { name: "Minh" }); // vào bằng mã
```

Người vào đầu tiên là chủ phòng. Tối đa 6 người. Khi chủ phòng bắt đầu, phòng bị khoá, không ai vào
thêm (kết nối lại là việc của luồng 3).

## Client gửi lên

`room.send(type, payload)`, `type` là một trong `CLIENT_INTENT_TYPES` (`shared-types/protocol.ts`).
Server không tin ghế client tự khai: ghế lấy từ phiên kết nối.

| type                         | payload                       | Ai, khi nào                            |
| ---------------------------- | ----------------------------- | -------------------------------------- |
| `ready`                      | `{ ready: boolean }`          | Ở sảnh                                 |
| `setRules`                   | `{ rules: Partial<RuleSet> }` | Chủ phòng, ở sảnh                      |
| `start`                      | `{}`                          | Chủ phòng: bắt đầu trận hoặc ván kế    |
| `play`                       | `{ cardId, chosenColor? }`    | Đến lượt                               |
| `draw`, `pass`               | `{}`                          | Đến lượt                               |
| `callLastCard`               | `{}`                          | Bất kỳ lúc nào (không tác dụng thì bỏ) |
| `catchLastCard`              | `{ targetSeat }`              | Trong cửa sổ bắt lỗi                   |
| `challenge`, `acceptPenalty` | `{}`                          | Người bị ĐM4 hoặc phạt dồn             |
| `swapWith`                   | `{ targetSeat }`              | Sau khi đánh lá 7 (luật 7-0)           |
| `jumpIn`                     | `{ cardId, chosenColor? }`    | Ngoài lượt (luật đánh chặn)            |
| `setBots`                    | `{ count }`                   | Chưa làm, trả lỗi `NOT_IMPLEMENTED`    |

## Server gửi xuống

| type     | payload                                                                                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lobby`  | `LobbyInfo`: mã phòng, `phase` (lobby/playing/roundOver/matchOver), chủ phòng, người chơi, luật, điểm, số ván, người thắng trận                                                               |
| `view`   | `SeatSnapshot`: `view` (`PlayerView` của core, chỉ bài mình), `legal` (hành động hợp lệ), `turnDeadline`, `version`                                                                           |
| `events` | `GameEvent[]` công khai vừa xảy ra (đánh, rút bao nhiêu lá, nghi ngờ, bắt lỗi...)                                                                                                             |
| `error`  | `{ code, message }`, mã lỗi core (đặc tả mục 12) hoặc của bàn: `NOT_HOST`, `NOT_SEATED`, `GAME_STARTED`, `NOT_ENOUGH_PLAYERS`, `INVALID_RULES`, `MATCH_OVER`, `NOT_STARTED`, `UNKNOWN_INTENT` |

Mỗi hành động thành công sinh đúng một `view` mới cho mọi người, `version` tăng 1. Client nên bỏ qua
`view` có `version` nhỏ hơn bản đang có.

Đồng hồ ở server: hết `turnSeconds` thì server gửi `timeout` vào core; sau khi có người còn 1 lá,
3 giây sau server gửi `closeLastCardWindow`.

Mã nguồn: `packages/server/src/table.ts` (logic bàn, kiểm thử không cần mạng) và
`packages/server/src/BanChoiRoom.ts` (lớp Colyseus mỏng).
