import { ChevronLeft, ChevronRight, Shuffle } from 'lucide-react';
import {
  AVATAR_BG_COLORS,
  AVATAR_SHAPES,
  type AvatarConfig,
} from '../../types/game';
import { Avatar } from '../common/Avatar';

interface AvatarBuilderProps {
  value: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
}

const EYE_LABELS = ['Classic', 'Wink', 'Wide', 'Happy', 'Shades', 'Chill', 'Sparkle', 'Focused'];
const MOUTH_LABELS = ['Smile', 'Grin', 'Whoa', 'Cat', 'Cheeky', 'Smirk', 'Stache', 'Dot'];
const ACC_LABELS = ['None', 'Crown', 'Headset', 'Halo', 'Blush', 'Beanie', 'Bow'];

export function createRandomAvatar(): AvatarConfig {
  return {
    bgColor: AVATAR_BG_COLORS[Math.floor(Math.random() * AVATAR_BG_COLORS.length)],
    shape: AVATAR_SHAPES[Math.floor(Math.random() * AVATAR_SHAPES.length)],
    eyes: Math.floor(Math.random() * 8),
    mouth: Math.floor(Math.random() * 8),
    accessory: Math.floor(Math.random() * 7),
  };
}

export function AvatarBuilder({ value, onChange }: AvatarBuilderProps) {
  const cycle = (
    field: 'eyes' | 'mouth' | 'accessory',
    max: number,
    delta: number,
  ) => {
    const cur = value[field];
    const next = (cur + delta + max) % max;
    onChange({ ...value, [field]: next });
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex items-center justify-center rounded-2xl bg-slate-100/80 p-4 dark:bg-slate-800/70">
        <Avatar config={value} size={96} />
        <button
          type="button"
          onClick={() => onChange(createRandomAvatar())}
          title="Randomize avatar"
          className="absolute -right-2 -bottom-2 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md transition hover:scale-105 hover:bg-indigo-500 active:scale-95 cursor-pointer"
        >
          <Shuffle className="h-4 w-4" />
        </button>
      </div>

      {/* Background colors */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {AVATAR_BG_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onChange({ ...value, bgColor: color })}
            aria-label={`Select color ${color}`}
            className={`h-6 w-6 rounded-full transition cursor-pointer ${
              value.bgColor === color
                ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900 scale-110'
                : 'hover:scale-110 opacity-85'
            }`}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>

      {/* Shape selector */}
      <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {AVATAR_SHAPES.map((shape) => (
          <button
            key={shape}
            type="button"
            onClick={() => onChange({ ...value, shape })}
            className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition cursor-pointer ${
              value.shape === shape
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {shape}
          </button>
        ))}
      </div>

      {/* Feature cyclers */}
      <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { label: 'Eyes', field: 'eyes' as const, max: 8, names: EYE_LABELS },
          { label: 'Mouth', field: 'mouth' as const, max: 8, names: MOUTH_LABELS },
          { label: 'Style', field: 'accessory' as const, max: 7, names: ACC_LABELS },
        ].map((item) => (
          <div
            key={item.field}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800/80"
          >
            <button
              type="button"
              onClick={() => cycle(item.field, item.max, -1)}
              aria-label={`Previous ${item.label}`}
              className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {item.label}
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {item.names[value[item.field] % item.max]}
              </div>
            </div>
            <button
              type="button"
              onClick={() => cycle(item.field, item.max, 1)}
              aria-label={`Next ${item.label}`}
              className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
