import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction
} from "react";
import { createPortal } from "react-dom";
import { useBackClose } from "../hooks/useBackClose";
import { isReducedMotion } from "../services/motionPref";
import { SHEET_OUT_MS } from "../services/motionTimings";
import ClientPicker from "./ClientPicker";
import EmptyState from "./EmptyState";
import { CUSTOM_OPTION, MAX_CATEGORY_LENGTH } from "../services/eventCategories";
import type { SplitMode } from "../services/cashEventEdits";
import type { EventClient, TeamMember } from "../types";
import { Users, X } from "lucide-react";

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
 * The Create / Edit Event form of Cash Distribution, shown as a bottom sheet
 * (the same as Edit payment on the Pending tab).
 * The screen owns every value and passes setters and handlers in; the sheet
 * itself only keeps its exit animation. `onCancel` runs once the sheet has closed.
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

  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const sheetRef = useRef<HTMLFormElement>(null);
  // True once the person changes anything: a tap on the dim area then keeps the sheet open.
  const dirty = useRef(false);

  function close() {
    if (closeTimer.current !== undefined) return;

    dirty.current = false;

    const finish = () => {
      closeTimer.current = undefined;
      onCancel();
    };

    if (isReducedMotion()) {
      finish();
      return;
    }

    setClosing(true);
    closeTimer.current = window.setTimeout(finish, SHEET_OUT_MS);
  }

  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  // While open: focus moves in, the page behind does not scroll, Escape closes,
  // Tab stays inside, and focus returns to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    sheetRef.current?.querySelector<HTMLInputElement>("#cash-event-name")?.focus({
      preventScroll: true
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRef.current();
        return;
      }

      const sheet = sheetRef.current;

      if (event.key !== "Tab" || !sheet) return;

      const focusable = Array.from(
        sheet.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)"
        )
      );

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === sheet)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;

      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    };
  }, []);

  // The phone's Back button closes the sheet.
  useBackClose(true, close);

  return createPortal(
    <div className="mx-sheet-layer" data-closing={closing ? "true" : undefined}>
      <div
        className="mx-scrim"
        aria-hidden="true"
        onClick={() => {
          if (dirty.current) sheetRef.current?.focus({ preventScroll: true });
          else close();
        }}
      />

      <form
        ref={sheetRef}
        id="cash-event-form"
        className="mx-sheet mx-form-sheet cx-event-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-event-form-title"
        tabIndex={-1}
        noValidate
        onSubmit={onSave}
        onChangeCapture={() => {
          dirty.current = true;
        }}
      >
        <span className="mx-sheet__handle" aria-hidden="true" />

        <div className="form-heading">
          <div>
            <h3 id="cash-event-form-title" className="mx-sheet__title">
              {editingId ? "Edit event" : "Create event"}
            </h3>
            {editingId && eventName && <p className="cx-pay-sub">{eventName}</p>}
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="cx-sheet-grid">
          <div className="mx-field cx-full">
            <label htmlFor="cash-event-name">Event Name</label>
            <input
              id="cash-event-name"
              value={eventName}
              onChange={e => setEventName(e.target.value)}
              placeholder="e.g. Wedding reception"
              autoComplete="off"
            />
          </div>

          <div className="mx-field">
            <label htmlFor="cash-event-date">Event Date</label>
            <input
              id="cash-event-date"
              type="date"
              value={eventDate}
              onChange={e => setEventDate(e.target.value)}
            />
          </div>

          <div className="mx-field">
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

          <div className="mx-field cx-full">
            <label htmlFor="cash-event-location">Location (optional)</label>
            <input
              id="cash-event-location"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Grand Hall"
              autoComplete="off"
            />
          </div>

          <div className="mx-field cx-full">
            <ClientPicker
              idPrefix="cash-event-client"
              clients={eventClients}
              selected={selectedClients}
              onChange={setSelectedClients}
              onCreate={onCreateClient}
            />
          </div>

          <div className="mx-field">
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
            <div className="mx-field">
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

          <div className="mx-field">
            <label htmlFor="cash-event-in-time">In Time (optional)</label>
            <input
              id="cash-event-in-time"
              type="time"
              value={inTime}
              onChange={e => setInTime(e.target.value)}
            />
          </div>

          <div className="mx-field">
            <label htmlFor="cash-event-out-time">Out Time (optional)</label>
            <input
              id="cash-event-out-time"
              type="time"
              value={outTime}
              onChange={e => setOutTime(e.target.value)}
            />
          </div>

          <div className="mx-field cx-full">
            <label htmlFor="cash-event-notes">Notes (optional)</label>
            <textarea
              id="cash-event-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Anything to remember about this event"
            />
          </div>
        </div>

        <h4 className="cx-sheet-sub-title">Allocation Method</h4>

        <div className="cx-sheet-grid">
          <div className="mx-field">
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
            <div className="mx-field">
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
            <div className="mx-field">
              <label htmlFor="cash-event-custom-total">Optional Total (₹)</label>
              <input
                id="cash-event-custom-total"
                readOnly
                value={String(customTotal)}
                aria-describedby="cash-event-custom-total-hint"
              />
              <span id="cash-event-custom-total-hint" className="form-hint">
                Adds up the amounts below.
              </span>
            </div>
          )}
        </div>

        <h4 className="cx-sheet-sub-title">Select Team Members</h4>

        <div className="cx-sheet-grid">
          <div className="mx-field">
            <label htmlFor="cash-search-members">Search Members</label>
            <input
              id="cash-search-members"
              value={memberSearch}
              onChange={e => setMemberSearch(e.target.value)}
              placeholder="Search members"
              autoComplete="off"
            />
          </div>

          <div className="mx-field client-picker">
            <label htmlFor="cash-new-member">Add Team Member</label>
            <div className="cp-add">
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
              <button type="button" onClick={onAddTeamMember}>
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="client-picker cx-team-picker">
          <div className="cp-list">
            {shownMembers.map(member => {
              const isOn = selected.includes(member.id);

              return (
                <div className="cx-team-item" key={member.id}>
                  <label className={`cp-row${isOn ? " cp-row-on" : ""}`}>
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
              <p className="cp-empty">No match.</p>
            )}
          </div>
        </div>

        <div className="cx-pay-actions">
          <button type="button" className="cx-pay-cancel" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="submit-button">
            Save event
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
