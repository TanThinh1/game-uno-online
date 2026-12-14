/**
 * Mọi tên hiển thị của thương hiệu nằm ở đây, để đổi tên game chỉ cần sửa một chỗ.
 * Tên đang là tên làm việc, chờ chốt sau khi tra trùng nhãn hiệu (xem docs/brand/README.md).
 */
export const BRAND = {
  gameName: "Bài Cầu Vồng",
  gameNameEn: "Rainbow Shed",
  lastCardCall: { vi: "Một lá!", en: "Last one!" },
} as const;

export const COLORS = ["tim", "cam", "ngoc", "hong"] as const;
export type CardColor = (typeof COLORS)[number];

/** Màu, mã hex và hình ký hiệu cho người mù màu. */
export const COLOR_META: Record<
  CardColor,
  { vi: string; en: string; hex: string; symbol: string }
> = {
  tim: { vi: "Tím", en: "Violet", hex: "#6C4CE0", symbol: "circle" },
  cam: { vi: "Cam", en: "Amber", hex: "#F29A2E", symbol: "triangle" },
  ngoc: { vi: "Ngọc", en: "Jade", hex: "#14A38B", symbol: "square" },
  hong: { vi: "Hồng", en: "Rose", hex: "#E0457B", symbol: "diamond" },
};

export const ACTION_KINDS = ["chan", "daochieu", "rut2"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export const WILD_KINDS = ["doimau", "doimau4"] as const;
export type WildKind = (typeof WILD_KINDS)[number];

/** Lá có màu chỉ có ở chế độ Hỗn loạn. */
export const CHAOS_ACTION_KINDS = ["guong", "muabai", "xamau", "xucxac", "tangqua"] as const;
export type ChaosActionKind = (typeof CHAOS_ACTION_KINDS)[number];

/** Lá không màu chỉ có ở chế độ Hỗn loạn. */
export const CHAOS_WILD_KINDS = ["bom", "traotay", "khoamau"] as const;
export type ChaosWildKind = (typeof CHAOS_WILD_KINDS)[number];

export type AnyActionKind = ActionKind | ChaosActionKind;
export type AnyWildKind = WildKind | ChaosWildKind;

export const CARD_KIND_NAMES: Record<AnyActionKind | AnyWildKind, { vi: string; en: string }> = {
  chan: { vi: "Chặn", en: "Block" },
  daochieu: { vi: "Đảo chiều", en: "Turnaround" },
  rut2: { vi: "Rút 2", en: "Take Two" },
  doimau: { vi: "Đổi màu", en: "Recolor" },
  doimau4: { vi: "Đổi màu rút 4", en: "Recolor Take Four" },
  guong: { vi: "Phản Quang", en: "Reflect" },
  muabai: { vi: "Mưa Rào", en: "Downpour" },
  xamau: { vi: "Phai Màu", en: "Fade" },
  xucxac: { vi: "Xúc Xắc Bảy Sắc", en: "Prism Dice" },
  tangqua: { vi: "Gió Đưa", en: "Breeze Gift" },
  bom: { vi: "Mây Giông", en: "Storm Cloud" },
  traotay: { vi: "Lốc Xoáy", en: "Whirlwind" },
  khoamau: { vi: "Nhật Thực", en: "Eclipse" },
};

/** Mô tả một dòng của lá Hỗn loạn (chạm giữ để xem). */
export const CHAOS_CARD_HELP: Record<ChaosActionKind | ChaosWildKind, { vi: string; en: string }> =
  {
    guong: {
      vi: "Đang bị bắt rút thì đánh ra (màu nào cũng được) để đẩy toàn bộ số lá sang người bạn chọn.",
      en: "When you must take cards, play it (any color) to send them all to a player you pick.",
    },
    muabai: {
      vi: "Mọi người khác rút 1. Người kế được nối Mưa Rào để mưa to thêm; ai gãy chuỗi thì cả bàn trừ người nối cuối rút hết.",
      en: "Everyone else takes 1. The next player may chain it; when the chain breaks, everyone but the last player takes the total.",
    },
    xamau: {
      vi: "Bỏ hết lá cùng màu trên tay, hiệu ứng của chúng chạy hết theo thứ tự ngẫu nhiên. Luôn giữ lại ít nhất 1 lá.",
      en: "Drop every card of this color; their effects all fire in random order. You always keep at least 1 card.",
    },
    xucxac: {
      vi: "Tung xúc xắc: bỏ 2 lá, người kế rút 2, tráo tay ngẫu nhiên, mình rút 2, cả bàn rút 1, hoặc đánh thêm lượt.",
      en: "Roll: drop 2, next takes 2, swap hands at random, you take 2, everyone else takes 1, or play again.",
    },
    tangqua: {
      vi: "Đưa 2 lá trên tay cho người bạn chọn. Luôn giữ lại ít nhất 1 lá.",
      en: "Give 2 cards from your hand to a player you pick. You always keep at least 1 card.",
    },
    bom: {
      vi: "Mây giông rơi vào một người ngẫu nhiên, trôi qua từng lượt và nổ bất chợt: người đang giữ rút 5.",
      en: "A storm cloud lands on a random player, drifts each turn and strikes at random: its holder takes 5.",
    },
    traotay: {
      vi: "Đổi toàn bộ bài trên tay với một người ngẫu nhiên.",
      en: "Swap your whole hand with a random player.",
    },
    khoamau: {
      vi: "Chọn một màu bị che: không ai được đánh màu đó cho đến khi lượt quay lại bạn.",
      en: "Pick a color to eclipse: nobody may play it until your turn comes back.",
    },
  };

/** Biến cố của thanh Bão (chế độ Hỗn loạn). */
export const CHAOS_EVENT_KINDS = [
  "giomua",
  "nangam",
  "caycao",
  "doigio",
  "saobang",
  "aoanh",
  "bao12",
  "troiquang",
  "cauvongdoi",
  "giogiat",
  "hanhan",
  "nangmua",
  "tramram",
  "muabongmay",
  "tiengsam",
] as const;
export type ChaosEventKind = (typeof CHAOS_EVENT_KINDS)[number];

/** Biến cố kéo dài 1 vòng (còn lại là tức thời). */
export const LASTING_CHAOS_EVENTS: readonly ChaosEventKind[] = [
  "bao12",
  "troiquang",
  "cauvongdoi",
  "giogiat",
  "hanhan",
  "nangmua",
  "tramram",
  "muabongmay",
  "tiengsam",
];

export const CHAOS_EVENT_NAMES: Record<
  ChaosEventKind,
  { vi: string; en: string; helpVi: string; helpEn: string }
> = {
  giomua: {
    vi: "Gió Mùa",
    en: "Monsoon",
    helpVi: "Cả bàn chuyền toàn bộ bài cho người kế theo chiều chơi.",
    helpEn: "Everyone passes their whole hand to the next player.",
  },
  nangam: {
    vi: "Nắng Ấm",
    en: "Warm Sun",
    helpVi: "Người nhiều bài nhất được bỏ 5 lá tuỳ chọn.",
    helpEn: "Whoever holds the most cards drops 5 of their choice.",
  },
  caycao: {
    vi: "Cây Cao Gió Lớn",
    en: "Tall Trees",
    helpVi: "Người ít bài nhất rút 2.",
    helpEn: "Whoever holds the fewest cards takes 2.",
  },
  doigio: {
    vi: "Đổi Gió",
    en: "Wind Shift",
    helpVi: "Đổi chiều chơi và màu hiện tại quay ngẫu nhiên.",
    helpEn: "Direction flips and the color changes at random.",
  },
  saobang: {
    vi: "Sao Băng",
    en: "Shooting Star",
    helpVi: "Mỗi người lật 1 lá: số cao nhất bỏ 2 lá, thấp nhất giữ lá vừa lật.",
    helpEn: "Everyone flips a card: highest drops 2, lowest keeps the card.",
  },
  aoanh: {
    vi: "Ảo Ảnh",
    en: "Mirage",
    helpVi: "Hai người ngẫu nhiên đổi toàn bộ bài cho nhau.",
    helpEn: "Two random players swap hands.",
  },
  bao12: {
    vi: "Bão Cấp 12",
    en: "Superstorm",
    helpVi: "1 vòng: Rút 2 thành rút 4, Đổi màu rút 4 thành rút 8.",
    helpEn: "One lap: Take Two becomes 4, Recolor Take Four becomes 8.",
  },
  troiquang: {
    vi: "Trời Quang",
    en: "Clear Sky",
    helpVi: "1 vòng: chỉ được đánh lá số và Đổi màu thường.",
    helpEn: "One lap: only number cards and plain Recolor.",
  },
  cauvongdoi: {
    vi: "Cầu Vồng Đôi",
    en: "Double Rainbow",
    helpVi: "1 vòng: được đánh cùng lúc nhiều lá cùng số.",
    helpEn: "One lap: play several cards of the same number at once.",
  },
  giogiat: {
    vi: "Gió Giật",
    en: "Gust",
    helpVi: "1 vòng: mỗi lượt chỉ còn 7 giây.",
    helpEn: "One lap: 7 seconds per turn.",
  },
  hanhan: {
    vi: "Hạn Hán",
    en: "Drought",
    helpVi: "1 vòng: có lá đánh được thì bắt buộc phải đánh.",
    helpEn: "One lap: if you can play, you must.",
  },
  nangmua: {
    vi: "Nắng Mưa",
    en: "Sun and Rain",
    helpVi: "1 vòng: đánh màu nắng được bỏ thêm 1 lá, đánh màu mưa phải rút 1.",
    helpEn: "One lap: the sunny color lets you drop 1 more, the rainy color makes you take 1.",
  },
  tramram: {
    vi: "Trăng Rằm",
    en: "Full Moon",
    helpVi: "1 vòng: mọi người lộ bài trên tay.",
    helpEn: "One lap: every hand is shown face up.",
  },
  muabongmay: {
    vi: "Mưa Bóng Mây",
    en: "Sunshower",
    helpVi: "1 vòng: có lá giống hệt lá đỉnh thì đánh chặn ngay ngoài lượt.",
    helpEn: "One lap: jump in with an identical card out of turn.",
  },
  tiengsam: {
    vi: "Tiếng Sấm",
    en: "Thunderclap",
    helpVi: "1 vòng: bắt được người quên hô thì bạn bỏ 2 lá.",
    helpEn: "One lap: catch a missed call and you drop 2 cards.",
  },
};
