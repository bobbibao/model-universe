import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cookieOf, createIdentityTestbed } from '#test/fakes/identity-testbed.js';

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  testbed = await createIdentityTestbed();
});
afterAll(() => testbed.app.close());
beforeEach(() => {
  testbed.mailer.isDown = false;
});

const post = (path: string, body: object) => testbed.http().post(`/api/v1/auth/register${path}`).send(body);
const requestCode = (email: string) => post('/request-otp', { email });
const verify = (email: string, otp: string) => post('/verify-otp', { email, otp });
const person = {
  firstName: ' An ',
  lastName: 'Nguyễn',
  gender: 'F',
  phone: '0900 000 000',
  address: '1 Đường Thử',
  password: 'mat-khau-moi',
};
const update = (email: string, change: string) =>
  testbed.sequelize.query(`UPDATE identity.email_verification SET ${change} WHERE email = :email`, {
    replacements: { email },
  });
const proven = async (email: string): Promise<string> => {
  await requestCode(email);
  const { body } = await verify(email, testbed.mailer.lastSecret(email));
  return (body as { registrationToken: string }).registrationToken;
};
const wrongCode = (email: string) => (testbed.mailer.lastSecret(email) === '000000' ? '000001' : '000000');

describe('the code', () => {
  it('goes to the address and is stored only as a hash', async () => {
    expect((await requestCode(' Moi1@Example.com ')).status).toBe(204);
    const code = testbed.mailer.lastSecret('moi1@example.com');
    expect(code).toMatch(/^\d{6}$/);
    const [row] = await testbed.sequelize.query<{ otp_hash: string }>(
      `SELECT otp_hash FROM identity.email_verification WHERE email = 'moi1@example.com'`,
      { type: QueryTypes.SELECT },
    );
    expect(row!.otp_hash).toMatch(/^\$2b\$10\$/);
  });

  it('is sent once a minute, also when the requests arrive at once', async () => {
    const email = 'moi2@example.com';
    const responses = await Promise.all([requestCode(email), requestCode(email), requestCode(email)]);
    expect(responses.map(({ status }) => status).toSorted()).toEqual([204, 429, 429]);
    const refused = responses.find(({ status }) => status === 429)!;
    expect(refused.body).toMatchObject({ reason: 'CODE_JUST_SENT' });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(50);
    expect(testbed.mailer.sent.filter((message) => message.email === email)).toHaveLength(1);

    await update(email, `created_at = now() - interval '61 seconds'`);
    const first = testbed.mailer.lastSecret(email);
    expect((await requestCode(email)).status).toBe(204);
    if (testbed.mailer.lastSecret(email) !== first) expect((await verify(email, first)).status).toBe(400);
  });

  it('can be asked for again at once when the email did not leave', async () => {
    testbed.mailer.isDown = true;
    const refused = await requestCode('moi3@example.com');
    expect(refused.status).toBe(503);
    expect(refused.body).toMatchObject({ reason: 'OTP_EMAIL_FAILED' });
    testbed.mailer.isDown = false;
    expect((await requestCode('moi3@example.com')).status).toBe(204);
  });

  it('is refused for an address with an account and for something that is no address', async () => {
    const { email } = await testbed.addUser();
    const taken = await requestCode(email);
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ reason: 'EMAIL_TAKEN' });
    expect((await requestCode('khong-phai-email')).status).toBe(400);
  });

  it('allows five wrong tries, also when they arrive at once', async () => {
    const email = 'moi4@example.com';
    expect((await verify(email, '123456')).body).toMatchObject({ reason: 'CODE_NOT_REQUESTED' });
    await requestCode(email);
    const reasons = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const { body } = await verify(email, wrongCode(email));
        return (body as { reason: string }).reason;
      }),
    );
    expect(reasons.filter((reason) => reason === 'WRONG_CODE')).toHaveLength(5);
    const right = await verify(email, testbed.mailer.lastSecret(email));
    expect(right.status).toBe(400);
    expect(right.body).toMatchObject({ reason: 'TOO_MANY_CODE_ATTEMPTS' });
  });

  it('expires after ten minutes', async () => {
    const email = 'moi5@example.com';
    await requestCode(email);
    await update(email, `expires_at = expires_at - interval '10 minutes'`);
    expect((await verify(email, testbed.mailer.lastSecret(email))).body).toMatchObject({ reason: 'CODE_EXPIRED' });
  });
});

describe('the account', () => {
  it('is a customer who can sign in, and is created once', async () => {
    const email = 'moi6@example.com';
    const registrationToken = await proven(email);
    const responses = await Promise.all([1, 2].map(() => post('', { registrationToken, ...person })));
    expect(responses.map(({ status }) => status).toSorted()).toEqual([201, 400]);
    const created = responses.find(({ status }) => status === 201)!;
    expect(created.body).toMatchObject({ user: { email, firstName: 'An', role: 'USER', isActive: true } });
    expect(JSON.stringify(created.body)).not.toMatch(/password/i);
    // Signing up does not sign in, as today.
    expect(created.get('Set-Cookie')).toBeUndefined();
    expect(cookieOf(await testbed.signIn(email, person.password))).toMatch(/^access_token=/);
  });

  it('needs a proven address, and nobody chooses the address or the role', async () => {
    const refused = await post('', { registrationToken: 'a'.repeat(64), ...person });
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ reason: 'REGISTRATION_EXPIRED' });

    const email = 'moi7@example.com';
    const registrationToken = await proven(email);
    const created = await post('', { registrationToken, ...person, email: 'khac@example.com', role: 'ADMIN' });
    expect(created.body).toMatchObject({ user: { email, role: 'USER' } });
  });

  it('keeps the birth date, and passes on who brought the person', async () => {
    const registrationToken = await proven('moi20@example.com');
    const more = { birthDate: '1998-05-20', referralCode: 'ABCDEF' };
    const { body } = await post('', { registrationToken, ...person, ...more });
    const { user } = body as { user: { id: number } };
    expect(user).toMatchObject({ birthDate: '1998-05-20' });
    const [told] = await testbed.sequelize.query(
      `SELECT payload FROM outbox.messages WHERE topic = 'identity.AccountReferred.v1'`,
    );
    expect(told).toEqual([{ payload: { userId: user.id, code: 'ABCDEF' } }]);
  });

  it('must be finished within fifteen minutes of the code', async () => {
    const email = 'moi8@example.com';
    const registrationToken = await proven(email);
    await update(email, `sign_up_expires_at = sign_up_expires_at - interval '15 minutes'`);
    expect((await post('', { registrationToken, ...person })).body).toMatchObject({ reason: 'REGISTRATION_EXPIRED' });
  });

  it('names every wrong field and leaves the token usable', async () => {
    const registrationToken = await proven('moi9@example.com');
    const wrong = { firstName: ' ', lastName: '', gender: 'X', phone: '12', address: 'abc', password: '12345' };
    const refused = await post('', { registrationToken, ...wrong });
    expect(refused.status).toBe(400);
    const { details } = refused.body as { details: { path: string }[] };
    expect(details.map(({ path }) => path).toSorted()).toEqual(Object.keys(wrong).toSorted());
    expect((await post('', { registrationToken, ...person })).status).toBe(201);
  });

  it('is not created when the address got an account in the meantime', async () => {
    const email = 'moi10@example.com';
    const registrationToken = await proven(email);
    await testbed.addUser({ email });
    const refused = await post('', { registrationToken, ...person });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'EMAIL_TAKEN' });
  });
});
