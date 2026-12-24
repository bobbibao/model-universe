/** A technical failure that a person cannot fix, so the shop has to know. */
export interface IIncident {
  /** `api`: a request failed on the server. `browser`: the page itself failed and told us. `worker`: work without a person. */
  readonly source: 'api' | 'browser' | 'worker';
  /** The route or the page, without its query, which can hold a secret. */
  readonly where: string;
  readonly message: string;
  readonly code?: string | undefined;
  readonly status?: number | undefined;
  readonly userId?: number | undefined;
  readonly role?: string | undefined;
  readonly detail?: string | undefined;
}

export interface IIncidentLog {
  /**
   * Answers at once with the short reference the person can quote to the shop, and saves in the background: reporting
   * never turns one failure into another. `reference` is the one a page already showed.
   */
  report(incident: IIncident, reference?: string): string;

  /**
   * For a check that finds the same problem again and again: one incident and one alert when it starts, and nothing
   * more until it was settled. The numbers of this time belong into `detail`. Answers its reference when it starts,
   * `null` when it is known already.
   */
  raise(problem: IIncident): Promise<string | null>;
  /** The problem is gone; the next time it starts is told again. */
  settle(problem: IIncident): Promise<void>;
}

export const INCIDENT_LOG = Symbol('INCIDENT_LOG');
