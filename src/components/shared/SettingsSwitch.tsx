interface Props {
  checked: boolean;
  disabled?: boolean;
  /** Id of the visible row title, so the switch is read out by name. */
  labelId: string;
  onToggle: () => void;
}

/** On/off switch for a Settings row. The position shows the state. */
export default function SettingsSwitch({ checked, disabled, labelId, onToggle }: Props) {
  return (
    <button
      type="button"
      role="switch"
      className="st9-switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      disabled={disabled}
      onClick={onToggle}
    >
      <span aria-hidden="true" />
    </button>
  );
}
