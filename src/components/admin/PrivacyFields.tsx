"use client";

import { useState } from "react";
import { SubmitButton, useOnFormReset } from "./forms";

export type Privacy = "open" | "anonymous" | "full";

const OPTIONS: { value: Privacy; title: string; text: string }[] = [
  { value: "open", title: "Açık", text: "Ad soyad ve e-posta sorulur; sertifika verilebilir." },
  {
    value: "anonymous",
    title: "Anonim",
    text: "Ad soyad sorulmaz. E-posta yalnızca herkesin bir kez yanıt vermesi için sorulur ve geri çözülemeyecek biçimde saklanır. Sertifika verilemez.",
  },
  {
    value: "full",
    title: "Tam anonim",
    text: "Ad soyad da e-posta da sorulmaz. Her cihaz (telefon, bilgisayar) bu yıl için bir kez gönderebilir; konuşmacı bazında modda her oturum için bir kez. Aynı cihazdan tekrar açan “zaten gönderilmiş” yazısını görür. Sertifika verilemez, e-posta uzantıları uygulanmaz.",
  },
];

// What the admin is asked before choosing a more anonymous survey than before.
export const privacyConfirm = (from: Privacy, to: Privacy) =>
  to === "full" && from !== "full"
    ? "Tam anonim açılırsa: ad soyad ve e-posta sorulmaz, sertifika kapanır ve verilemez, e-posta uzantıları uygulanmaz; her cihaz yalnızca bir kez gönderebilir. Bundan sonraki yanıtlarda kim olduğu hiç bilinmez. Emin misiniz?"
    : to === "anonymous" && from === "open"
      ? "Anonim açılırsa sertifika kapanır ve bundan sonraki yanıtlarda kim olduğu saklanmaz. Emin misiniz?"
      : undefined;

// The "open / anonymous / fully anonymous" choice of a survey (field "privacy"). With submit, it
// brings its own save button, which asks before the survey turns more anonymous.
export default function PrivacyFields({
  initial = "open",
  submit,
  onChange,
}: {
  initial?: Privacy;
  submit?: string;
  onChange?: (privacy: Privacy) => void;
}) {
  const [privacy, setPrivacy] = useState(initial);
  const choose = (next: Privacy) => {
    setPrivacy(next);
    onChange?.(next);
  };
  const ref = useOnFormReset<HTMLDivElement>(() => choose(initial), [initial]);

  return (
    <div ref={ref} className="space-y-2">
      {OPTIONS.map((option) => (
        <label key={option.value} className="flex items-start gap-3 rounded-xl px-3 py-3 text-sm ring-1 ring-line has-checked:ring-ink">
          <input
            type="radio"
            name="privacy"
            value={option.value}
            defaultChecked={initial === option.value}
            onChange={() => choose(option.value)}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            <span className="block font-bold text-ink">{option.title}</span>
            <span className="block text-muted">{option.text}</span>
          </span>
        </label>
      ))}
      {submit && (
        <SubmitButton className="mt-2" confirm={privacyConfirm(initial, privacy)}>
          {submit}
        </SubmitButton>
      )}
    </div>
  );
}
