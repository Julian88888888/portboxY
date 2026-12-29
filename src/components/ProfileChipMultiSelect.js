import React, { useEffect, useMemo, useRef, useState } from 'react';
import './ProfileChipMultiSelect.css';

const NONE = [];

const normalizeTokens = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
};

/** "Ukrainian (Українська)" -> label "Ukrainian", hint "Українська" */
const splitName = (name) => {
  const match = /^(.+?) \((.+)\)$/.exec(name);
  return match ? { label: match[1], hint: match[2] } : { label: name, hint: '' };
};

export default function ProfileChipMultiSelect({
  id,
  label,
  options = NONE,
  legacyOptions = NONE,
  popularIds = NONE,
  value = NONE,
  onChange,
  placeholder = 'Search...',
  emptyRecordMsg = 'No options found',
  selectionLimit,
}) {
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  // `token` is the stored value; it may be an id or, in older profiles, a full name.
  const selected = useMemo(
    () =>
      normalizeTokens(value).map((token) => {
        const option =
          options.find((o) => o.id === token) ||
          options.find((o) => o.name.toLowerCase() === token.toLowerCase());
        if (option) return { token, id: option.id, label: splitName(option.name).label };
        // Retired options keep the full name: "English (Canada)" must not turn into "English".
        const legacy = legacyOptions.find((o) => o.id === token);
        return { token, id: token, label: legacy ? legacy.name : token };
      }),
    [value, options, legacyOptions]
  );

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const items = options.filter((o) =>
        `${o.name} ${o.id} ${o.keywords || ''}`.toLowerCase().includes(q)
      );
      return items.length ? [{ title: '', items }] : [];
    }
    if (!popularIds.length) return [{ title: '', items: options }];
    return [
      {
        title: 'Popular',
        items: popularIds.map((pid) => options.find((o) => o.id === pid)).filter(Boolean),
      },
      { title: 'All', items: options.filter((o) => !popularIds.includes(o.id)) },
    ];
  }, [options, popularIds, query]);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const hasLimit = typeof selectionLimit === 'number' && selectionLimit > 0;
  const limitReached = hasLimit && selected.length >= selectionLimit;

  const removeOption = (optionId) => {
    onChange(selected.filter((s) => s.id !== optionId).map((s) => s.token));
  };

  const toggleOption = (optionId) => {
    if (selected.some((s) => s.id === optionId)) {
      removeOption(optionId);
    } else if (!limitReached) {
      onChange([...selected.map((s) => s.token), optionId]);
    }
  };

  return (
    <div ref={rootRef} className="profile-chip-ms">
      <div className="profile-chip-ms__header">
        <label htmlFor={id} className="profile-chip-ms__label">
          {label}
        </label>
        <span className="profile-chip-ms__count" aria-live="polite">
          {hasLimit ? `${selected.length} of ${selectionLimit}` : selected.length}
        </span>
      </div>

      <input
        id={id}
        type="text"
        className="profile-chip-ms__input"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        value={query}
        placeholder={placeholder}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (query.trim() && groups[0]) {
              toggleOption(groups[0].items[0].id);
              setQuery('');
            }
          }
          if (event.key === 'Escape') {
            setOpen(false);
            setQuery('');
          }
        }}
        autoComplete="off"
      />

      {selected.length > 0 && (
        <div className="profile-chip-ms__chips">
          {selected.map((item) => (
            <button
              key={item.token}
              type="button"
              className="profile-chip-ms__chip"
              aria-label={`Remove ${item.label}`}
              onClick={() => removeOption(item.id)}
            >
              {item.label} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div
          className="profile-chip-ms__dropdown"
          id={`${id}-listbox`}
          role="listbox"
          aria-label={label}
          aria-multiselectable="true"
        >
          {groups.length === 0 && (
            <div className="profile-chip-ms__empty">{emptyRecordMsg}</div>
          )}
          {groups.map((group) => (
            <React.Fragment key={group.title}>
              {group.title && <div className="profile-chip-ms__group">{group.title}</div>}
              {group.items.map((option) => {
                const isSelected = selected.some((s) => s.id === option.id);
                const { label: optionLabel, hint } = splitName(option.name);
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={!isSelected && limitReached}
                    className={`profile-chip-ms__option${isSelected ? ' is-selected' : ''}`}
                    onClick={() => toggleOption(option.id)}
                  >
                    <span className="profile-chip-ms__option-label">{optionLabel}</span>
                    <span className="profile-chip-ms__option-hint">{hint}</span>
                    <span className="profile-chip-ms__check" aria-hidden="true">
                      {isSelected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
