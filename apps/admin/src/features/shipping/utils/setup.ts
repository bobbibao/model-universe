import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type DeliverySetup =
  operations['DeliverySetupController_setup_v1']['responses'][200]['content']['application/json'];
export type Packing = DeliverySetup['packing'];
export type Carton = DeliverySetup['cartons'][number];
type BodyOf<TName extends keyof operations> = operations[TName] extends {
  requestBody: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;
export type OriginRequest = BodyOf<'DeliverySetupController_saveOrigin_v1'>;

const SETUP = '/api/v1/admin/shipping';

export const loadSetup = async (): Promise<DeliverySetup> => bodyOf(await shopApi.GET(`${SETUP}/setup`));

export const saveOrigin = async (body: OriginRequest): Promise<void> => {
  bodyOf(await shopApi.PUT(`${SETUP}/origin`, { body }));
};
export const saveShowroom = async (body: BodyOf<'DeliverySetupController_saveShowroom_v1'>): Promise<void> => {
  bodyOf(await shopApi.PUT(`${SETUP}/showroom`, { body }));
};
export const savePacking = async (body: BodyOf<'DeliverySetupController_savePacking_v1'>): Promise<void> => {
  bodyOf(await shopApi.PUT(`${SETUP}/packing`, { body }));
};
export const saveCarton = async (body: Carton): Promise<void> => {
  bodyOf(await shopApi.PUT(`${SETUP}/cartons`, { body }));
};
export const registerWebhook = async (): Promise<void> => {
  bodyOf(await shopApi.POST(`${SETUP}/webhook`));
};
