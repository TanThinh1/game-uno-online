/** Tên và tính cách của các bot (hiện ở sảnh chờ). Tên ngắn, dễ đọc trên điện thoại. */
export interface BotPersona {
  name: string;
  trait: { vi: string; en: string };
}

export const BOT_PERSONAS: readonly BotPersona[] = [
  {
    name: "Mây",
    trait: { vi: "Thong thả, hay giữ lá đổi màu", en: "Easygoing, hoards wild cards" },
  },
  { name: "Gió", trait: { vi: "Đánh nhanh, thích đảo chiều", en: "Quick, loves a reverse" } },
  { name: "Sóng", trait: { vi: "Kiên nhẫn, chờ thời cơ phạt", en: "Patient, waits to punish" } },
  {
    name: "Nắng",
    trait: { vi: "Vui vẻ, hô “Một lá!” rất to", en: "Cheerful, shouts “Last card!”" },
  },
  { name: "Sao", trait: { vi: "Tính toán, nhớ lá đã ra", en: "Calculating, counts cards" } },
];

export function botPersona(index: number): BotPersona {
  return BOT_PERSONAS[((index % BOT_PERSONAS.length) + BOT_PERSONAS.length) % BOT_PERSONAS.length]!;
}
