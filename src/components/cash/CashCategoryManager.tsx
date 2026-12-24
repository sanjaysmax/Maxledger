import { useState } from "react";
import { Tag } from "lucide-react";
import EmojiPicker from "../shared/EmojiPicker";
import EmptyState from "../shared/EmptyState";
import { MAX_CATEGORY_LENGTH } from "../../services/cash/eventCategories";
import type { EventCategory } from "../../types";

interface Props {
  categories: EventCategory[];
  /** Events per category, keyed by the lower-case category name. */
  counts: Map<string, number>;
  /** Shows a category name with its emoji. */
  labelFor: (name: string) => string;
  /** Each returns true when the change was saved, false when it was refused. */
  onAdd: (name: string, emoji: string) => boolean;
  onRename: (id: string, name: string, emoji: string) => boolean;
  onDelete: (id: string) => void;
}

/** Category Management section of Cash Distribution. */
export default function CashCategoryManager({
  categories,
  counts,
  labelFor,
  onAdd,
  onRename,
  onDelete
}: Props) {
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmoji, setEditEmoji] = useState("");

  function add() {
    if (!onAdd(newName, newEmoji)) return;
    setNewName("");
    setNewEmoji("");
  }

  function save(id: string) {
    if (!onRename(id, editName, editEmoji)) return;
    setEditingId(null);
    setEditName("");
    setEditEmoji("");
  }

  return (
    <section
      className="cash-section"
      id="cash-categories"
      aria-labelledby="cash-categories-title"
    >
      <h3 id="cash-categories-title">Category Management</h3>

      <div className="cash-field" style={{ marginBottom: 12 }}>
        <label htmlFor="cash-new-category">Add Category</label>
        <div className="cash-actions">
          <input
            id="cash-new-category"
            value={newName}
            maxLength={MAX_CATEGORY_LENGTH}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") add();
            }}
            placeholder="e.g. Birthday"
          />
          <button className="cash-button cash-button-primary" onClick={add}>
            Add
          </button>
        </div>

        <EmojiPicker value={newEmoji} onChange={setNewEmoji} label="Emoji (optional)" />
      </div>

      <div className="cash-field" style={{ marginBottom: 12 }}>
        <label htmlFor="cash-search-categories">Search Categories</label>
        <input
          id="cash-search-categories"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search categories"
        />
      </div>

      <div className="cash-team-list">
        {[...categories]
          .sort((a, b) => a.name.localeCompare(b.name))
          .filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()))
          .map(item => {
            const used = counts.get(item.name.toLowerCase()) || 0;

            return (
              <div className="cash-team-row" key={item.id}>
                {editingId === item.id ? (
                  <>
                    <input
                      aria-label="Category name"
                      value={editName}
                      maxLength={MAX_CATEGORY_LENGTH}
                      onChange={e => setEditName(e.target.value)}
                    />
                    <EmojiPicker
                      value={editEmoji}
                      onChange={setEditEmoji}
                      label="Emoji"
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
                      {labelFor(item.name)}{" "}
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
                          setEditEmoji(item.emoji || "");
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

        {categories.length === 0 && (
          <EmptyState
            compact
            icon={<Tag size={18} strokeWidth={1.5} />}
            title="No categories yet"
            hint="Add categories to group your events."
          />
        )}
      </div>
    </section>
  );
}
