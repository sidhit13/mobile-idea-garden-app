import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

// Small taps you feel in the iPhone app at the moments that matter. On the website they do nothing,
// so a phone browser never buzzes. If the phone can't do haptics, the moment just passes silently.

/** A soft tap when an idea is planted. */
export function tapForPlanting(): void {
  if (Capacitor.isNativePlatform()) {
    Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
  }
}

/** A light tap when an idea is watered, softer than planting. */
export function tapForWatering(): void {
  if (Capacitor.isNativePlatform()) {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
  }
}

/** The phone's "success" buzz when an idea is marked complete. */
export function buzzForCompleting(): void {
  if (Capacitor.isNativePlatform()) {
    Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
  }
}

/** The phone's "warning" buzz when an idea is deleted. */
export function buzzForDeleting(): void {
  if (Capacitor.isNativePlatform()) {
    Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined);
  }
}

/** The success buzz again when Undo brings a deleted idea back, since it's safely restored. */
export function buzzForBringingBack(): void {
  if (Capacitor.isNativePlatform()) {
    Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
  }
}
