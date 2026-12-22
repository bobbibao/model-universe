import routes from '../../inventory/routes.json' with { type: 'json' };
import { type Method } from '../recording/api-client.ts';
import { type IScenario } from './scenario.interface.ts';

/** An id that no record has: a request that is let through by mistake finds nothing to change. */
const NO_RECORD = '999999999';

/** Every route that turns someone away, called by each visitor it must turn away. */
export const access: IScenario = {
  name: '12-access',
  visitors: ['customer', 'staff'],
  run: async (shop) => {
    for (const route of routes) {
      const method = route.method as Method;
      const path = route.path.replaceAll(/:\w+/g, NO_RECORD).replace('*', 'threads');
      const options = method === 'GET' ? {} : { body: {} };
      if (route.access.includes('agent')) {
        await shop.send('guest', method, path, options);
        await shop.send('guest', method, path, { ...options, headers: { Authorization: 'Bearer wrong' } });
      }
      for (const visitor of ['guest', 'customer', 'staff'] as const)
        if (!route.access.includes(visitor) && !route.access.includes('agent'))
          await shop.send(visitor, method, path, options);
    }
  },
};
