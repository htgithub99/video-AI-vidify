import _ from "lodash";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "../../../components/ui/Button.js";
import { StudioInput } from "../../../components/ui/Studio.js";
import { FLOW_VIDEO_TEXTS } from "../../../constants/index.js";
import { SOURCE_TEXT_BUTTON, SOURCE_TEXT_FILE, SOURCE_TEXT_SYMBOL, SOURCE_TEXT_UNSTYLED } from "../../../constants/sourceText.js";
import { cn } from "../../../lib/utils.js";
import { FLOW_VIDEO_CHARACTER_REFERENCE_CONFIG } from "../constants/flowVideoSettings.js";
import { RUNTIME_TEXT as RT_FLOW } from "../constants/runtimeText.js";

export interface FlowVideoCharacterImage {
  id: string;
  name: string;
  dataUrl: string;
}

interface Props {
  images: FlowVideoCharacterImage[];
  disabled: boolean;
  texts: typeof FLOW_VIDEO_TEXTS.vi | typeof FLOW_VIDEO_TEXTS.en;
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
}

export default function FlowVideoCharacterImages({ images, disabled, texts, onAdd, onRemove }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const maxImages = FLOW_VIDEO_CHARACTER_REFERENCE_CONFIG.MAX_IMAGES;
  const isFull = images.length >= maxImages;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={cn(RT_FLOW.TEXT_10PX_FONT_BOLD_TEXT_SLATE_400)}>{texts.CHARACTER_IMAGES}</span>
        <span className="font-mono text-[11px] font-bold text-slate-400">
          {images.length}
          {SOURCE_TEXT_SYMBOL}
          {maxImages}
        </span>
      </div>

      <StudioInput
        ref={fileInputRef}
        type={SOURCE_TEXT_FILE}
        accept={FLOW_VIDEO_CHARACTER_REFERENCE_CONFIG.ACCEPT_ATTRIBUTE}
        multiple
        disabled={disabled || isFull}
        onChange={(event) => {
          if (event.target.files?.length) onAdd(event.target.files);
          event.target.value = "";
        }}
        className="hidden"
      />

      <Button
        variant="outline"
        type={SOURCE_TEXT_BUTTON}
        disabled={disabled || isFull}
        onClick={() => fileInputRef.current?.click()}
        title={texts.ADD_CHARACTER_IMAGES}
        className="flex w-full items-center justify-between gap-2 px-3.5"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <ImagePlus className="h-4 w-4 shrink-0 text-violet-400" />
          <span className="truncate text-xs font-semibold text-slate-200">{texts.ADD_CHARACTER_IMAGES}</span>
        </span>
        <span className="shrink-0 text-xs font-bold text-violet-400">
          {isFull ? `${images.length}${SOURCE_TEXT_SYMBOL}${maxImages}` : texts.BROWSE}
        </span>
      </Button>

      {images.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {_.map(images, (image) => (
            <div
              key={image.id}
              className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-955 p-1.5"
              title={image.name}
            >
              <div className="flex min-w-0 items-center gap-2">
                <img src={image.dataUrl} alt={image.name} className="h-10 w-10 shrink-0 rounded-lg border border-slate-800 object-cover" />
                <span className="truncate text-xs font-medium text-slate-200">{image.name}</span>
              </div>
              <Button
                variant={SOURCE_TEXT_UNSTYLED}
                type={SOURCE_TEXT_BUTTON}
                disabled={disabled}
                onClick={() => onRemove(image.id)}
                title={texts.REMOVE_CHARACTER_IMAGE}
                aria-label={texts.REMOVE_CHARACTER_IMAGE}
                className="btn-icon-tiny inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
