import { useCallback, useRef, useState } from 'react';

/** Room in pixels between the paddings of a field, against the width of its placeholder in the field's own letters. */
function fits(field: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return true;
  const style = getComputedStyle(field);
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return pen.measureText(text).width <= field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

/** A field's placeholder, or the shorter one where the longer words would be cut off. Spread it on the input. */
export function usePlaceholder(text: string, shorter = 'Search') {
  const [short, setShort] = useState(false);
  const watching = useRef<ResizeObserver>();
  const ref = useCallback((field: HTMLInputElement | HTMLTextAreaElement | null) => {
    watching.current?.disconnect();
    if (!field || typeof ResizeObserver === 'undefined') return;
    watching.current = new ResizeObserver(() => setShort(!fits(field, text)));
    watching.current.observe(field);
  }, [text]);
  return { ref, placeholder: short ? shorter : text };
}
