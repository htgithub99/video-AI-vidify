import type { FC, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { StudioInput, StudioTextarea } from "../../../components/ui/Studio.js";
import { cn } from "../../../lib/utils.js";
import { MotionSelectField } from "../../../components/studio/StudioControls.js";
import { MotionToggle } from "../../../components/studio/StudioToggle.js";
import { REUP_STYLES as S } from "../constants/reupStyles.js";
export interface ReupOption<T extends string | number> {
  value: T;
  label: string;
}
export const ReupSelect = <T extends string | number>({ label, value, options, onChange, disabled, title }: { label: ReactNode; value: T; options: ReupOption<T>[]; onChange: (value: T) => void; disabled?: boolean; title?: string }) => (
  <MotionSelectField label={label} value={String(value)} title={title} disabled={disabled} className={S.SELECT} onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)?.value ?? value)}>
    {options.map((o) => (
      <option key={String(o.value)} value={String(o.value)}>
        {o.label}
      </option>
    ))}
  </MotionSelectField>
);
export const ReupToggle: FC<{ label: string; checked: boolean; on: string; off: string; icon: LucideIcon; hint?: string; disabled?: boolean; onChange: (checked: boolean) => void }> = ({ label, checked, on, off, icon, hint, disabled, onChange }) => (
  <div className={S.FIELD}>
    <span className={S.FIELD_LABEL}>{label}</span>
    <MotionToggle checked={checked} label={label} icon={icon} text={checked ? on : off} title={hint || label} disabled={disabled} onClick={() => onChange(!checked)} />
  </div>
);
export const ReupTextField: FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; maxLength?: number; disabled?: boolean }> = ({ label, value, onChange, placeholder, maxLength, disabled }) => (
  <label className={S.FIELD}>
    <span className={S.FIELD_LABEL}>{label}</span>
    <StudioInput deferred className={S.INPUT} value={value} placeholder={placeholder} maxLength={maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
  </label>
);
export const ReupTextArea: FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; maxLength?: number; disabled?: boolean }> = ({ label, value, onChange, placeholder, maxLength, disabled }) => (
  <label className={cn(S.FIELD, S.FIELD_WIDE)}>
    <span className={S.FIELD_LABEL}>{label}</span>
    <StudioTextarea deferred rows={3} className={cn(S.INPUT, S.TEXTAREA)} value={value} placeholder={placeholder} maxLength={maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
  </label>
);
export const reupClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
