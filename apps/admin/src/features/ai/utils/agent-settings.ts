import type { operations } from '@mu/api-client';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type Answer = operations['AdminAgentSettingsController_get_v1']['responses'][200]['content']['application/json'];
type Order = operations['AdminAgentSettingsController_change_v1']['requestBody']['content']['application/json'];
export type SettingChange = Order['change'];
export type SettingKey = SettingChange['key'];
export type ValueOf<TKey extends SettingKey> = Extract<SettingChange, { readonly key: TKey }>['value'];
export type AutonomyModes = ValueOf<'autonomy'>;
export type Capability = keyof AutonomyModes;
export type AutonomyMode = AutonomyModes[Capability];

export const loadSettings = async (): Promise<Answer> => bodyOf(await shopApi.GET('/api/v1/admin/agent/settings'));

export type Targets = NonNullable<Answer['targets']>;
export type Settings = Answer['settings'];

/** The server checks a value before it keeps it, so what comes back has the shape that went in. */
export const settingOf = <TKey extends SettingKey>(
  settings: Settings,
  key: TKey,
): { readonly value: ValueOf<TKey>; readonly version: number } => {
  const found = settings.find((setting) => setting.key === key);
  if (!found) throw new Error(`The server has no setting ${key}.`);
  return { value: found.value as ValueOf<TKey>, version: found.version };
};

/** Why the owner lets a capability act that has not earned it. */
export interface IOverrule {
  readonly reason: string;
  readonly isForced: boolean;
}

export const saveSetting = async (
  change: SettingChange,
  expectedVersion: number,
  { reason, isForced }: IOverrule = { reason: '', isForced: false },
): Promise<void> => {
  assertDone(
    await shopApi.PUT('/api/v1/admin/agent/settings', { body: { change, expectedVersion, reason, isForced } }),
  );
};
