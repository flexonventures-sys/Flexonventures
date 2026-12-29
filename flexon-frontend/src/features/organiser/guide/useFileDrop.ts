/** Production: web only: a file dropped anywhere on the view is given to `onFile`; true while one is held over it. */
import { useEffect, useState } from 'react';

export function useFileDrop(onFile: (file: File) => Promise<void>): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    // Every element under the pointer sends its own enter and leave: the file has left when they balance.
    let depth = 0;
    const holdsFile = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const end = () => {
      depth = 0;
      setOver(false);
    };
    const enter = (e: DragEvent) => {
      if (!holdsFile(e)) return;
      depth += 1;
      setOver(true);
    };
    const move = (e: DragEvent) => {
      if (holdsFile(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!holdsFile(e)) return;
      depth -= 1;
      if (depth <= 0) end();
    };
    const drop = (e: DragEvent) => {
      if (!holdsFile(e)) return;
      e.preventDefault();
      end();
      const file = e.dataTransfer?.files[0];
      if (file) void onFile(file);
    };
    document.addEventListener('dragenter', enter);
    document.addEventListener('dragover', move);
    document.addEventListener('dragleave', leave);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragenter', enter);
      document.removeEventListener('dragover', move);
      document.removeEventListener('dragleave', leave);
      document.removeEventListener('drop', drop);
    };
  }, [onFile]);
  return over;
}
