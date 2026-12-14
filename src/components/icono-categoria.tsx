import { createElement } from "react";
import {
  Backpack,
  BatteryMedium,
  Box,
  Cable,
  Camera,
  Headphones,
  Lightbulb,
  MemoryStick,
  Mic,
  Monitor,
  PlugZap,
  SatelliteDish,
  Smartphone,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

/** Ícono según el prefijo del SKU. Lo que no se reconoce va con una caja. */
const ICONOS: [RegExp, LucideIcon][] = [
  [/^CAM/, Camera],
  [/^MIC/, Mic],
  [/^MEM/, MemoryStick],
  [/^(BAT|PIL|UPS)/, BatteryMedium],
  [/^(CAR|C16V|C20012V)/, PlugZap],
  [/^LUZ/, Lightbulb],
  [/^AUR/, Headphones],
  [/^MON/, Monitor],
  [/^CEL/, Smartphone],
  [/^(SDI|USBC|DTAP)/, Cable],
  [/^STAR/, SatelliteDish],
  [/^(MOCH|MORR)/, Backpack],
];

export function iconoCategoria(prefijo: string): LucideIcon {
  return ICONOS.find(([re]) => re.test(prefijo))?.[1] ?? Box;
}

/** El ícono de la categoría como componente. */
export function IconoCategoria({ prefijo, ...props }: { prefijo: string } & LucideProps) {
  return createElement(iconoCategoria(prefijo), props);
}
