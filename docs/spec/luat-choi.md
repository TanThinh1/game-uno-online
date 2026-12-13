# Đặc tả luật chơi Bài Cầu Vồng

Phiên bản 1.0, ngày 13/12/2026. Đây là nguồn sự thật cho gói `core` (luồng 2). Khi code và tài liệu
khác nhau, sửa một trong hai cho khớp rồi mới merge.

Tên lá, màu và lời hô lấy từ `packages/shared-types/src/brand.ts`. Trong tài liệu này viết tắt màu
là **T** (Tím), **C** (Cam), **N** (Ngọc), **H** (Hồng). Ví dụ: `T5` là Tím 5, `C-Chặn` là Chặn màu
Cam, `ĐM` là Đổi màu, `ĐM4` là Đổi màu rút 4.

## 1. Bộ bài

108 lá, đã có trong `createDeck()` và kiểm thử.

| Loại                      | Mỗi màu     | Tổng |
| ------------------------- | ----------- | ---- |
| Số 0                      | 1           | 4    |
| Số 1 đến 9                | 2 lá mỗi số | 72   |
| Chặn                      | 2           | 8    |
| Đảo chiều                 | 2           | 8    |
| Rút 2                     | 2           | 8    |
| Đổi màu (không màu)       |             | 4    |
| Đổi màu rút 4 (không màu) |             | 4    |

## 2. Người chơi, chia bài, lá đầu

1. Một ván có 2 đến 6 người (người thật hoặc bot), ngồi theo ghế 0 đến 5.
2. Ván đầu của trận, ghế 0 là người chia. Các ván sau, người chia chuyển sang ghế kế tiếp theo chiều
   kim đồng hồ.
3. Xáo bộ bài bằng RNG có seed, chia lần lượt mỗi người 7 lá, bắt đầu từ người bên trái người chia.
4. Lật lá trên cùng của bộ rút làm lá đầu chồng bài đã đánh. Chiều chơi ban đầu là thuận chiều kim
   đồng hồ (ghế tăng dần). Người đi đầu là người bên trái người chia.
5. Lá đầu được xử lý như sau:

| Lá đầu        | Xử lý                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------- |
| Số            | Không có hiệu ứng. Màu hiện tại là màu lá đó.                                                   |
| Chặn          | Người đi đầu mất lượt, người kế tiếp đi.                                                        |
| Đảo chiều     | Đổi chiều thành ngược chiều kim đồng hồ; người chia đi đầu. Với 2 người: người đi đầu mất lượt. |
| Rút 2         | Người đi đầu rút 2 lá và mất lượt.                                                              |
| Đổi màu       | Người đi đầu chọn màu rồi đánh như bình thường.                                                 |
| Đổi màu rút 4 | Trả lá về bộ rút, xáo lại, lật lá khác. Lặp đến khi lá đầu không phải ĐM4.                      |

## 3. Lượt chơi

Ở lượt của mình, người chơi làm đúng một trong hai việc:

- **Đánh** một lá hợp lệ từ tay.
- **Rút** 1 lá từ bộ rút. Được rút kể cả khi đang có lá hợp lệ.

Sau khi rút:

- Nếu `playAfterDraw` bật (mặc định) và lá vừa rút hợp lệ, người chơi được đánh ngay **chính lá đó**
  hoặc **bỏ lượt**. Không được đánh lá khác.
- Nếu lá vừa rút không hợp lệ hoặc `playAfterDraw` tắt, lượt kết thúc ngay.

Không được bỏ lượt khi chưa rút.

## 4. Lá hợp lệ

Gọi lá trên cùng chồng bài là **lá đỉnh**, màu đang áp dụng là **màu hiện tại** (màu của lá đỉnh,
hoặc màu đã chọn nếu lá đỉnh là Đổi màu).

| Lá đánh ra    | Hợp lệ khi                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lá số         | Cùng màu hiện tại, hoặc cùng số với lá đỉnh                                                                                                                                        |
| Lá chức năng  | Cùng màu hiện tại, hoặc cùng loại với lá đỉnh (Chặn trên Chặn, ...)                                                                                                                |
| Đổi màu       | Luôn hợp lệ                                                                                                                                                                        |
| Đổi màu rút 4 | Trên tay không có lá nào **cùng màu hiện tại**. Lá cùng số khác màu và lá Đổi màu không tính. Người chơi vẫn được đánh "lén" khi có lá cùng màu, nhưng có thể bị nghi ngờ (mục 6). |

`getLegalActions` trả về ĐM4 trong mọi trường hợp để cho phép đánh lén, kèm cờ `bluff: true` khi
người chơi có lá cùng màu hiện tại. Bot mức Dễ và Thường không đánh lén.

## 5. Hiệu ứng lá chức năng

| Lá            | Hiệu ứng                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Chặn          | Người kế tiếp mất lượt.                                                                            |
| Đảo chiều     | Đổi chiều chơi. Với 2 người, giống Chặn: người vừa đánh đi tiếp.                                   |
| Rút 2         | Người kế tiếp rút 2 lá và mất lượt.                                                                |
| Đổi màu       | Người đánh chọn 1 trong 4 màu.                                                                     |
| Đổi màu rút 4 | Người đánh chọn màu. Người kế tiếp chọn **chấp nhận** (rút 4, mất lượt) hoặc **nghi ngờ** (mục 6). |

Chọn màu là một phần của hành động đánh (`play` kèm `chosenColor`). Thiếu màu thì hành động bị từ
chối với lỗi `COLOR_REQUIRED`.

## 6. Nghi ngờ lá Đổi màu rút 4

Server kiểm tra tay người đánh **tại thời điểm đánh** (trước khi lá rời tay).

| Kết quả                                       | Người đánh ĐM4 | Người nghi ngờ                                   |
| --------------------------------------------- | -------------- | ------------------------------------------------ |
| Người đánh có lá cùng màu hiện tại (đánh lén) | Rút 4 lá       | Không rút, được đi lượt của mình như bình thường |
| Người đánh không có lá cùng màu (hợp lệ)      | Không bị gì    | Rút 6 lá, mất lượt                               |

Màu đã chọn giữ nguyên trong cả hai trường hợp. Chỉ người kế tiếp được nghi ngờ. Online không lộ
bài người đánh cho ai; trận ghi lại kết quả trong nhật ký.

## 7. Hô "Một lá!"

1. Khi đánh xong mà trên tay còn đúng 1 lá, người chơi phải hô. Nút hô bấm được từ lúc đến lượt và
   trên tay có 2 lá cho đến khi **cửa sổ bắt lỗi** đóng.
2. **Cửa sổ bắt lỗi** mở khi lá thứ hai từ cuối được đánh xuống, đóng khi người chơi kế tiếp thực hiện
   hành động đầu tiên (đánh, rút, chấp nhận, nghi ngờ), hoặc sau 3 giây nếu người kế tiếp chưa làm gì.
3. Trong cửa sổ đó, bất kỳ người chơi nào khác bấm "Bắt lỗi" khi người kia chưa hô thì người kia rút
   2 lá. Ai bắt trước thì tính, chỉ phạt một lần.
4. Hô khi không thuộc trường hợp trên thì không có tác dụng, không bị phạt.
5. Có 1 lá do lý do khác (đổi bài bằng lá 7, xoay bài bằng lá 0) thì không phải hô.

## 8. Hết bộ rút

1. Khi cần rút mà bộ rút hết, lấy toàn bộ chồng bài đã đánh trừ lá đỉnh, xáo bằng RNG của ván, làm bộ
   rút mới. Lá Đổi màu quay lại bộ rút mất màu đã chọn.
2. Nếu sau khi xáo vẫn không đủ lá (mọi lá đang ở trên tay), người chơi rút được bao nhiêu thì rút bấy
   nhiêu. Rút thường mà không còn lá nào thì lượt kết thúc như đã rút.

## 9. Kết thúc ván, tính điểm, thắng trận

1. Ván kết thúc khi một người hết bài **sau khi** hiệu ứng của lá cuối đã được giải quyết, gồm cả
   nghi ngờ ĐM4. Ví dụ lá cuối là Rút 2 thì người kế tiếp vẫn rút 2 lá trước khi tính điểm.
2. Người thắng ván được cộng tổng điểm các lá còn trên tay mọi người khác:

| Lá                     | Điểm            |
| ---------------------- | --------------- |
| Số                     | Bằng số trên lá |
| Chặn, Đảo chiều, Rút 2 | 20              |
| Đổi màu, Đổi màu rút 4 | 50              |

3. Người đầu tiên đạt `targetScore` (mặc định 500) thắng trận. Chủ phòng có thể chọn chế độ "1 ván".

## 10. Luật mở rộng (RuleSet)

Mặc định tất cả tắt. Chủ phòng bật trong sảnh chờ trước khi bắt đầu, không đổi được giữa ván.

| Cờ                    | Luật                                                                                                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackTakeCards`      | **Cộng dồn**. Người bị Rút 2 được đánh tiếp một Rút 2 (bất kỳ màu) hoặc một ĐM4 để chuyển phạt cộng dồn sang người kế tiếp. Người bị ĐM4 chỉ được đánh tiếp ĐM4. Ai không đánh tiếp được thì rút toàn bộ số lá dồn và mất lượt. Khi đang có phạt dồn, ĐM4 không bị giới hạn màu và không được nghi ngờ. |
| `sevenSwapZeroRotate` | **7 đổi bài, 0 xoay bài**. Đánh lá 7 thì chọn một người để đổi toàn bộ bài trên tay. Đánh lá 0 thì mọi người chuyển toàn bộ bài cho người kế tiếp theo chiều chơi hiện tại. Nếu lá 7 hoặc 0 là lá cuối thì ván kết thúc, không đổi hay xoay.                                                            |
| `jumpIn`              | **Đánh chặn**. Ngoài lượt, ai có lá giống hệt lá đỉnh (cùng màu và cùng số hoặc cùng loại, không áp dụng Đổi màu) được đánh ngay; lượt chuyển sang người đó, lượt tiếp theo tính từ người đó. Hai người cùng đánh chặn thì server nhận ai đến trước.                                                    |
| `playAfterDraw`       | Được đánh ngay lá vừa rút nếu hợp lệ (mục 3). Mặc định **bật**.                                                                                                                                                                                                                                         |
| `turnSeconds`         | Giây cho mỗi lượt, mặc định 15, cho phép 10 đến 60.                                                                                                                                                                                                                                                     |
| `targetScore`         | Điểm thắng trận, mặc định 500; 0 nghĩa là chơi 1 ván.                                                                                                                                                                                                                                                   |

## 11. Hết giờ và mất kết nối

| Tình huống hết giờ                            | Server tự làm                                                   |
| --------------------------------------------- | --------------------------------------------------------------- |
| Hết giờ lượt chưa làm gì                      | Rút 1 lá rồi bỏ lượt (không tự đánh lá vừa rút)                 |
| Hết giờ sau khi đã rút                        | Bỏ lượt                                                         |
| Hết giờ chọn màu                              | Không áp dụng: màu chọn cùng lúc đánh (mục 5)                   |
| Hết giờ quyết định chấp nhận hay nghi ngờ ĐM4 | Chấp nhận (rút 4, mất lượt)                                     |
| Hết giờ chọn người đổi bài (lá 7)             | Đổi với người ít bài nhất, hoà thì ghế gần nhất theo chiều chơi |

Hết giờ 3 lượt liên tiếp, hoặc mất kết nối quá 60 giây, thì bot mức Thường đánh thay đến khi người đó
quay lại (chi tiết ở luồng 7).

## 12. Hành động và lỗi

Hành động gửi vào `applyAction(state, action)`:
`play(cardId, chosenColor?)`, `draw`, `pass`, `callLastCard`, `catchLastCard(targetSeat)`,
`challenge`, `acceptPenalty`, `swapWith(targetSeat)`, `jumpIn(cardId)`.
Server gửi thêm hai hành động hệ thống theo đồng hồ: `timeout` (hết giờ lượt) và
`closeLastCardWindow` (hết 3 giây bắt lỗi).

Hành động sai trả về lỗi, trạng thái không đổi:

| Mã lỗi               | Khi nào                                                                               |
| -------------------- | ------------------------------------------------------------------------------------- |
| `NOT_YOUR_TURN`      | Hành động lượt khi chưa đến lượt                                                      |
| `CARD_NOT_IN_HAND`   | Đánh lá không có trên tay                                                             |
| `ILLEGAL_CARD`       | Lá không hợp lệ theo mục 4                                                            |
| `COLOR_REQUIRED`     | Đánh Đổi màu không kèm màu                                                            |
| `MUST_DRAW_FIRST`    | Bỏ lượt khi chưa rút                                                                  |
| `ONLY_DRAWN_CARD`    | Sau khi rút lại đánh lá khác lá vừa rút                                               |
| `NO_PENDING_PENALTY` | Nghi ngờ hoặc chấp nhận khi không có ĐM4 chờ                                          |
| `CANNOT_CATCH`       | Bắt lỗi ngoài cửa sổ hoặc người kia đã hô                                             |
| `RULE_DISABLED`      | Dùng hành động của luật mở rộng đang tắt                                              |
| `ROUND_OVER`         | Hành động khi ván đã kết thúc                                                         |
| `ALREADY_DRAWN`      | Rút lần thứ hai trong cùng lượt                                                       |
| `PENDING_DECISION`   | Rút, bỏ lượt hoặc đánh chặn khi đang có phạt chờ hoặc đang phải chọn người đổi bài    |
| `INVALID_TARGET`     | `swapWith` khi không có lượt đổi bài đang chờ, hoặc chọn chính mình/ghế không tồn tại |

Ba mã cuối được thêm ở luồng 2 khi cài đặt `core`.

### 12.1. Quyết định cài đặt (luồng 2)

- Đang có phạt chờ mà người chơi bấm **Rút** thì coi như **chấp nhận phạt**.
- Đang có phạt chờ mà đánh lá không dồn được thì lỗi `ILLEGAL_CARD`.
- Hô "Một lá!" không có tác dụng khi đang có phạt chờ hoặc đang chọn người đổi bài.
- Sau khi đánh lá 7 (luật 7-0), cửa sổ bắt lỗi chưa mở vì tay sắp đổi; có 1 lá sau khi đổi thì không phải hô.
- Luật cộng dồn có thể làm hai người cùng hết bài trước khi phạt được giải quyết: người đánh lá đỉnh
  thắng. Nếu phạt dội về người đã hết bài, người đó rút và ván tiếp tục.
- Cửa sổ bắt lỗi đóng ở hành động lượt đầu tiên của bất kỳ ai sau đó (kể cả đánh chặn), hoặc khi server
  gửi `closeLastCardWindow` sau 3 giây.
- TH32 (lá cuối là ĐM4 đánh lén) không xảy ra tự nhiên: đánh lén nghĩa là còn lá cùng màu trên tay, nên
  ĐM4 không thể là lá cuối. Kiểm thử dựng trạng thái trực tiếp để chắc `core` vẫn xử lý đúng.

## 13. Bất biến (kiểm thử thuộc tính)

- Tổng số lá ở bộ rút, chồng bài và mọi tay luôn bằng 108, không lá nào trùng id.
- Lá đỉnh không bao giờ là ĐM4 lúc mở ván.
- Đúng một người có lượt khi ván đang chạy.
- Cùng seed và cùng chuỗi hành động thì ra cùng trạng thái (xem lại trận được).
- Góc nhìn của mỗi người không chứa lá trên tay người khác, chỉ có số lượng.

## 14. Tình huống biên và kết quả mong đợi

Ký hiệu: ghế A, B, C, D theo chiều kim đồng hồ; "→" là chiều chơi; trạng thái chưa nói là mặc định.
Mỗi dòng là một ca kiểm thử trong `packages/core` (luồng 2), đặt tên theo mã TH.

| Mã   | Tình huống                                                       | Kết quả mong đợi                                                      |
| ---- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| TH01 | Lá đầu `T-Chặn`, 4 người, người chia D                           | A mất lượt, B đi đầu                                                  |
| TH02 | Lá đầu `C-Đảo chiều`, 4 người, người chia D                      | Chiều thành ngược, D đi đầu, sau D là C                               |
| TH03 | Lá đầu `C-Đảo chiều`, 2 người, người chia B                      | A mất lượt, B đi đầu                                                  |
| TH04 | Lá đầu `N-Rút 2`                                                 | A rút 2 lá, mất lượt; B đi đầu                                        |
| TH05 | Lá đầu `ĐM`                                                      | A đánh lá bất kỳ kèm chọn màu, hoặc rút; lá đánh không cần khớp màu   |
| TH06 | Lá đầu là `ĐM4`                                                  | Trả về bộ rút, xáo, lật lại; tổng vẫn 108; lá đầu mới không phải ĐM4  |
| TH07 | Lá đỉnh `T5`, A đánh `C5`                                        | Hợp lệ, màu hiện tại thành Cam                                        |
| TH08 | Lá đỉnh `T5`, A đánh `C6`                                        | Lỗi `ILLEGAL_CARD`, trạng thái không đổi                              |
| TH09 | Lá đỉnh `T-Chặn`, A đánh `H-Chặn`                                | Hợp lệ (cùng loại), B mất lượt, C đi                                  |
| TH10 | Lá đỉnh `ĐM` đã chọn Ngọc, A đánh `N2`                           | Hợp lệ                                                                |
| TH11 | Lá đỉnh `ĐM` đã chọn Ngọc, A đánh `T2`                           | `ILLEGAL_CARD` (lá đỉnh ĐM không có số)                               |
| TH12 | A đánh `ĐM` không kèm màu                                        | Lỗi `COLOR_REQUIRED`                                                  |
| TH13 | Màu hiện tại Tím, tay A có `C7`, `ĐM4`; lá đỉnh `T7`             | ĐM4 hợp lệ, không phải đánh lén (`C7` khác màu dù cùng số)            |
| TH14 | Màu Tím, tay A có `T3`, A đánh `ĐM4` chọn Cam, B nghi ngờ        | A rút 4; B không rút, đến lượt B, màu Cam                             |
| TH15 | Màu Tím, tay A không có lá Tím, A đánh `ĐM4`, B nghi ngờ         | B rút 6, mất lượt; C đi, màu đã chọn giữ nguyên                       |
| TH16 | A đánh `ĐM4`, B chấp nhận                                        | B rút 4, mất lượt; C đi                                               |
| TH17 | A đánh `ĐM4`, C (không phải người kế tiếp) gửi nghi ngờ          | Lỗi `NOT_YOUR_TURN`                                                   |
| TH18 | A có lá hợp lệ nhưng chọn rút; lá rút `T9` hợp lệ                | A được đánh `T9` hoặc bỏ lượt                                         |
| TH19 | A rút được lá hợp lệ, lại đánh một lá hợp lệ khác trên tay       | Lỗi `ONLY_DRAWN_CARD`                                                 |
| TH20 | A rút được lá không hợp lệ                                       | Lượt chuyển ngay sang B                                               |
| TH21 | `playAfterDraw` tắt, A rút được lá hợp lệ                        | Lượt chuyển ngay sang B                                               |
| TH22 | A bỏ lượt khi chưa rút                                           | Lỗi `MUST_DRAW_FIRST`                                                 |
| TH23 | 2 người, A đánh `Đảo chiều`                                      | A đi tiếp                                                             |
| TH24 | 2 người, A đánh `Chặn`                                           | A đi tiếp                                                             |
| TH25 | 3 người, chiều ngược, A đánh `Rút 2`                             | Người bên phải A (C) rút 2, mất lượt; B đi                            |
| TH26 | A đánh còn 1 lá và hô trước khi B hành động                      | Không phạt; B bắt lỗi trả `CANNOT_CATCH`                              |
| TH27 | A đánh còn 1 lá, không hô, C bắt lỗi trước khi B hành động       | A rút 2 lá                                                            |
| TH28 | A đánh còn 1 lá, không hô, B đã rút xong rồi C mới bắt           | `CANNOT_CATCH`, A không bị phạt                                       |
| TH29 | A không hô, B và C cùng bắt lỗi                                  | Chỉ phạt một lần (2 lá), ai đến trước được ghi nhận                   |
| TH30 | A có 5 lá bấm hô                                                 | Không có tác dụng, không phạt                                         |
| TH31 | Lá cuối của A là `Rút 2`                                         | B rút 2 rồi ván kết thúc; 2 lá đó tính vào điểm của A                 |
| TH32 | Lá cuối của A là `ĐM4` đánh lén, B nghi ngờ đúng                 | A rút 4, ván tiếp tục, lượt của B                                     |
| TH33 | Lá cuối của A là `ĐM4` hợp lệ, B nghi ngờ                        | B rút 6; ván kết thúc, A thắng, 6 lá đó tính điểm                     |
| TH34 | Bộ rút hết khi B phải rút 2                                      | Xáo chồng bài trừ lá đỉnh thành bộ rút, B rút đủ 2; tổng 108          |
| TH35 | Bộ rút hết, chồng bài chỉ còn lá đỉnh, A phải rút 4              | A rút 0 lá, lượt chuyển như đã rút; không lỗi, không treo             |
| TH36 | Lá `ĐM` quay về bộ rút khi xáo lại                               | Lá không còn màu đã chọn                                              |
| TH37 | Tay còn lại khi A thắng: B `T5`,`ĐM`; C `C-Chặn`                 | A được 5 + 50 + 20 = 75 điểm                                          |
| TH38 | A đạt 510 điểm sau ván, `targetScore` 500                        | Trận kết thúc, A thắng trận                                           |
| TH39 | Hết giờ lượt, A chưa làm gì                                      | A rút 1 lá rồi bỏ lượt, không tự đánh                                 |
| TH40 | Hết giờ khi B đang phải quyết định ĐM4                           | B chấp nhận: rút 4, mất lượt                                          |
| TH41 | `stackTakeCards` bật, A đánh `Rút 2`, B đánh `Rút 2`, C không có | C rút 4, mất lượt; D đi                                               |
| TH42 | `stackTakeCards` bật, A đánh `ĐM4`, B đánh `Rút 2`               | `ILLEGAL_CARD` (trên ĐM4 chỉ dồn ĐM4)                                 |
| TH43 | `stackTakeCards` tắt, B đánh `Rút 2` khi đang bị Rút 2           | Không có hành động đó: B đã tự động rút 2 và mất lượt ngay khi A đánh |
| TH44 | `sevenSwapZeroRotate` bật, A (3 lá) đánh `T7` đổi với C (6 lá)   | A có 6 lá cũ của C, C có 2 lá của A; C không phải hô                  |
| TH45 | `sevenSwapZeroRotate` bật, A đánh `N0`, chiều thuận              | Bài A sang B, B sang C, C sang D, D sang A                            |
| TH46 | `sevenSwapZeroRotate` bật, lá cuối của A là `T7`                 | Ván kết thúc ngay, không đổi bài                                      |
| TH47 | `sevenSwapZeroRotate` tắt, A gửi `swapWith`                      | Lỗi `RULE_DISABLED`                                                   |
| TH48 | `jumpIn` bật, lá đỉnh `H4`, đến lượt B, D có `H4` và đánh chặn   | Hợp lệ; lượt tiếp theo là người sau D theo chiều chơi; B mất lượt     |
| TH49 | `jumpIn` bật, D đánh chặn bằng `ĐM`                              | `ILLEGAL_CARD` (Đổi màu không đánh chặn)                              |
| TH50 | Hành động bất kỳ sau khi ván kết thúc                            | Lỗi `ROUND_OVER`                                                      |
| TH51 | Hai lần chạy cùng seed và cùng chuỗi hành động                   | Trạng thái cuối giống hệt nhau                                        |
| TH52 | Góc nhìn của B khi A còn 3 lá                                    | Chỉ thấy `handCount: 3` của A, không thấy lá                          |

## 15. Việc để ngỏ (quyết định sau, không chặn luồng 2)

- Có thưởng điểm cho người hô "Một lá!" sớm không: hiện không.
- Bot có được bắt lỗi người chưa hô không: đề xuất có, với xác suất theo mức khó.
- Chế độ "1 ván" có hiện bảng điểm không: đề xuất có.
