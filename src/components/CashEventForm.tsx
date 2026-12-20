import type { Dispatch, FormEvent, SetStateAction } from "react";
import ClientPicker from "./ClientPicker";
import EmptyState from "./EmptyState";
import { CUSTOM_OPTION, MAX_CATEGORY_LENGTH } from "../services/eventCategories";
import type { SplitMode } from "../services/cashEventEdits";
import type { EventClient, TeamMember } from "../types";
import { Users } from "lucide-react";

interface Props {
  /** The id of the event being edited, or null for a new one. */
  editingId: string | null;

  eventName: string;
  setEventName: (value: string) => void;
  eventDate: string;
  setEventDate: (value: string) => void;
  expectedDate: string;
  setExpectedDate: (value: string) => void;
  location: string;
  setLocation: (value: string) => void;

  category: string;
  setCategory: (value: string) => void;
  customCategory: string;
  setCustomCategory: (value: string) => void;
  categoryChoices: string[];
  /** The category name with its emoji, for the dropdown. */
  categoryLabel: (name: string) => string;

  inTime: string;
  setInTime: (value: string) => void;
  outTime: string;
  setOutTime: (value: string) => void;
  notes: string;
  setNotes: (value: string) => void;

  split: SplitMode;
  setSplit: (value: SplitMode) => void;
  total: string;
  setTotal: (value: string) => void;
  /** In Custom Amount mode the total is the sum of the member amounts. */
  customTotal: number;

  eventClients: EventClient[];
  selectedClients: string[];
  setSelectedClients: (names: string[]) => void;
  onCreateClient: (name: string) => void;

  teamMembers: TeamMember[];
  selected: string[];
  amounts: Record<string, string>;
  setAmounts: Dispatch<SetStateAction<Record<string, string>>>;
  memberSearch: string;
  setMemberSearch: (value: string) => void;
  newMemberName: string;
  setNewMemberName: (value: string) => void;
  onAddTeamMember: () => void;
  onToggleMember: (id: string) => void;

  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

/**
 * The Create / Edit Event form of Cash Distribution.
 * It keeps no state: the screen owns every value and passes setters and handlers in.
 */
export default function CashEventForm({
  editingId,
  eventName,
  setEventName,
  eventDate,
  setEventDate,
  expectedDate,
  setExpectedDate,
  location,
  setLocation,
  category,
  setCategory,
  customCategory,
  setCustomCategory,
  categoryChoices,
  categoryLabel,
  inTime,
  setInTime,
  outTime,
  setOutTime,
  notes,
  setNotes,
  split,
  setSplit,
  total,
  setTotal,
  customTotal,
  eventClients,
  selectedClients,
  setSelectedClients,
  onCreateClient,
  teamMembers,
  selected,
  amounts,
  setAmounts,
  memberSearch,
  setMemberSearch,
  newMemberName,
  setNewMemberName,
  onAddTeamMember,
  onToggleMember,
  onSave,
  onCancel
}: Props) {
  const shownMembers = teamMembers.filter(member =>
    member.name.toLowerCase().includes(memberSearch.toLowerCase())
  );

  return (
    <section
      className="cash-section"
      id="cash-event-form"
      aria-labelledby="cash-event-form-title"
    >
      <h3 id="cash-event-form-title">{editingId ? "Edit Event" : "Create Event"}</h3>

      <form className="cash-form" onSubmit={onSave} noValidate>
        <div className="cash-form-grid">
          <div className="cash-field cash-field-full">
            <label htmlFor="cash-event-name">Event Name</label>
            <input
              id="cash-event-name"
              value={eventName}
              onChange={e => setEventName(e.target.value)}
              placeholder="e.g. Wedding reception"
              autoComplete="off"
            />
          </div>

          <div className="cash-field">
            <label htmlFor="cash-event-date">Event Date</label>
            <input
              id="cash-event-date"
              type="date"
              value={eventDate}
              onChange={e => setEventDate(e.target.value)}
            />
          </div>

          <div className="cash-field">
            <label htmlFor="cash-event-expected-date">
              Expected Payment Date (optional)
            </label>
            <input
              id="cash-event-expected-date"
              type="date"
              value={expectedDate}
              onChange={e => setExpectedDate(e.target.value)}
            />
          </div>

          <div className="cash-field cash-field-full">
            <label htmlFor="cash-event-location">Location (optional)</label>
            <input
              id="cash-event-location"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Grand Hall"
              autoComplete="off"
            />
          </div>

          <div className="cash-field cash-field-full">
            <ClientPicker
              idPrefix="cash-event-client"
              clients={eventClients}
              selected={selectedClients}
              onChange={setSelectedClients}
              onCreate={onCreateClient}
            />
          </div>

          <div className="cash-field">
            <label htmlFor="cash-event-category">Category (optional)</label>
            <select
              id="cash-event-category"
              value={category}
              onChange={e => setCategory(e.target.value)}
            >
              <option value="">No category</option>
              {categoryChoices.map(name => (
                <option key={name} value={name}>
                  {categoryLabel(name)}
                </option>
              ))}
              <option value={CUSTOM_OPTION}>+ Custom category…</option>
            </select>
          </div>

          {category === CUSTOM_OPTION && (
            <div className="cash-field">
              <label htmlFor="cash-event-custom-category">Custom category name</label>
              <input
                id="cash-event-custom-category"
                value={customCategory}
                maxLength={MAX_CATEGORY_LENGTH}
                onChange={e => setCustomCategory(e.target.value)}
                placeholder="e.g. Corporate"
                autoComplete="off"
                autoFocus
              />
            </div>
          )}

          <div className="cash-field">
            <label htmlFor="cash-event-in-time">In Time (optional)</label>
            <input
              id="cash-event-in-time"
              type="time"
              value={inTime}
              onChange={e => setInTime(e.target.value)}
            />
          </div>

          <div className="cash-field">
            <label htmlFor="cash-event-out-time">Out Time (optional)</label>
            <input
              id="cash-event-out-time"
              type="time"
              value={outTime}
              onChange={e => setOutTime(e.target.value)}
            />
          </div>

          <div className="cash-field cash-field-full">
            <label htmlFor="cash-event-notes">Notes (optional)</label>
            <textarea
              id="cash-event-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Anything to remember about this event"
            />
          </div>
        </div>

        <h4>Allocation Method</h4>

        <div className="cash-form-grid">
          <div className="cash-field">
            <label htmlFor="cash-event-split">Allocation Method</label>
            <select
              id="cash-event-split"
              value={split}
              onChange={e => setSplit(e.target.value === "custom" ? "custom" : "equal")}
            >
              <option value="equal">Equal Split</option>
              <option value="custom">Custom Amount</option>
            </select>
          </div>

          {split === "equal" ? (
            <div className="cash-field">
              <label htmlFor="cash-event-total">Total Amount (₹)</label>
              <input
                id="cash-event-total"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={total}
                onChange={e => setTotal(e.target.value)}
                placeholder="0.00"
              />
            </div>
          ) : (
            <div className="cash-field">
              <label htmlFor="cash-event-custom-total">Optional Total (₹)</label>
              <input
                id="cash-event-custom-total"
                readOnly
                value={String(customTotal)}
                aria-describedby="cash-event-custom-total-hint"
              />
              <span id="cash-event-custom-total-hint" className="cash-event-meta">
                Adds up the amounts below.
              </span>
            </div>
          )}
        </div>

        <h4>Select Team Members</h4>

        <div className="cash-form-grid">
          <div className="cash-field">
            <label htmlFor="cash-search-members">Search Members</label>
            <input
              id="cash-search-members"
              value={memberSearch}
              onChange={e => setMemberSearch(e.target.value)}
              placeholder="Search members"
              autoComplete="off"
            />
          </div>

          <div className="cash-field">
            <label htmlFor="cash-new-member">Add Team Member</label>
            <div className="cash-actions">
              <input
                id="cash-new-member"
                value={newMemberName}
                onChange={e => setNewMemberName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onAddTeamMember();
                  }
                }}
                placeholder="Member name"
                autoComplete="off"
              />
              <button
                type="button"
                className="cash-button cash-button-primary"
                onClick={onAddTeamMember}
              >
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="cash-team-list">
          {shownMembers.map(member => {
            const isOn = selected.includes(member.id);

            return (
              <div className="cash-team-row" key={member.id}>
                <label className="cash-check">
                  <input
                    type="checkbox"
                    checked={isOn}
                    onChange={() => onToggleMember(member.id)}
                  />
                  <span>{member.name}</span>
                </label>

                {split === "custom" && isOn && (
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    aria-label={`Allocation for ${member.name}`}
                    value={amounts[member.id] ?? ""}
                    onChange={e => {
                      const value = e.target.value;
                      setAmounts(previous => ({ ...previous, [member.id]: value }));
                    }}
                    placeholder="Allocation ₹"
                  />
                )}
              </div>
            );
          })}

          {teamMembers.length === 0 && (
            <EmptyState
              compact
              icon={<Users size={18} strokeWidth={1.5} />}
              title="No team members yet"
              hint="Add the people you share event money with."
            />
          )}

          {teamMembers.length > 0 && shownMembers.length === 0 && (
            <p className="cash-event-meta">No match.</p>
          )}
        </div>

        <div className="cash-actions">
          <button type="submit" className="cash-button cash-button-primary">
            Save Event
          </button>
          <button type="button" className="cash-button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
