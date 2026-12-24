import { useState } from "react";
import { Users } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import type { TeamMember } from "../../types";

interface Props {
  teamMembers: TeamMember[];
  /** The search text is shared with the event form, so the screen owns it. */
  search: string;
  onSearchChange: (value: string) => void;
  /** Returns true when the new name was saved, false when it was refused. */
  onRename: (id: string, name: string) => boolean;
  onDelete: (id: string) => void;
}

/** Team Management section of Cash Distribution. */
export default function CashTeamManager({
  teamMembers,
  search,
  onSearchChange,
  onRename,
  onDelete
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  function save(id: string) {
    if (!onRename(id, editName)) return;
    setEditingId(null);
    setEditName("");
  }

  return (
    <section className="cash-section" id="cash-team" aria-labelledby="cash-team-title">
      <h3 id="cash-team-title">Team Management</h3>

      <div className="cash-field" style={{ marginBottom: 12 }}>
        <label htmlFor="cash-search-team-members">Search Team Members</label>
        <input
          id="cash-search-team-members"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          placeholder="Search members"
        />
      </div>

      <div className="cash-team-list">
        {teamMembers
          .filter(member => member.name.toLowerCase().includes(search.toLowerCase()))
          .map(member => (
            <div className="cash-team-row" key={member.id}>
              {editingId === member.id ? (
                <>
                  <input
                    aria-label="Team member name"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                  />
                  <div className="cash-actions">
                    <button
                      className="cash-button cash-button-primary"
                      onClick={() => save(member.id)}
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
                  <strong>{member.name}</strong>
                  <div className="cash-actions">
                    <button
                      className="cash-button cash-button-small"
                      onClick={() => {
                        setEditingId(member.id);
                        setEditName(member.name);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="cash-button cash-button-small cash-button-danger"
                      onClick={() => onDelete(member.id)}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

        {teamMembers.length === 0 && (
          <EmptyState
            compact
            icon={<Users size={18} strokeWidth={1.5} />}
            title="No team members yet"
            hint="Add the people you share event money with."
          />
        )}
      </div>
    </section>
  );
}
