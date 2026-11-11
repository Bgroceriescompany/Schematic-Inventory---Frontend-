import { Children, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './SearchableFilterSelect.css';

export function optionText(value) {
  if (value == null || typeof value === 'boolean') return '';
  if (Array.isArray(value)) return value.map(optionText).join('');
  if (typeof value === 'object') return optionText(value.props?.children);
  return String(value);
}

export default function SearchableFilterSelect({ value, onChange, children, style, label, isKh = false }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const list = useRef(null);
  const listId = useId();
  const options = useMemo(() => Children.toArray(children).map(child => ({
    value: child.props.value, label: optionText(child.props.children), disabled: child.props.disabled,
  })), [children]);
  const selected = options.find(option => option.value === value);
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return options.filter(option => `${option.value} ${option.label}`.toLocaleLowerCase().includes(needle));
  }, [options, search]);
  const activeIndex = Math.min(active, Math.max(0, filtered.length - 1));
  const close = (restoreFocus = false) => {
    setOpen(false); setSearch(''); setActive(0);
    if (restoreFocus) trigger.current?.focus();
  };
  const pick = option => {
    if (!option || option.disabled) return;
    onChange({ target: { value: option.value } });
    close(true);
  };
  const place = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(rect.width, window.innerWidth - 16);
    const height = Math.min(320, window.innerHeight - 16);
    const top = rect.bottom + 4 + height <= window.innerHeight - 8
      ? rect.bottom + 4 : Math.max(8, rect.top - height - 4);
    setPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), top, width, maxHeight: height });
  };
  const show = () => { setSearch(''); setActive(0); place(); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    window.addEventListener('resize', place);
    // Ignore scrolling inside the options list; only reposition for page scrolling.
    const scroll = event => { if (!panel.current?.contains(event.target)) place(); };
    window.addEventListener('scroll', scroll, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', scroll, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  useEffect(() => {
    list.current?.children[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, search, open]);
  return <>
    <button ref={trigger} type="button" className="filter-select-trigger" style={style}
      aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
      onClick={() => open ? close() : show()}
      onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); show(); } }}>
      <span>{selected?.label || value}</span><span aria-hidden="true">▾</span>
    </button>
    {open && position && createPortal(<div ref={panel} className="filter-select-panel" style={position}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
        if (event.key === 'ArrowDown') { event.preventDefault(); setActive(Math.min(activeIndex + 1, filtered.length - 1)); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setActive(Math.max(0, activeIndex - 1)); }
        if (event.key === 'Enter') { event.preventDefault(); pick(filtered[activeIndex]); }
      }}>
      <div className="filter-select-search">
        <input autoFocus type="text" role="combobox" aria-label={`${isKh ? 'ស្វែងរក' : 'Search'} ${label}`}
          aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={filtered.length ? `${listId}-${activeIndex}` : undefined}
          placeholder={isKh ? 'ស្វែងរក…' : 'Search…'} value={search}
          onChange={event => { setSearch(event.target.value); setActive(0); }} />
        <span aria-live="polite">{filtered.length}</span>
      </div>
      {value !== 'ALL' && options.some(option => option.value === 'ALL') && <button type="button" className="filter-select-clear" onClick={() => pick(options.find(option => option.value === 'ALL'))}>
        × {isKh ? 'សម្អាតជម្រើស' : 'Clear selection'}
      </button>}
      <div ref={list} id={listId} role="listbox" aria-label={label} className="filter-select-options">
        {filtered.map((option, index) => <button key={option.value} id={`${listId}-${index}`} type="button" role="option" tabIndex={-1}
          aria-selected={option.value === value} disabled={option.disabled}
          className={index === activeIndex ? 'is-active' : ''}
          onMouseDown={event => event.preventDefault()} onClick={() => pick(option)}>
          <span>{option.label}</span><span aria-hidden="true">{option.value === value ? '✓' : ''}</span>
        </button>)}
      </div>
      {!filtered.length && <p className="filter-select-empty" role="status">{isKh ? 'រកមិនឃើញលទ្ធផល' : 'No matching options'}</p>}
    </div>, document.body)}
  </>;
}
