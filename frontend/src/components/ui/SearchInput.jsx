import React from "react";
import { Search, X } from "lucide-react";

export default function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel = "Search",
  clearLabel = "Clear search",
  id,
  className = "",
  disabled = false,
  autoFocus = false,
}) {
  return (
    <div className={`ui-search-input${className ? ` ${className}` : ""}`}>
      <Search className="ui-search-icon" size={16} aria-hidden="true" />
      <input
        id={id}
        type="search"
        className="form-input ui-search-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        autoFocus={autoFocus}
      />
      {value && !disabled && (
        <button
          type="button"
          className="ui-search-clear"
          onClick={() => onChange("")}
          aria-label={clearLabel}
          title={clearLabel}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
