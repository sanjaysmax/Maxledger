import { memo } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { Category } from "../../types";
import type { CategoryRowModel } from "../../services/categories/categoryList";

interface Props {
  row: CategoryRowModel;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}

/** One category. Memoised: it only redraws when its own figures change. */
const CategoryRow = memo(function CategoryRow({ row, onEdit, onDelete }: Props) {
  const { category, parentName, kidCount, own, used, emoji } = row;

  return (
    <li
      className={`cm-row mx-row${parentName ? " cm-row--sub" : ""}${kidCount ? " cm-row--parent" : ""}`}
    >
      <span className="cm-lead" aria-hidden="true">
        {emoji ? (
          <span className="emoji-badge">{emoji}</span>
        ) : (
          <span className="cm-dot" style={{ background: category.color || "#91A86B" }} />
        )}
      </span>
      <div className="cm-info">
        <strong>{category.name}</strong>
        {parentName ? (
          <span className="cm-sr">Sub category of {parentName}. </span>
        ) : null}
        <span className={used === 0 ? "cm-unused" : undefined}>
          {used === 0 ? "Not used yet" : `${used} transaction${used === 1 ? "" : "s"}`}
          {kidCount ? ` · ${kidCount} sub categor${kidCount === 1 ? "y" : "ies"}` : ""}
        </span>
        {kidCount && own > 0 ? (
          <span className="cm-sub-line">
            {own} older entr{own === 1 ? "y" : "ies"} kept on this heading
          </span>
        ) : null}
        {category.subCategories?.length ? (
          <span className="cm-sub-line">{category.subCategories.join(" · ")}</span>
        ) : null}
      </div>
      <div className="cm-actions">
        <button
          type="button"
          onClick={() => onEdit(category)}
          aria-label={`Edit ${category.name}`}
        >
          <Pencil size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="cm-danger"
          onClick={() => onDelete(category)}
          aria-label={`Delete ${category.name}`}
        >
          <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
});

export default CategoryRow;
