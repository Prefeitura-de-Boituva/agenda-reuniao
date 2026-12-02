import React from "react";
import { Tabs, TabItem } from "@/components/ui";
import { ROOM_COLORS } from "@/lib/room-colors";
import { ROOMS } from "@/lib/rooms";

/** Mapeia o nome da sala (ex.: "Sala Verde") para o id usado nas cores. */
const SALA_TO_ID: Record<string, string> = Object.fromEntries(
  ROOMS.map((room) => [room.name, room.id])
);


/**
 * Props for SalaTabs component.
 */
interface SalaTabsProps {
/** Current selected sala (e.g., "Sala Verde"). */
  selectedSala?: string;
  /** Callback when a sala is selected. */
  onSelect: (sala: string) => void;
  /** Optional className for container styling */
  className?: string;
}

/**
 * SalaTabs – wrapper around generic Tabs with the UI-accessible rooms.
 * This component is fully controlled by its parent: the parent supplies
 * `selectedSala` (default first accessible room) and receives updates via
 * `onSelect`. The active tab underline/text color follows the room's
 * design-system color.
 * Sala pausada fora de `ROOMS` (ver rooms.ts) fica automaticamente fora das abas.
 */
export const SalaTabs: React.FC<SalaTabsProps> = ({ selectedSala = ROOMS[0].name, onSelect, className }) => {
    const tabs: TabItem[] = ROOMS.map((room) => ({ label: room.name, value: room.name }));

  const colorId = SALA_TO_ID[selectedSala] ?? ROOMS[0].id;
  const color = ROOM_COLORS[colorId] ?? ROOM_COLORS[ROOMS[0].id];

  return (
    <div className={className}>
      <Tabs
        tabs={tabs}
        activeTab={selectedSala}
        onChange={onSelect}
        activeTabClassName={`border-b-2 ${color.border} ${color.label}`}
      />
    </div>
  );
};

export default SalaTabs;

