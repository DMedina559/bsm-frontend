import { Info } from "lucide-react";
import { PLUGIN_ICONS } from "./iconMap";

export const PluginIcon = ({ name, size = 20, className = "", ariaLabel }) => {
  const LucideIcon =
    typeof name === "string" && Object.hasOwn(PLUGIN_ICONS, name)
      ? PLUGIN_ICONS[name]
      : Info;
  return (
    <LucideIcon
      size={size}
      className={className}
      role={ariaLabel ? "img" : undefined}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
    />
  );
};
