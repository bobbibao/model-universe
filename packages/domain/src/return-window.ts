/** How long after the delivery a customer may ask for a return; later they write to the shop (owner, 2027-01-02). */
export const RETURN_WINDOW_HOURS = 24;

/** The longest the points of a delivered order may wait. */
export const POINTS_HOLD_MAX_DAYS = 30;

/** What the customer calls a complaint the shop agreed to. */
export const complaintCode = (returnId: number): string => `KN${returnId}`;

/** How long a customer may send the evidence the shop asked for (owner, 2027-01-02). */
export const EVIDENCE_HOURS = 24;
