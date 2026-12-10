import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import styles from './TagChips.module.css';

export type TagChip = { id: number; name: string };

// Read-only chips, or removable ones when onRemove is given.
export function TagChips({
  tags,
  onRemove,
  disabled
}: {
  tags: TagChip[];
  onRemove?: (tag: TagChip) => void;
  disabled?: boolean;
}) {
  if (tags.length === 0) {
    return null;
  }
  return (
    <ul className={styles.chips}>
      {tags.map((tag) => (
        <li key={tag.id} className={styles.chip}>
          {tag.name}
          {onRemove && (
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove tag ${tag.name}`}
              disabled={disabled}
              onClick={() => onRemove(tag)}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
