import { Eraser, PaintBucket, Paintbrush, Trash2, Undo2 } from 'lucide-react';
import {
  CANVAS_BRUSH_SIZES,
  CANVAS_COLOR_PALETTE,
  type ActiveCanvasTool,
} from '../../types/game';

interface ToolPaletteProps {
  tool: ActiveCanvasTool;
  color: string;
  size: number;
  onToolChange: (tool: ActiveCanvasTool) => void;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onUndo: () => void;
  onClear: () => void;
}

export function ToolPalette({
  tool,
  color,
  size,
  onToolChange,
  onColorChange,
  onSizeChange,
  onUndo,
  onClear,
}: ToolPaletteProps) {
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
      {/* Tools, Brush Sizes, Undo/Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'brush' as const, label: 'Brush (B)', icon: Paintbrush },
            { id: 'eraser' as const, label: 'Eraser (E)', icon: Eraser },
            { id: 'fill' as const, label: 'Fill (F)', icon: PaintBucket },
          ].map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => onToolChange(item.id)}
                className={`flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.id === 'brush' ? 'Brush' : item.id === 'eraser' ? 'Eraser' : 'Fill'}</span>
              </button>
            );
          })}
        </div>

        {/* 5 Brush Sizes */}
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {CANVAS_BRUSH_SIZES.map((s) => {
            const active = size === s;
            const dotPx = Math.max(6, Math.min(20, Math.round(s * 0.48)));
            return (
              <button
                key={s}
                type="button"
                title={`Size ${s}px`}
                aria-label={`Brush size ${s}`}
                onClick={() => onSizeChange(s)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                  active
                    ? 'bg-white shadow-sm ring-2 ring-indigo-500 dark:bg-slate-700'
                    : 'hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
                }`}
              >
                <span
                  className="rounded-full bg-slate-800 dark:bg-slate-100"
                  style={{ width: dotPx, height: dotPx }}
                />
              </button>
            );
          })}
        </div>

        {/* Undo / Clear */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            onClick={onUndo}
            className="flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            title="Clear canvas"
            aria-label="Clear canvas"
            onClick={onClear}
            className="flex h-9 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-100 active:scale-95 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* 24-Color Palette */}
      <div className="grid grid-cols-12 gap-1.5">
        {CANVAS_COLOR_PALETTE.map((swatch) => {
          const active = color === swatch && tool !== 'eraser';
          return (
            <button
              key={swatch}
              type="button"
              aria-label={`Color ${swatch}`}
              onClick={() => {
                onColorChange(swatch);
                if (tool === 'eraser') onToolChange('brush');
              }}
              className={`h-6 w-full rounded-lg border transition cursor-pointer ${
                swatch === '#FFFFFF' ? 'border-slate-300 dark:border-slate-600' : 'border-black/10'
              } ${
                active
                  ? 'scale-110 ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900'
                  : 'hover:scale-105'
              }`}
              style={{ backgroundColor: swatch }}
            />
          );
        })}
      </div>
    </div>
  );
}
