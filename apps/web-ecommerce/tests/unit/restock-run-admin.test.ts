import CustomerNotificationController from '../../src/app/api/CustomerNotification.Controller';

const response = () => {
  const res: { statusCode?: number; body?: unknown; status: jest.Mock; json: jest.Mock } = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json.mockImplementation((body: unknown) => {
    res.body = body;
    return res;
  });
  return res;
};

describe('POST /notifications/restocks/run', () => {
  it('refuses a signed-in customer, so only an admin can start the shop-wide scan', async () => {
    const controller = new CustomerNotificationController() as unknown as {
      service: { runRestocks: jest.Mock };
      triggerRestocks: (req: unknown, res: unknown) => Promise<unknown>;
    };
    controller.service = { runRestocks: jest.fn().mockResolvedValue(3) };
    const res = response();
    await controller.triggerRestocks({ user: { id: 29, role: 'USER' } }, res);
    expect(res.statusCode).toBe(403);
    expect(controller.service.runRestocks).not.toHaveBeenCalled();
  });

  it('runs the scan for an admin', async () => {
    const controller = new CustomerNotificationController() as unknown as {
      service: { runRestocks: jest.Mock };
      triggerRestocks: (req: unknown, res: unknown) => Promise<unknown>;
    };
    controller.service = { runRestocks: jest.fn().mockResolvedValue(3) };
    const res = response();
    await controller.triggerRestocks({ user: { id: 1, role: 'ADMIN' } }, res);
    expect(controller.service.runRestocks).toHaveBeenCalledTimes(1);
    expect(res.statusCode ?? 200).toBeLessThan(300);
  });
});
