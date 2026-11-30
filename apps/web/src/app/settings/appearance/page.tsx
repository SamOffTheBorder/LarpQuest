import { requireUser } from '@/lib/auth';
import { getServerAppearancePrefs } from '@/lib/appearance/get-preferences';
import { DEFAULT_APPEARANCE } from '@/lib/appearance/types';
import { getServerTurnPrefs } from '@/lib/turn-prefs/get-preferences';
import { AppearancePanel } from '@/app/settings/appearance/appearance-panel';
import { LookPicker } from '@/components/looks/look-picker';
import { TurnPrefsPanel } from '@/app/settings/appearance/turn-prefs-panel';

export default async function AppearanceSettingsPage() {
  await requireUser();
  const [prefs, turnPrefs] = await Promise.all([
    getServerAppearancePrefs(),
    getServerTurnPrefs(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div>
        <h1 className="font-heading text-xl font-semibold sm:text-2xl">Appearance</h1>
        <p className="text-sm text-muted-foreground">
          Choose a theme, accent color, font pairing, text size, or a mobile layout preview.
          Changes apply instantly and follow you across devices.
        </p>
      </div>
      <AppearancePanel initialPrefs={prefs ?? DEFAULT_APPEARANCE} />
      <LookPicker />
      <TurnPrefsPanel initial={turnPrefs.characterActionLabel} />
    </main>
  );
}
