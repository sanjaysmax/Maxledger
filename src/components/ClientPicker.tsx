import { useState } from "react";
import type { EventClient } from "../types";
import { joinClients } from "../services/clientList";
import { MAX_CLIENT_LENGTH, cleanClientName } from "../services/eventClients";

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

  const isOn = (name: string) => selected.some((item) => same(item, name));

  function toggle(name: string) {
    onChange(isOn(name) ? selected.filter((item) => !same(item, name)) : [...selected, name]);
  }

  // A saved client is just ticked. A new one is saved first, then ticked.
  function add() {
    const name = cleanClientName(newName);
    if (!name) return;

    const saved = clients.find((item) => same(item.name, name));
    if (!saved) onCreate(name);

    const pick = saved?.name || name;
    if (!isOn(pick)) onChange([...selected, pick]);
    setNewName("");
  }

  return (
    <div style={{ marginTop: 16 }}>
      <h4>
        Select Clients (optional)
        {selected.length > 0 && (
          <span className="cash-muted"> · {selected.length} selected</span>
        )}
      </h4>

      {fieldName && <input type="hidden" name={fieldName} value={joinClients(selected)} />}

      <div className="cash-form-grid">
        <div className="cash-field">
          <label htmlFor={`${idPrefix}-search`}>Search Clients</label>
          <input id={`${idPrefix}-search`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients"
          />
        </div>

        <div className="cash-field">
          <label htmlFor={`${idPrefix}-new`}>Add Client</label>
          <div className="cash-actions">
            <input id={`${idPrefix}-new`}
              value={newName}
              maxLength={MAX_CLIENT_LENGTH}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder="Client name"
            />
            <button type="button" className="cash-button" onClick={add}>
              Add
            </button>
          </div>
        </div>
      </div>

      <div className="cash-team-list" style={{ marginTop: 12 }}>
        {[...clients]
          .sort((a, b) => a.name.localeCompare(b.name))
          .filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()))
          .map((item) => (
            <div className="cash-team-row" key={item.id}>
              <label style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={isOn(item.name)}
                  onChange={() => toggle(item.name)}
                  style={{ width: "auto", marginRight: 8 }}
                />
                {item.name}
              </label>
            </div>
          ))}

        {clients.length === 0 && <p className="cash-muted">No clients yet. Add one above.</p>}
      </div>
    </div>
  );
}
