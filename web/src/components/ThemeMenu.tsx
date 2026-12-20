import { useEffect, useRef } from 'react';
import { Checkmark } from '@carbon/icons-react';
import { THEMES } from '../lib/themes';

type Props = { open: boolean; current: string; onPick: (key: string) => void; onClose: () => void };

// The header's theme menu: Classic (White, Black, Sage) and Pastel (Color Hunt) themes.
export default function ThemeMenu({ open, current, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const el = ref.current!;
    (el.querySelector<HTMLButtonElement>('[aria-checked="true"]') || el.querySelector('button'))?.focus();
    const outside = (e: MouseEvent) => { if (!(e.target as Element).closest('.theme-menu, .jz-theme-btn')) onClose(); };
    document.addEventListener('click', outside);
    return () => document.removeEventListener('click', outside);
  }, [open, onClose]);
  if (!open) return null;
  const onKey = (e: React.KeyboardEvent) => {
    const items = [...ref.current!.querySelectorAll<HTMLButtonElement>('button')];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
    if (e.key === 'Escape') onClose();
  };
  const groups: ['Classic' | 'Pastel', string][] = [['Classic', 'Classic'], ['Pastel', 'Pastel · from Color Hunt']];
  return (
    <div className="theme-menu" id="themeMenu" role="menu" aria-label="Theme" ref={ref} onKeyDown={onKey}>
      {groups.map(([g, title]) => (
        <div key={g} role="group" aria-label={title}>
          <p className="theme-menu-title">{title}</p>
          {THEMES.filter((t) => t.group === g).map((t) => (
            <button key={t.key} role="menuitemradio" aria-checked={t.key === current} onClick={() => onPick(t.key)}>
              <span className="sw" style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0 50%, ${t.swatch[1]} 50% 100%)`, ['--c' as string]: t.swatch[2] }} />
              {t.label}
              <Checkmark className="tick" size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
