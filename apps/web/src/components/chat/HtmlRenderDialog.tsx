import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import {
  HTML_RENDER_COLUMN_WIDTH,
  htmlRenderFitHeight,
  type HtmlRenderReference,
} from "@t3tools/shared/htmlRender";
// @ts-nocheck
import { useGT } from "gt-react";
import { MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

import type { AssistantCitationSourceAnchor } from "~/lib/assistantTextSelection";
import { observeResize } from "~/lib/observeResize";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { textDirection } from "~/textDirection";

import { HtmlRenderDocument } from "../files/BrowserDocumentFrame";
import { Button } from "../ui/button";
import { Dialog, DialogPopup, DialogTitle } from "../ui/dialog";

export function HtmlRenderDialog(props: {
  readonly onAskInSideChat?: ((text: string) => boolean) | undefined;
  readonly onCite?:
    | ((text: string, sourceAnchor?: AssistantCitationSourceAnchor) => boolean)
    | undefined;
  readonly src: string;
  readonly htmlRender: HtmlRenderReference;
  readonly threadRef?: ScopedThreadRef | undefined;
  readonly onComplete?: () => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { title } = props.htmlRender;
  const [zoom, setZoom] = useState(1);
  const { document } = useOwnerWindow();
  const [opener] = useState(() => document.activeElement);
  const popupRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const [holdPopup] = useState(() => (popup) => {
    popupRef.current = popup;
    const V = localStorage.getItem("V"), L = (window.VL ??= []), sel = document.getSelection();
    const say = (n) => L.push(n + ":" + sel.type + "@" + (sel.focusNode?.parentElement?.closest("[contenteditable=true]") ? "box" : "-") + sel.focusOffset + "/" + document.activeElement?.tagName);
    const node = sel.focusNode, editor = (node?.nodeType === 1 ? node : node?.parentElement)?.closest('[contenteditable="true"]');
    const saved = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    const target = V === "wrap" ? editor?.parentElement : /^inert/.test(V) ? editor : null;
    const restore = () => { if (saved && !sel.rangeCount) { sel.addRange(saved); } };
    say("mount");
    if (target) target.inert = true; else sel.removeAllRanges();
    say("held"); setTimeout(() => say("held+50"), 50); setTimeout(() => say("held+400"), 400);
    return () => {
      say("closing"); popupRef.current = null;
      if (target) target.inert = false;
      if (V === "range" || V === "inertrange") restore();
      say("released");
      if (V === "late") queueMicrotask(restore);
      if (V === "refocus") queueMicrotask(() => { const a = document.activeElement; restore(); a?.focus({ preventScroll: true }); });
      queueMicrotask(() => say("micro")); setTimeout(() => say("+100"), 100);
    };
  });
  const [width, setWidth] = useState(HTML_RENDER_COLUMN_WIDTH);
  // A callback ref, since the popup can mount after this component's first commit.
  const measureBox = (box: HTMLDivElement) => {
    setWidth(box.clientWidth);
    return observeResize(box, ([entry]) => {
      // Rounded like clientWidth, so the two writes agree at fractional widths.
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
  };
  const [contentHeight, setContentHeight] = useState<number>();
  // Zoom divides the page's layout width, so the page reflows to fill the card
  // at every level, and the frame is as tall as the page so only the card scrolls.
  const height = htmlRenderFitHeight(props.htmlRender, width / zoom, contentHeight);
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogPopup
        variant="media"
        showCloseButton={false}
        bottomStickOnMobile={false}
        className="row-start-1"
        ref={holdPopup}
        initialFocus={popupRef}
      >
        <DialogTitle className="sr-only">{gt`Expanded ${{ title }} preview`}</DialogTitle>
        {/* 1144px is the widest the server measures a page; pages are written for the reply column and stretch badly beyond it. */}
        <div className="relative w-[min(92vw,1176px)]">
          <Button
            aria-label={gt`Close`}
            size="icon-xs"
            variant="media-close"
            className="absolute right-0 -top-10 z-20"
            onClick={props.onClose}
          >
            <XIcon />
          </Button>
          {/* Keep the measured width fixed when a page reflows just enough to toggle the scrollbar. */}
          <div className="max-h-[min(86vh,calc(100vh-160px))] scrollbar-gutter-stable overflow-y-auto overscroll-contain rounded-lg bg-background p-4 shadow-2xl ring-1 ring-border/70">
            <div ref={measureBox}>
              <div className="relative" style={{ zoom, height }}>
                <HtmlRenderDocument
                  key={props.src}
                  frameRef={previewRef}
                  src={props.src}
                  title={title}
                  threadRef={props.threadRef}
                  className="block size-full outline-none"
                  awaitingHeight={contentHeight === undefined}
                  onContentHeight={(height) => {
                    setContentHeight(height);
                    // Focus given to a frame before its page arrives stays with the blank document
                    // the page replaces, so the popup holds it until the first height. A fast page
                    // sends that while focus is still where it was before the popup opened.
                    const active = document.activeElement;
                    if (
                      contentHeight === undefined &&
                      (active === popupRef.current || active === opener || active === document.body)
                    )
                      previewRef.current?.focus({ preventScroll: true });
                  }}
                  {...(props.onComplete ? { onComplete: props.onComplete } : {})}
                  onCite={props.onCite}
                  onAskInSideChat={props.onAskInSideChat}
                  onSelectionHandled={props.onClose}
                  onUnhandledEscape={props.onClose}
                />
              </div>
            </div>
          </div>
          <div className="mt-2 flex min-w-0 items-center justify-center gap-3 text-xs text-white/80">
            <span className="truncate" dir={textDirection(title)}>
              {title}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                aria-label={gt`Zoom out`}
                size="icon-sm"
                variant="overlay"
                disabled={zoom === 0.5}
                onClick={() => setZoom((value) => value - 0.25)}
              >
                <MinusIcon />
              </Button>
              <Button
                aria-label={gt`Reset zoom`}
                size="sm"
                variant="overlay"
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </Button>
              <Button
                aria-label={gt`Zoom in`}
                size="icon-sm"
                variant="overlay"
                disabled={zoom === 2}
                onClick={() => setZoom((value) => value + 0.25)}
              >
                <PlusIcon />
              </Button>
            </div>
          </div>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
