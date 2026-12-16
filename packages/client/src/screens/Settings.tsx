import { useState } from "react";
import {
  getEffectsPreference,
  setEffectsPreference,
  type EffectsPreference,
} from "../game/chaos-art";
import { useT } from "../game/i18n";
import { updateSettings, useSettings, type Lang } from "../game/settings";
import { playSfx } from "../game/audio";

/** Cài đặt: ngôn ngữ, âm lượng hiệu ứng và nhạc, tắt tiếng, rung. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const s = useSettings();
  const [effects, setEffects] = useState<EffectsPreference>(getEffectsPreference);
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog settings"
        role="dialog"
        aria-label={t("settings")}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{t("settings")}</h3>
        <label className="setting">
          <span>{t("language")}</span>
          <select value={s.lang} onChange={(e) => updateSettings({ lang: e.target.value as Lang })}>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="setting">
          <span>{t("effects")}</span>
          <select
            value={effects}
            onChange={(e) => {
              const v = e.target.value as EffectsPreference;
              setEffectsPreference(v);
              setEffects(v);
            }}
          >
            <option value="auto">{t("effectsAuto")}</option>
            <option value="full">{t("effectsFull")}</option>
            <option value="light">{t("effectsLight")}</option>
          </select>
        </label>
        <label className="setting">
          <span>{t("sfxVolume")}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.sfxVolume}
            onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
            onPointerUp={() => playSfx("play")}
          />
        </label>
        <label className="setting">
          <span>{t("musicVolume")}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.musicVolume}
            onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
          />
        </label>
        <label className="setting">
          <span>{t("mute")}</span>
          <input
            type="checkbox"
            role="switch"
            checked={s.muted}
            onChange={(e) => updateSettings({ muted: e.target.checked })}
          />
        </label>
        <label className="setting">
          <span>{t("turnAlert")}</span>
          <input
            type="checkbox"
            role="switch"
            checked={s.turnAlert}
            onChange={(e) => updateSettings({ turnAlert: e.target.checked })}
          />
        </label>
        <label className="setting">
          <span>{t("vibrate")}</span>
          <input
            type="checkbox"
            role="switch"
            checked={s.vibrate}
            onChange={(e) => updateSettings({ vibrate: e.target.checked })}
          />
        </label>
        <button className="btn primary" onClick={onClose}>
          {t("close")}
        </button>
      </div>
    </div>
  );
}
