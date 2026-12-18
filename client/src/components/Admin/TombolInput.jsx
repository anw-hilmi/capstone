export default function TombolInput({
  label,
  icon,
  onClick,
  variant = "primary",
  className = "",
}) {
  const variants = {
    primary:
      "bg-brand-primary hover:bg-brand-primary-hover text-white font-bold",
    secondary:
      "bg-white border border-border-main hover:bg-surface-card text-slate-700 font-semibold",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow-2xs transition cursor-pointer ${variants[variant]} ${className}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
