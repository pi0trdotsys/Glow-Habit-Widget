// "Szpila: odhacz" - the Quick Settings tile (QuickTileService.java): asks the system to add it.
import { Capacitor, registerPlugin } from "@capacitor/core";

export type AddTileResult = "added" | "already" | "dismissed" | "unsupported";

const Native = registerPlugin<{ addQsTile(): Promise<{ result: AddTileResult }> }>("HabitWidget");

/** Android 13+ shows a system dialog; older phones: "unsupported" (add it from the shade's edit mode). */
export async function addQuickTile(): Promise<AddTileResult> {
  if (!Capacitor.isNativePlatform()) return "unsupported";
  try {
    return (await Native.addQsTile()).result;
  } catch {
    return "unsupported";
  }
}
