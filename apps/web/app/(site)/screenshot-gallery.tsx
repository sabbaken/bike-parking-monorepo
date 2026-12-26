"use client";

import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Expand, X } from "lucide-react";
import { Button } from "@/components/button";

type Screenshot = {
  src: string;
  caption: string;
  width: number;
  height: number;
};

type GalleryLabels = {
  title: string;
  carousel: string;
  enlarge: string;
  previous: string;
  next: string;
  close: string;
  instructions: string;
};

export function ScreenshotGallery({
  labels,
  screenshots,
}: {
  labels: GalleryLabels;
  screenshots: Screenshot[];
}) {
  const rail = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    scrollLeft: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const updatePosition = () => {
      const distance = element.scrollWidth - element.clientWidth;
      setHasOverflow(distance > 1);
      setPosition(distance > 1 ? element.scrollLeft / distance : 0);
    };
    const observer = new ResizeObserver(updatePosition);
    observer.observe(element);
    updatePosition();
    return () => observer.disconnect();
  }, [screenshots.length]);

  const scroll = (direction: number) => {
    const element = rail.current;
    if (!element) return;
    const slide = element.querySelector<HTMLElement>(".gallery-slide");
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    element.scrollBy({
      left: direction * ((slide?.offsetWidth ?? element.clientWidth * 0.8) + gap),
      behavior: "auto",
    });
  };
  const move = (step: number) =>
    setActive(
      (current) => (current + step + screenshots.length) % screenshots.length,
    );
  if (!screenshots.length) return null;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="gallery-shell">
        <div
          className={`gallery-rail${dragging ? " is-dragging" : ""}`}
          ref={rail}
          style={dragging ? { scrollSnapType: "none", scrollBehavior: "auto" } : undefined}
          onPointerDown={(event) => {
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            drag.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              scrollLeft: event.currentTarget.scrollLeft,
              moved: false,
            };
          }}
          onPointerMove={(event) => {
            const gesture = drag.current;
            if (!gesture || gesture.pointerId !== event.pointerId || !event.buttons) return;
            const distance = event.clientX - gesture.startX;
            if (!gesture.moved && Math.abs(distance) <= 6) return;
            if (!gesture.moved) {
              gesture.moved = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }
            event.preventDefault();
            event.currentTarget.scrollLeft = gesture.scrollLeft - distance;
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            setDragging(false);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
          }}
          onLostPointerCapture={() => setDragging(false)}
          onDragStart={(event) => event.preventDefault()}
          onClickCapture={(event) => {
            if (drag.current?.moved && event.detail > 0) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              scroll(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
          onScroll={() => {
            const element = rail.current;
            if (element)
              setPosition(
                element.scrollLeft /
                  Math.max(1, element.scrollWidth - element.clientWidth),
              );
          }}
          aria-label={labels.title}
          role="region"
          aria-roledescription={labels.carousel}
          tabIndex={0}
        >
          {screenshots.map((screenshot, index) => (
            <figure className="gallery-slide" key={screenshot.src}>
              <button
                type="button"
                className="screenshot-button"
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  setActive(index);
                  setOpen(true);
                }}
                aria-label={`${labels.enlarge}: ${screenshot.caption}`}
                aria-haspopup="dialog"
              >
                <div className="screenshot-image">
                  <Image
                    src={screenshot.src}
                    alt=""
                    width={screenshot.width}
                    height={screenshot.height}
                    sizes="(max-width: 600px) 55vw, 250px"
                    draggable={false}
                  />
                  <span className="expand-icon">
                    <Expand size={17} aria-hidden="true" />
                  </span>
                </div>
              </button>
              <figcaption>{screenshot.caption}</figcaption>
            </figure>
          ))}
        </div>
        {hasOverflow && (
          <div className="gallery-controls">
            <Button
              variant="outline"
              className="gallery-arrow"
              disabled={position < 0.01}
              aria-label={labels.previous}
              onClick={() => scroll(-1)}
            >
              <ArrowLeft />
            </Button>
            <Button
              variant="outline"
              className="gallery-arrow"
              disabled={position > 0.99}
              aria-label={labels.next}
              onClick={() => scroll(1)}
            >
              <ArrowRight />
            </Button>
          </div>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="screenshot-backdrop" />
        <Dialog.Content
          className="screenshot-viewer"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
          onClick={(event) => {
            const target = event.target;
            if (
              target instanceof Element &&
              !target.closest(".viewer-image, .viewer-control, .viewer-caption")
            ) {
              setOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (
              screenshots.length > 1 &&
              (event.key === "ArrowLeft" || event.key === "ArrowRight")
            ) {
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          <Dialog.Title className="sr-only">{labels.title}</Dialog.Title>
          <Dialog.Description className="sr-only">
            {labels.instructions}
          </Dialog.Description>
          <Dialog.Close className="viewer-control viewer-close" aria-label={labels.close}>
            <X size={24} aria-hidden="true" />
          </Dialog.Close>
          <figure className="viewer-figure">
            <div className="viewer-stage">
              <Image
                src={screenshots[active].src}
                alt={screenshots[active].caption}
                width={screenshots[active].width}
                height={screenshots[active].height}
                sizes="(max-width: 600px) 80vw, 45vw"
                className="viewer-image"
              />
            </div>
            <figcaption className="viewer-caption" aria-live="polite" aria-atomic="true">
              <span className="viewer-count">{active + 1} / {screenshots.length}</span>
              <span>{screenshots[active].caption}</span>
            </figcaption>
          </figure>
          {screenshots.length > 1 && (
            <>
              <button className="viewer-control viewer-previous" aria-label={labels.previous} onClick={() => move(-1)}>
                <ArrowLeft size={22} aria-hidden="true" />
              </button>
              <button className="viewer-control viewer-next" aria-label={labels.next} onClick={() => move(1)}>
                <ArrowRight size={22} aria-hidden="true" />
              </button>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
