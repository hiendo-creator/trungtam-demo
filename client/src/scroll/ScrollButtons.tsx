import { useEffect, useState } from "react";
import "./ScrollButtons.css";

interface ScrollButtonsProps {
  targetSelector?: string;
}

const ScrollButtons = ({
  targetSelector = ".dashboard-scroll-area",
}: ScrollButtonsProps) => {
  const [showTop, setShowTop] = useState(false);
  const [showBottom, setShowBottom] = useState(false);

  const getScrollElement = () =>
    document.querySelector(targetSelector) as HTMLElement | null;


  useEffect(() => {
    const scrollElement = getScrollElement();

    if (!scrollElement) return;

    const handleScroll = () => {
      const { scrollTop, clientHeight, scrollHeight } = scrollElement;

      setShowTop(scrollTop > 200);

      setShowBottom(
        scrollTop + clientHeight < scrollHeight - 200
      );
    };

    scrollElement.addEventListener("scroll", handleScroll);

    // Content height changes (data loaded, route changed) without a scroll
    // event: re-evaluate so the "down" button appears without scrolling first.
    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(handleScroll);
      resizeObserver.observe(scrollElement);
      Array.from(scrollElement.children).forEach((el) => resizeObserver!.observe(el));
    }

    handleScroll();

    return () => {
      scrollElement.removeEventListener("scroll", handleScroll);
      resizeObserver?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSelector]);

  const scrollToTop = () => {
    getScrollElement()?.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const scrollToBottom = () => {
    const scrollElement = getScrollElement();

    if (!scrollElement) return;

    scrollElement.scrollTo({
      top: scrollElement.scrollHeight,
      behavior: "smooth",
    });
  };

  return (
    <div className="scroll-buttons">
      {showTop && (
        <button
          type="button"
          className="btn scroll-btn scroll-btn-light"
          onClick={scrollToTop}
        >
          <i className="bi bi-chevron-up" style={{color: "yellow"}} />
        </button>
      )}

      {showBottom && (
        <button
          type="button"
          className="btn scroll-btn scroll-btn-primary"
          onClick={scrollToBottom}
        >
          <i className="bi bi-chevron-down" style={{color: "yellow"}} />
        </button>
      )}
    </div>
  );
};

export default ScrollButtons;