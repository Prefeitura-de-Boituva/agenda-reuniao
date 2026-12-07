import React from "react";

export interface TabItem {
  /** Display label */
  label: string;
  /** Value that represents the tab; can be any type the consumer wants */
  value: string;
}

export interface TabsProps {
  /** List of tabs to render */
  tabs: TabItem[];
  /** Currently selected tab value */
  activeTab: string;
  /** Callback when a tab is selected */
  onChange: (value: string) => void;
  /** Optional class name for the container */
  className?: string;
  /** Optional class name applied to the active tab (defaults to primary styling) */
  activeTabClassName?: string;
}

/**
 * Generic tab component. Renders a horizontally scrollable list of tabs.
 * The active tab receives a bottom border and a primary text colour.
 *
 * The component is deliberately lightweight – it does not manage its own
 * state; the parent must control the selected value via `activeTab` and
 * `onChange`. This keeps the component reusable across the codebase.
 */
export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onChange, className, activeTabClassName }) => {
  return (
    <div
      role="tablist"
      className={`flex w-full overflow-x-auto border-b border-neutral-200 hide-scrollbar ${className ?? ""}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.value === activeTab;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.value)}
            className={`min-h-11 flex-1 whitespace-nowrap px-4 py-2.5 text-body font-medium tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400 active:bg-neutral-100/70 ${
              isActive
                ? activeTabClassName ?? "border-b-2 border-primary text-primary"
                : "border-b-2 border-transparent text-neutral-600 hover:text-neutral-900"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
