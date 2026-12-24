/** The signed-in admin who decides. */
export interface IApprover {
  readonly userId: number;
  /** Entered the password again a moment ago. */
  readonly hasStepUp: boolean;
}
