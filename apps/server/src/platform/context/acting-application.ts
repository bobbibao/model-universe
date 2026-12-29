import { ClsServiceManager } from 'nestjs-cls';

/** An application of another company that does something in the name of a person, such as Claude. */
export interface IActingApplication {
  readonly name: string;
  readonly connectionId: number;
}

const KEY = 'acting-application';

/** From here on, everything this request writes into the audit log names the application. */
export const rememberApplication = (application: IActingApplication): void => {
  const cls = ClsServiceManager.getClsService();
  if (cls.isActive()) cls.set(KEY, application);
};

export const currentApplication = (): IActingApplication | undefined => {
  const cls = ClsServiceManager.getClsService();
  return cls.isActive() ? cls.get<IActingApplication | undefined>(KEY) : undefined;
};
