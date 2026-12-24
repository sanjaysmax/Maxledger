import { useState } from "react";
import { Users } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import { MAX_CLIENT_LENGTH } from "../../services/cash/eventClients";
import type { EventClient } from "../../types";

interface Props {
  clients: EventClient[];
  /** Events per client, keyed by the lower-case client name. */
  counts: Map<string, number>;
  /** Each returns true when the change was saved, false when it was refused. */
  onAdd: (name: string) => boolean;
  onRename: (id: string, name: string) => boolean;
  onDelete: (id: string) => void;
}

/** Client Management section of Cash Distribution. */
export default function CashClientManager({
  clients,
  counts,
  onAdd,
  onRename,
  onDelete
}: Props) {
  const [newName, setNewName] = useState("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  function add() {
    if (onAdd(newName)) setNewName("");
  }

  function save(id: string) {
    if (!onRename(id, editName)) return;
    setEditingId(null);
    setEditName("");
  }

  return (
    <section
      className="cash-section"
      id="cash-clients"
      aria-labelledby="cash-clients-title"
    >
      <h3 id="cash-clients-title">Client Management</h3>

      <div className="cash-field" style={{ marginBottom: 12 }}>
        <label htmlFor="cash-new-client">Add Client</label>
        <div className="cash-actions">
          <input
            id="cash-new-client"
            value={newName}
            maxLength={MAX_CLIENT_LENGTH}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") add();
            }}
            placeholder="e.g. Thejas Anna"
          />
          <button className="cash-button cash-button-primary" onClick={add}>
            Add
          </button>
        </div>
      </div>

      <div className="cash-field" style={{ marginBottom: 12 }}>
        <label htmlFor="cash-search-clients">Search Clients</label>
        <input
          id="cash-search-clients"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search clients"
        />
      </div>

      <div className="cash-team-list">
        {[...clients]
          .sort((a, b) => a.name.localeCompare(b.name))
          .filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()))
          .map(item => {
            const used = counts.get(item.name.toLowerCase()) || 0;

            return (
              <div className="cash-team-row" key={item.id}>
                {editingId === item.id ? (
                  <>
                    <input
                      aria-label="Client name"
                      value={editName}
                      maxLength={MAX_CLIENT_LENGTH}
                      onChange={e => setEditName(e.target.value)}
                    />
                    <div className="cash-actions">
                      <button
                        className="cash-button cash-button-primary"
                        onClick={() => save(item.id)}
                      >
                        Save
                      </button>
                      <button className="cash-button" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <strong>
                      {item.name}{" "}
                      <span className="cash-muted">
                        ({used} event{used === 1 ? "" : "s"})
                      </span>
                    </strong>
                    <div className="cash-actions">
                      <button
                        className="cash-button cash-button-small"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditName(item.name);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="cash-button cash-button-small cash-button-danger"
                        onClick={() => onDelete(item.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

        {clients.length === 0 && (
          <EmptyState
            compact
            icon={<Users size={18} strokeWidth={1.5} />}
            title="No clients yet"
            hint="Add the people who send or book your events."
          />
        )}
      </div>
    </section>
  );
}
