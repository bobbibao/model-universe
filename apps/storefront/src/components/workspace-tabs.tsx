'use client';

import { type ReactNode, useId, useRef } from 'react';

export interface IWorkspaceTab {
  readonly id: string;
  readonly label: string;
  readonly content: ReactNode;
  readonly count?: number | undefined;
}

export interface IWorkspaceTabsProps {
  readonly label: string;
  readonly tabs: readonly IWorkspaceTab[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly className?: string;
}

const nextIndex = (key: string, index: number, count: number): number | undefined => {
  switch (key) {
    case 'ArrowRight':
      return (index + 1) % count;
    case 'ArrowLeft':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return undefined;
  }
};

/** Every panel stays on the page, so a form keeps what was typed when the tab changes. */
export const WorkspaceTabs = ({ label, tabs, value, onChange, className = '' }: IWorkspaceTabsProps) => {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const move = (index: number): void => {
    const tab = tabs[index];
    if (!tab) return;
    onChange(tab.id);
    const button = list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]').item(index);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  };

  return (
    <div className={`workspace-tabs ${className}`}>
      <div ref={list} role="tablist" aria-label={label} className="workspace-tablist">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.id}`}
            aria-controls={`${id}-panel-${tab.id}`}
            aria-selected={value === tab.id}
            tabIndex={value === tab.id ? 0 : -1}
            onClick={() => {
              onChange(tab.id);
            }}
            onKeyDown={(event) => {
              const next = nextIndex(event.key, index, tabs.length);
              if (next === undefined) return;
              event.preventDefault();
              move(next);
            }}
          >
            <span className="workspace-tab-label">{tab.label}</span>
            {tab.count === undefined ? null : <span className="workspace-tab-count">({tab.count})</span>}
          </button>
        ))}
      </div>
      <div className="workspace-tabpanels">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            id={`${id}-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`${id}-tab-${tab.id}`}
            hidden={value !== tab.id}
            tabIndex={0}
            className="workspace-tab-panel"
          >
            {tab.content}
          </div>
        ))}
      </div>
    </div>
  );
};
