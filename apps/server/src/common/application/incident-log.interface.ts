/** A technical failure a person ran into: not something they can fix, so the shop has to know. */
export interface IIncident {
  /** `api`: a request failed on the server. `browser`: the page itself failed and told us. */
  readonly source: 'api' | 'browser';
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
}

export const INCIDENT_LOG = Symbol('INCIDENT_LOG');
