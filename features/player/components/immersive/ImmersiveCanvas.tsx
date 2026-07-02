import { forwardRef } from "react";

interface ImmersiveCanvasProps {
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseUp: (e: React.MouseEvent) => void;
  onMouseLeave: (e: React.MouseEvent) => void;
}

export const ImmersiveCanvas = forwardRef<HTMLDivElement, ImmersiveCanvasProps>(
  function ImmersiveCanvas(
    { onMouseDown, onMouseMove, onMouseUp, onMouseLeave },
    ref
  ) {
    return (
      <div
        ref={ref}
        className="absolute inset-0 cursor-default"
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
      />
    );
  }
);
