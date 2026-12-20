import { Button } from "../../../components/ui/Button.js";
import { FB_STRATEGY_STYLES as SS, FB_VIA_UI as UI } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";

type Props = { en: boolean; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void };

export function ChromeVisibilityToggle({ en, checked, disabled, onChange }: Props) {
  return (
    <Button
      type="button"
      variant={UI.UNSTYLED}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      title={en ? "Show the Chrome Chat window during AI analysis" : "Hiện cửa sổ Chrome Chat khi AI phân tích"}
      onClick={() => onChange(!checked)}
      className={cn(SS.HIJACK_TOGGLE_PILL, checked ? SS.HIJACK_TOGGLE_ON : SS.HIJACK_TOGGLE_OFF)}>
      <span>{en ? "Show Chrome" : "Hiển thị Chrome"}</span>
      <span aria-hidden="true" className={checked ? SS.HIJACK_SWITCH_TRACK_ON : SS.HIJACK_SWITCH_TRACK_OFF}>
        <span className={cn(SS.HIJACK_SWITCH_THUMB, checked ? SS.HIJACK_SWITCH_THUMB_ON : SS.HIJACK_SWITCH_THUMB_OFF)} />
      </span>
    </Button>
  );
}
