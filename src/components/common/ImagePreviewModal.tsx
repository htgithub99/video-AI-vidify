import { ChevronLeft, ChevronRight, X } from "lucide-react";
import _ from "lodash";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { REFACTOR_CONSTANTS } from "../../constants";
import { IMAGE_PREVIEW, IMAGE_PREVIEW_TEXTS } from "../../constants/imagePreview.js";
import { SOURCE_TEXT_BUTTON, SOURCE_TEXT_EN, SOURCE_TEXT_ESCAPE, SOURCE_TEXT_KEYDOWN, SOURCE_TEXT_UNSTYLED, SOURCE_TEXT_VI } from "../../constants/sourceText";
import { AUTO_VIDEO_UI_TEXTS } from "../../constants/texts";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";
import type { Lang } from "../../lib/lang.js";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
export interface ImagePreviewState {
  url: string;
  urls?: readonly string[];
}
interface ImagePreviewModalProps {
  imageUrl: string | null;
  images?: readonly string[];
  currentLang?: Lang;
  onClose: () => void;
}
export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ imageUrl, images, currentLang = SOURCE_TEXT_VI, onClose }) => {
  const langKey = currentLang === SOURCE_TEXT_EN ? SOURCE_TEXT_EN : SOURCE_TEXT_VI;
  const uiTexts = AUTO_VIDEO_UI_TEXTS[langKey];
  const sliderTexts = IMAGE_PREVIEW_TEXTS[langKey];
  const slides = useMemo(() => {
    const cleanList = images && images.length > 0 ? images.filter(Boolean) : [];
    if (!imageUrl) return cleanList;
    if (!cleanList.length) return [imageUrl];
    return cleanList.includes(imageUrl) ? cleanList : [imageUrl, ...cleanList];
  }, [imageUrl, images]);
  const resolvedInitialIndex = useMemo(() => {
    if (!imageUrl || !slides.length) return 0;
    const found = slides.indexOf(imageUrl);
    return found >= 0 ? found : 0;
  }, [imageUrl, slides]);
  const [activeIndex, setActiveIndex] = useState(resolvedInitialIndex);
  const thumbRefs = useRef<Array<HTMLDivElement | null>>([]);
  useEffect(() => {
    setActiveIndex(resolvedInitialIndex);
  }, [resolvedInitialIndex, imageUrl]);
  const totalSlides = slides.length;
  const hasMultiple = totalSlides > 1;
  const safeIndex = totalSlides > 0 ? ((activeIndex % totalSlides) + totalSlides) % totalSlides : 0;
  const activeUrl = slides[safeIndex] || imageUrl;
  const goPrev = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveIndex((current) => (current - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);
  const goNext = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveIndex((current) => (current + 1) % totalSlides);
  }, [totalSlides]);
  useEffect(() => {
    if (!hasMultiple || !imageUrl) return;
    thumbRefs.current[safeIndex]?.scrollIntoView({ block: IMAGE_PREVIEW.SCROLL_NEAREST, inline: IMAGE_PREVIEW.SCROLL_CENTER });
  }, [hasMultiple, imageUrl, safeIndex]);
  useBodyScrollLock(Boolean(imageUrl));
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (_.isEqual(event.key, SOURCE_TEXT_ESCAPE)) {
        onClose();
        return;
      }
      if (!hasMultiple) return;
      if (_.isEqual(event.key, IMAGE_PREVIEW.KEY_ARROW_LEFT)) {
        event.preventDefault();
        goPrev();
        return;
      }
      if (_.isEqual(event.key, IMAGE_PREVIEW.KEY_ARROW_RIGHT)) {
        event.preventDefault();
        goNext();
      }
    };
    if (imageUrl) {
      document.addEventListener(SOURCE_TEXT_KEYDOWN, handleKeyDown);
    }
    return () => {
      document.removeEventListener(SOURCE_TEXT_KEYDOWN, handleKeyDown);
    };
  }, [imageUrl, hasMultiple, goPrev, goNext, onClose]);
  if (!imageUrl || !activeUrl || typeof document === "undefined") return null;
  return createPortal(
    <div className={cn(IMAGE_PREVIEW.OVERLAY)} onClick={onClose}>
      <div className={cn(IMAGE_PREVIEW.STAGE_ROW)}>
        {hasMultiple && (
          <Button
            variant={SOURCE_TEXT_UNSTYLED}
            type={SOURCE_TEXT_BUTTON}
            title={sliderTexts.prevImage}
            aria-label={sliderTexts.prevImage}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              goPrev();
            }}
            className={cn(IMAGE_PREVIEW.NAV_BTN)}>
            <ChevronLeft className={cn(IMAGE_PREVIEW.NAV_ICON)} />
          </Button>
        )}
        <div className={cn(hasMultiple ? IMAGE_PREVIEW.CONTENT_GALLERY : IMAGE_PREVIEW.CONTENT)} onClick={(event) => event.stopPropagation()}>
          {hasMultiple && <span className={cn(IMAGE_PREVIEW.COUNTER_BADGE)}>{IMAGE_PREVIEW.counterText(safeIndex + 1, totalSlides)}</span>}
          <img src={activeUrl} alt={REFACTOR_CONSTANTS.THUMB_REF_PREFIX} className={cn(hasMultiple ? IMAGE_PREVIEW.IMAGE_GALLERY : IMAGE_PREVIEW.IMAGE)} />
          <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={onClose} className={cn(IMAGE_PREVIEW.CLOSE)} title={uiTexts.closeEsc} aria-label={uiTexts.closeEsc}>
            <X className={cn(IMAGE_PREVIEW.ICON)} />
          </Button>
        </div>
        {hasMultiple && (
          <Button
            variant={SOURCE_TEXT_UNSTYLED}
            type={SOURCE_TEXT_BUTTON}
            title={sliderTexts.nextImage}
            aria-label={sliderTexts.nextImage}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              goNext();
            }}
            className={cn(IMAGE_PREVIEW.NAV_BTN)}>
            <ChevronRight className={cn(IMAGE_PREVIEW.NAV_ICON)} />
          </Button>
        )}
      </div>
      {hasMultiple && (
        <div role={IMAGE_PREVIEW.ROLE_RADIOGROUP} aria-label={sliderTexts.thumbnailsAria} className={cn(IMAGE_PREVIEW.THUMBS_BAR)} onClick={(event) => event.stopPropagation()}>
          {slides.map((slideUrl, index) => {
            const isActive = index === safeIndex;
            const slideTitle = sliderTexts.selectSlide(index + 1, totalSlides);
            return (
              <div
                key={`${slideUrl}-${index}`}
                ref={(node) => {
                  thumbRefs.current[index] = node;
                }}>
                <Button
                  variant={SOURCE_TEXT_UNSTYLED}
                  type={SOURCE_TEXT_BUTTON}
                  role={IMAGE_PREVIEW.ROLE_RADIO}
                  aria-checked={isActive}
                  title={slideTitle}
                  aria-label={slideTitle}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setActiveIndex(index)}
                  className={cn(IMAGE_PREVIEW.THUMB_BTN, isActive ? IMAGE_PREVIEW.THUMB_ACTIVE : IMAGE_PREVIEW.THUMB_IDLE)}>
                  <img src={slideUrl} alt={slideTitle} className={cn(IMAGE_PREVIEW.THUMB_IMG)} />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>,
    document.body,
  );
};
