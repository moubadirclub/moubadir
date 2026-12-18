"use client";

export default function AnimatedButton({ children, disabled, className = "", type = "button", onClick }) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-disabled={disabled ? "true" : undefined}
      onClick={onClick}
      className={`animated-button ${disabled ? "is-disabled" : ""} ${className}`}
    >
      <span>{children}</span>
    </button>
  );
}
