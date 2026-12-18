import { Icon } from "./Icon";

/** Text wordmark placeholder — final logo undecided; swap here only. */
export function Wordmark() {
  return (
    <div className="wordmark">
      <div className="wordmark-tile">
        <Icon name="stethoscope" />
      </div>
      <div className="wordmark-text">
        <b>CME</b>
        <span>Pakistan</span>
      </div>
    </div>
  );
}
