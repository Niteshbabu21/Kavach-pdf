import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ActionIcon } from './icons';

/**
 * Floating "Open a file" pill for the landing page.
 *
 * Behaviour rules:
 * - Hidden while the hero / universal drop zone is on screen (the hero
 *   CTA and drop zone already offer the action there).
 * - Appears once the user has scrolled past the drop zone, so attaching
 *   a file stays one tap away while browsing the tool catalogue.
 * - Hides again when the footer enters the viewport, so it never covers
 *   footer links; while the tool menu is open; and while files are being
 *   dragged over the window (the drag overlay owns that moment).
 * - Mounted only on the home page, so it never appears over tool pages.
 * Clicking opens the same file picker as the drop zone; the chosen file
 * lands in the drop zone's tool-choice panel, which scrolls into view.
 */
export function FloatingOpen() {
  const [pastDrop, setPastDrop] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    // Scroll-position checks (rAF-throttled) rather than
    // IntersectionObserver: deterministic on jump scrolls and anchors.
    let ticking = false;
    const check = () => {
      ticking = false;
      const drop = document.getElementById('universal-drop');
      const footer = document.querySelector('footer');
      // Past the drop zone = its bottom edge is above the viewport.
      setPastDrop(
        drop ? drop.getBoundingClientRect().bottom < 0 : window.scrollY > 900,
      );
      setFooterVisible(
        footer
          ? footer.getBoundingClientRect().top < window.innerHeight
          : false,
      );
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(check);
      }
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    const onMenu = (e: Event) =>
      setMenuOpen(Boolean((e as CustomEvent<{ open: boolean }>).detail?.open));
    window.addEventListener('kavach:menu', onMenu);

    // Hide while a file drag is over the window (drag overlay is showing).
    let dragCount = 0;
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragCount += 1;
      setDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragCount = Math.max(0, dragCount - 1);
      if (dragCount === 0) setDragging(false);
    };
    const onDragEnd = () => {
      dragCount = 0;
      setDragging(false);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDragEnd);
    window.addEventListener('dragend', onDragEnd);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('kavach:menu', onMenu);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDragEnd);
      window.removeEventListener('dragend', onDragEnd);
    };
  }, []);

  const visible = pastDrop && !footerVisible && !menuOpen && !dragging;

  // Portal to <body>: the page wrapper keeps an animation transform,
  // which would otherwise become the containing block for position:fixed
  // and pin the pill to the bottom of the document instead of the screen.
  return createPortal(
    <button
      type="button"
      data-floating-open
      data-visible={visible}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.dispatchEvent(new Event('kavach:open-file'))}
      className="floating-open"
    >
      <ActionIcon name="upload" className="h-[18px] w-[18px]" />
      Open a file
    </button>,
    document.body,
  );
}
