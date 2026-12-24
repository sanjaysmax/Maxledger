import { useState } from "react";
import type { EventClient } from "../../types";
import { joinClients } from "../../services/cash/clientList";
import { MAX_CLIENT_LENGTH, cleanClientName } from "../../services/cash/eventClients";

interface Props {
  /** Every saved client. */
  clients: EventClient[];
  /** Names ticked now. */
  selected: string[];
  onChange: (names: string[]) => void;
  /** Saves a client that is not in the list yet. */
  onCreate: (name: string) => void;
  /** Gives a form field of this name that holds the ticked clients, for forms read with FormData. */
  fieldName?: string;
  /** Makes element ids unique when two pickers are on one page. */
  idPrefix: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Tick one or more clients, search them, or add a new one. Looks like the team member list. */
export default function ClientPicker({
  clients,
  selected,
  onChange,
  onCreate,
  fieldName,
  idPrefix
}: Props) {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");

  const isOn = (name: string) => selected.some(item => same(item, name));

  function toggle(name: string) {
    onChange(
      isOn(name) ? selected.filter(item => !same(item, name)) : [...selected, name]
    );
  }

  // A saved client is just ticked. A new one is saved first, then ticked.
  function add() {
    const name = cleanClientName(newName);
    if (!name) return;

    const saved = clients.find(item => same(item.name, name));
    if (!saved) onCreate(name);

    const pick = saved?.name || name;
    if (!isOn(pick)) onChange([...selected, pick]);
    setNewName("");
  }

  const shown = [...clients]
    .sort((x, y) => x.name.localeCompare(y.name))
    .filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="client-picker" role="group" aria-label="Clients">
      <div className="cp-head">
        <span className="cp-title">Clients (optional)</span>
        {selected.length > 0 && (
          <span className="cp-count">{selected.length} selected</span>
        )}
      </div>

      {fieldName && (
        <input type="hidden" name={fieldName} value={joinClients(selected)} />
      )}

      {selected.length > 0 && (
        <div className="cp-chips">
          {selected.map(name => (
            <button
              key={name}
              type="button"
              className="cp-chip"
              aria-label={`Remove ${name}`}
              onClick={() => toggle(name)}
            >
              {name}
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      <div className="cp-add">
        <input
          id={`${idPrefix}-new`}
          aria-label="New client name"
          value={newName}
          maxLength={MAX_CLIENT_LENGTH}
          autoComplete="off"
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Add a new client"
        />
        <button type="button" onClick={add} disabled={!cleanClientName(newName)}>
          Add
        </button>
      </div>

      {clients.length > 5 && (
        <input
          id={`${idPrefix}-search`}
          className="cp-search"
          aria-label="Search clients"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search clients"
        />
      )}

      <div className="cp-list">
        {shown.map(item => (
          <label className={`cp-row${isOn(item.name) ? " cp-row-on" : ""}`} key={item.id}>
            <input
              type="checkbox"
              checked={isOn(item.name)}
              onChange={() => toggle(item.name)}
            />
            <span>{item.name}</span>
          </label>
        ))}

        {clients.length === 0 && (
          <p className="cp-empty">No clients yet. Add one above.</p>
        )}
        {clients.length > 0 && shown.length === 0 && (
          <p className="cp-empty">No match.</p>
        )}
      </div>
    </div>
  );
}
